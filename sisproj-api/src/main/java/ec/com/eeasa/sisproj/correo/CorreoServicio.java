package ec.com.eeasa.sisproj.correo;

import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.notificaciones.servicio.VistaCorreo;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import javax.mail.MessagingException;
import javax.mail.internet.AddressException;
import javax.mail.internet.InternetAddress;
import javax.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * Envío de los correos del SISPROJ. El servidor de correo es el de Spring (en WebLogic, una Mail Session por JNDI:
 * spring.mail.jndi-name; o spring.mail.host/port/username/password). Sin servidor configurado, los correos no se envían: quedan en
 * SPJ_CORREO_ENVIO como NO_ENVIADO. Cada envío se registra ahí; la CLAVE (única) evita repetir un aviso.
 */
@Slf4j
@Service
public class CorreoServicio {

    private final ObjectProvider<JavaMailSender> servidor;
    private final CorreoEnvio.Repositorio envios;
    private final CatalogoServicio catalogo;
    private final TransactionTemplate nueva;

    public CorreoServicio(ObjectProvider<JavaMailSender> servidor, CorreoEnvio.Repositorio envios, CatalogoServicio catalogo, PlatformTransactionManager tm) {
        this.servidor = servidor;
        this.envios = envios;
        this.catalogo = catalogo;
        this.nueva = new TransactionTemplate(tm);
        this.nueva.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** Archivo adjunto (reportes programados). */
    @Data
    public static class Adjunto {
        private final String nombre;
        private final String tipo;
        private final byte[] datos;
    }

    /** ¿Hay un servidor de correo configurado? */
    public boolean disponible() {
        return servidor.getIfAvailable() != null;
    }

    /** Dirección del sistema para los enlaces de los correos (parámetro sistema.url), sin «/» final; null si no está definida. */
    public String urlSistema() {
        String u = catalogo.parametro("sistema.url", "").trim();
        return u.isEmpty() ? null : u.replaceAll("/+$", "");
    }

    /** Enlace a una ruta de la aplicación («expediente/JUR-2026-0017»), o null si no hay dirección del sistema. */
    public String enlace(String ruta) {
        String u = urlSistema();
        return u == null ? null : u + "/#/" + ruta;
    }

    /**
     * Reserva un aviso: registra la CLAVE (estado PENDIENTE) en una transacción propia. Devuelve el id del registro, o null si esa
     * clave ya estaba (el aviso ya salió, o lo está enviando otro servidor). clave null: sin control de repetición.
     */
    public Long reservar(String tipo, String clave, Collection<String> para, String asunto) {
        try {
            return nueva.execute(st -> {
                if (clave != null && envios.existsByClave(clave)) {
                    return null;
                }
                CorreoEnvio e = new CorreoEnvio();
                e.setTipo(tipo);
                e.setClave(clave);
                e.setPara(corta(String.join(", ", para == null ? new ArrayList<>() : para), 2000));
                e.setAsunto(corta(asunto, 400));
                e.setEstado(CorreoEnvio.PENDIENTE);
                return envios.saveAndFlush(e).getId();
            });
        } catch (DataIntegrityViolationException ex) {
            return null; // otro servidor la reservó al mismo tiempo
        }
    }

    /** Cierra registros reservados con el estado del envío (p. ej. los avisos incluidos en un resumen diario). */
    public void marcar(Collection<Long> ids, String estado, String detalle) {
        nueva.executeWithoutResult(st -> envios.findAllById(ids).forEach(e -> {
            e.setEstado(estado);
            e.setDetalle(corta(detalle, 1000));
        }));
    }

    /**
     * Envía el correo c (ficha del SISPROJ). reserva: id de reservar(), o null para registrar este envío sin clave. Devuelve el
     * estado: ENVIADO · NO_ENVIADO (sin servidor) · ERROR. Nunca lanza excepción por fallas del servidor de correo.
     */
    public String enviar(Long reserva, String tipo, List<String> para, List<String> cc, VistaCorreo.Correo c, String enlace, List<Adjunto> adjuntos) {
        Long id = reserva != null ? reserva : reservar(tipo, null, para, c.getAsunto());
        List<InternetAddress> a = direcciones(para);
        List<InternetAddress> copia = direcciones(cc);
        String estado;
        String detalle = null;
        JavaMailSender s = servidor.getIfAvailable();
        if (a.isEmpty()) {
            estado = CorreoEnvio.ERROR;
            detalle = "Sin destinatario con correo válido";
        } else if (s == null) {
            estado = CorreoEnvio.NO_ENVIADO;
            detalle = "Sin servidor de correo configurado";
            log.info("Correo no enviado (sin servidor de correo): «{}» para {}", c.getAsunto(), para);
        } else {
            try {
                MimeMessage m = s.createMimeMessage();
                MimeMessageHelper h = new MimeMessageHelper(m, true, "UTF-8");
                h.setFrom(new InternetAddress(catalogo.parametro("correo.remitente", VistaCorreo.REMITENTE_DEF), "SISPROJ · EEASA", "UTF-8"));
                h.setTo(a.toArray(new InternetAddress[0]));
                if (!copia.isEmpty()) {
                    h.setCc(copia.toArray(new InternetAddress[0]));
                }
                h.setSubject(c.getAsunto());
                h.setText(CorreoHtml.texto(c, enlace), CorreoHtml.html(c, enlace));
                h.addInline(CorreoHtml.CID_LOGO, new ClassPathResource("correo/logo-eeasa.png"), "image/png");
                if (adjuntos != null) {
                    for (Adjunto x : adjuntos) {
                        h.addAttachment(x.getNombre(), new ByteArrayResource(x.getDatos()), x.getTipo());
                    }
                }
                s.send(m);
                estado = CorreoEnvio.ENVIADO;
            } catch (MailException | MessagingException | UnsupportedEncodingException ex) {
                estado = CorreoEnvio.ERROR;
                detalle = ex.getMessage();
                log.warn("No se pudo enviar el correo «{}» a {}: {}", c.getAsunto(), para, ex.getMessage());
            }
        }
        if (id != null) {
            String est = estado;
            String det = detalle;
            nueva.executeWithoutResult(st -> envios.findById(id).ifPresent(e -> {
                e.setEstado(est);
                e.setDetalle(corta(det, 1000));
                e.setCc(corta(String.join(", ", cc == null ? new ArrayList<>() : cc), 1000));
                e.setAsunto(corta(c.getAsunto(), 400));
                e.setPara(corta(String.join(", ", para), 2000));
            }));
        }
        return estado;
    }

    /** «Nombre <correo>» o «correo» → direcciones válidas (las inválidas se omiten). */
    private static List<InternetAddress> direcciones(List<String> l) {
        List<InternetAddress> r = new ArrayList<>();
        if (l == null) {
            return r;
        }
        for (String s : l) {
            if (Textos.vacio(s)) {
                continue;
            }
            try {
                for (InternetAddress x : InternetAddress.parse(s, true)) {
                    x.validate();
                    r.add(new InternetAddress(x.getAddress(), x.getPersonal(), "UTF-8"));
                }
            } catch (AddressException | UnsupportedEncodingException ex) {
                log.warn("Dirección de correo no válida omitida: {}", s);
            }
        }
        return r;
    }

    private static String corta(String s, int n) {
        return s == null ? null : s.length() > n ? s.substring(0, n) : s;
    }
}
