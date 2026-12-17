package ec.com.eeasa.sisproj.notificaciones.servicio;

import ec.com.eeasa.sisproj.actividades.modelo.Actividad;
import ec.com.eeasa.sisproj.actividades.modelo.Recordatorio;
import ec.com.eeasa.sisproj.actividades.repositorio.ActividadRepositorio;
import ec.com.eeasa.sisproj.actividades.servicio.ActividadDto;
import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.util.Fechas;
import ec.com.eeasa.sisproj.correo.CorreoEnvio;
import ec.com.eeasa.sisproj.correo.CorreoServicio;
import ec.com.eeasa.sisproj.notificaciones.modelo.ReglaAlerta;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Avisos automáticos por correo (y en la campana) de las actividades pendientes, en tandas diarias:
 * <ul>
 * <li>a la hora de envío (alertas.hora_envio, 07:30): los recordatorios que cada abogada marcó al programar (1, 3, 5, 10 o 15 días
 * antes) y las reglas de esa hora;</li>
 * <li>cada regla activa de Configuración de alertas a su hora: «Vence hoy», «Vencida sin cumplimiento» (al día siguiente, con copia al
 * Asesor Jurídico) y las que cree el administrador (n días antes o después, por tipo de actividad);</li>
 * <li>a las 09:00: «Trámites y documentos sin vincular» de cada cuenta (si tiene ese aviso activo).</li>
 * </ul>
 * Cada tanda se ejecuta una vez por día (marca en SPJ_CORREO_ENVIO, única también en un clúster). Si alertas.fines_semana es N, los
 * sábados, domingos y feriados no se envía nada y el siguiente día hábil recupera lo que correspondía (hasta 7 días atrás); igual si
 * el servidor estuvo detenido. Con alertas.resumen_diario en S, cada persona recibe un solo correo con todos sus avisos de la tanda.
 */
@Slf4j
@Service
public class AlertasServicio {

    public static final ZoneId ZONA = ZoneId.of("America/Guayaquil");
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter FD = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String HORA_PENDIENTES = "09:00";
    private static final int DIAS_RECUPERAR = 7;

    private final ReglaAlerta.Repositorio reglas;
    private final ActividadRepositorio actividades;
    private final ActividadServicio actividadServicio;
    private final UsuarioRepositorio usuarios;
    private final NotificacionServicio notificaciones;
    private final VistaCorreo vista;
    private final CorreoServicio correo;
    private final CorreoEnvio.Repositorio envios;
    private final CatalogoServicio catalogo;
    private final TransactionTemplate tx;
    private final boolean automatico;

    public AlertasServicio(ReglaAlerta.Repositorio reglas, ActividadRepositorio actividades, ActividadServicio actividadServicio,
                           UsuarioRepositorio usuarios, NotificacionServicio notificaciones, VistaCorreo vista, CorreoServicio correo,
                           CorreoEnvio.Repositorio envios, CatalogoServicio catalogo, PlatformTransactionManager tm,
                           @Value("${sisproj.alertas.automatico:true}") boolean automatico) {
        this.reglas = reglas;
        this.actividades = actividades;
        this.actividadServicio = actividadServicio;
        this.usuarios = usuarios;
        this.notificaciones = notificaciones;
        this.vista = vista;
        this.correo = correo;
        this.envios = envios;
        this.catalogo = catalogo;
        this.tx = new TransactionTemplate(tm);
        this.tx.setReadOnly(true);
        this.automatico = automatico;
    }

    /** Resultado de una tanda (respuesta de «ejecutar» y registro). */
    @Data
    public static class Tanda {
        private String hora;
        private String estado;
        private LocalDate desde;
        private int avisos;
        private int correos;
        private int noEnviados;
        private int errores;
        private List<String> detalle = new ArrayList<>();
    }

    /** Un aviso de una actividad para su responsable. n &gt; 0: n días antes · 0: vence hoy · −1: vencida. */
    private static class Aviso {
        Actividad a;
        ActividadDto d;
        Usuario resp;
        int n;
        boolean copiaAsesor;
        boolean porCorreo;
        String clave;
        String origen;
    }

    /** Cada minuto: ejecuta las tandas cuya hora ya llegó y que hoy no se han ejecutado. */
    @Scheduled(cron = "${sisproj.alertas.cron:0 * * * * *}", zone = "America/Guayaquil")
    public void cadaMinuto() {
        if (!automatico) {
            return;
        }
        try {
            revisar(LocalDateTime.now(ZONA));
        } catch (RuntimeException ex) {
            log.error("Alertas por correo: {}", ex.getMessage(), ex);
        }
    }

    /** Ejecuta las tandas del día de «ahora» cuya hora ya pasó y que no se han ejecutado (también desde Configuración de alertas). */
    public List<Tanda> revisar(LocalDateTime ahora) {
        LocalDate hoy = ahora.toLocalDate();
        String hm = ahora.toLocalTime().format(HM);
        List<Tanda> r = new ArrayList<>();
        for (Map.Entry<String, List<ReglaAlerta>> e : horas().entrySet()) {
            if (e.getKey().compareTo(hm) <= 0) {
                Tanda t = tanda(hoy, e.getKey(), e.getValue());
                if (t != null) {
                    r.add(t);
                }
            }
        }
        return r;
    }

    /** Horas de envío del día y las reglas de cada una (la hora general siempre está: recordatorios de las actividades). */
    private TreeMap<String, List<ReglaAlerta>> horas() {
        TreeMap<String, List<ReglaAlerta>> m = new TreeMap<>();
        m.put(horaGeneral(), new ArrayList<>());
        m.put(HORA_PENDIENTES, new ArrayList<>());
        for (ReglaAlerta x : reglas.findAllByOrderByOrdenAscIdAsc()) {
            if (Boolean.TRUE.equals(x.getActiva())) {
                m.computeIfAbsent(x.getHora() == null ? horaGeneral() : x.getHora(), k -> new ArrayList<>()).add(x);
            }
        }
        return m;
    }

    private String horaGeneral() {
        return catalogo.parametro("alertas.hora_envio", "07:30");
    }

    /** Una tanda (hora) de un día. null si ya se había ejecutado. */
    private Tanda tanda(LocalDate hoy, String hora, List<ReglaAlerta> deLaHora) {
        String marca = "tanda:" + hora + ":" + hoy;
        if (envios.existsByClave(marca)) {
            return null;
        }
        Tanda t = new Tanda();
        t.setHora(hora);
        boolean habil = !"N".equals(catalogo.parametro("alertas.fines_semana", "S")) || habil(hoy);
        // fecha desde la que se recupera: el día siguiente a la última tanda ejecutada de esta hora (hasta 7 días)
        LocalDate desde = envios.tandas("tanda:" + hora + ":%").stream().findFirst()
                .map(c -> LocalDate.parse(c.substring(c.lastIndexOf(':') + 1)).plusDays(1)).orElse(hoy);
        desde = desde.isBefore(hoy.minusDays(DIAS_RECUPERAR)) ? hoy.minusDays(DIAS_RECUPERAR) : desde.isAfter(hoy) ? hoy : desde;
        t.setDesde(desde);
        Long id = correo.reservar("tanda", marca, null, "Tanda de alertas " + hora);
        if (id == null) {
            return null; // la ejecutó otro servidor
        }
        if (!habil) {
            correo.marcar(Collections.singletonList(id), CorreoEnvio.OMITIDA, "Día no laborable: sin envío");
            t.setEstado("Omitida (día no laborable)");
            return t;
        }
        try {
            boolean general = hora.equals(horaGeneral());
            LocalDate d0 = desde;
            // lectura en una transacción (los recordatorios de cada actividad se cargan al pedirlos); el envío va fuera de ella
            List<Aviso> l = tx.execute(st -> {
                List<Aviso> r = new ArrayList<>();
                List<Actividad> pend = actividades.pendientesHasta(hoy.plusYears(2));
                Map<Long, ActividadDto> dtos = actividadServicio.paraAvisos(pend).stream().collect(Collectors.toMap(ActividadDto::getId, Function.identity(), (x, y) -> x));
                Map<Long, Usuario> cuentas = usuarios.findAll().stream().collect(Collectors.toMap(Usuario::getId, Function.identity()));
                if (general) {
                    recordatorios(pend, dtos, cuentas, d0, hoy, r);
                }
                for (ReglaAlerta x : deLaHora) {
                    regla(x, pend, dtos, cuentas, d0, hoy, r);
                }
                return r;
            });
            enviar(l == null ? new ArrayList<>() : l, hoy, t);
            if (hora.equals(HORA_PENDIENTES)) {
                pendientesDeVincular(hoy, t);
            }
            t.setEstado("Ejecutada");
            correo.marcar(Collections.singletonList(id), CorreoEnvio.TANDA,
                    t.getAvisos() + " avisos · " + t.getCorreos() + " correos enviados · " + t.getNoEnviados() + " sin servidor · " + t.getErrores() + " con error");
        } catch (RuntimeException ex) {
            t.setEstado("Error: " + ex.getMessage());
            correo.marcar(Collections.singletonList(id), CorreoEnvio.ERROR, ex.getMessage());
            log.error("Tanda de alertas {} {}: {}", hoy, hora, ex.getMessage(), ex);
        }
        log.info("Alertas {} {}: {} ({} avisos, {} correos)", hoy, hora, t.getEstado(), t.getAvisos(), t.getCorreos());
        return t;
    }

    private boolean habil(LocalDate d) {
        return d.getDayOfWeek() != DayOfWeek.SATURDAY && d.getDayOfWeek() != DayOfWeek.SUNDAY && !catalogo.fechasFeriado().contains(d);
    }

    private static boolean entre(LocalDate d, LocalDate desde, LocalDate hasta) {
        return !d.isBefore(desde) && !d.isAfter(hasta);
    }

    /** Recordatorios que marcó quien programó cada actividad: el más cercano que toque enviar en la ventana. */
    private void recordatorios(List<Actividad> pend, Map<Long, ActividadDto> dtos, Map<Long, Usuario> cuentas, LocalDate desde, LocalDate hoy, List<Aviso> l) {
        for (Actividad a : pend) {
            if (a.getFechaLimite().isBefore(hoy) || !dtos.containsKey(a.getId())) {
                continue;
            }
            OptionalInt n = a.getRecordatorios().stream().filter(r -> r.getDiasAntes() != null && r.getDiasAntes() > 0)
                    .filter(r -> entre(a.getFechaLimite().minusDays(r.getDiasAntes()), desde, hoy)).mapToInt(Recordatorio::getDiasAntes).min();
            if (!n.isPresent()) {
                continue;
            }
            Usuario resp = cuentas.get(a.getResponsableId());
            if (resp == null || !Boolean.TRUE.equals(resp.getActivo())) {
                continue;
            }
            Aviso v = new Aviso();
            v.a = a;
            v.d = dtos.get(a.getId());
            v.resp = resp;
            // días que realmente faltan (al recuperar días sin envío, el recordatorio de 3 días puede salir con menos; 0 = vence hoy)
            v.n = (int) (a.getFechaLimite().toEpochDay() - hoy.toEpochDay());
            v.porCorreo = Boolean.TRUE.equals(notificaciones.preferencias(resp.getId()).getAvisos().get("rec"));
            v.clave = "rec:" + a.getId() + ":" + n.getAsInt() + ":" + a.getFechaLimite();
            v.origen = "Recordatorio";
            l.add(v);
        }
    }

    /** Una regla de Configuración de alertas sobre las actividades pendientes. */
    private void regla(ReglaAlerta x, List<Actividad> pend, Map<Long, ActividadDto> dtos, Map<Long, Usuario> cuentas, LocalDate desde, LocalDate hoy, List<Aviso> l) {
        int dias = x.getDias() == null ? 0 : x.getDias();
        for (Actividad a : pend) {
            if (!dtos.containsKey(a.getId()) || !aplica(x.getAplicaA(), a.getTipo())) {
                continue;
            }
            LocalDate fl = a.getFechaLimite();
            int n;
            if ("antes".equals(x.getMomento())) {
                if (fl.isBefore(hoy) || !entre(fl.minusDays(dias), desde, hoy)) {
                    continue;
                }
                n = Math.max(1, (int) (fl.toEpochDay() - hoy.toEpochDay()));
            } else if ("después".equals(x.getMomento())) {
                if (!entre(fl.plusDays(Math.max(1, dias)), desde, hoy)) {
                    continue;
                }
                n = -1;
            } else {
                if (!fl.equals(hoy)) {
                    continue;
                }
                n = 0;
            }
            Usuario resp = cuentas.get(a.getResponsableId());
            if (resp == null || !Boolean.TRUE.equals(resp.getActivo())) {
                continue;
            }
            Aviso v = new Aviso();
            v.a = a;
            v.d = dtos.get(a.getId());
            v.resp = resp;
            v.n = n;
            v.copiaAsesor = "Responsable y Asesor Jurídico".equals(x.getDestinatarios()) || n < 0;
            v.porCorreo = true; // avisos generales del administrador: no se desactivan en las preferencias
            v.clave = "regla:" + x.getId() + ":" + a.getId() + ":" + fl;
            v.origen = x.getNombre();
            l.add(v);
        }
    }

    /** «Se aplica a» de la regla según el tipo de la actividad. */
    static boolean aplica(String aplicaA, String tipo) {
        String t = tipo == null ? "" : tipo;
        if (aplicaA == null || aplicaA.startsWith("Todas")) {
            return true;
        }
        if (aplicaA.startsWith("Audiencias")) {
            return Pattern.compile("audiencia|comparecencia|diligencia", Pattern.CASE_INSENSITIVE).matcher(t).find();
        }
        if (aplicaA.startsWith("Entrega")) {
            return Pattern.compile("escrito|oficio|informe", Pattern.CASE_INSENSITIVE).matcher(t).find();
        }
        if (aplicaA.startsWith("Vencimientos")) {
            return Pattern.compile("vencimiento", Pattern.CASE_INSENSITIVE).matcher(t).find();
        }
        return true;
    }

    /** Reserva cada aviso (una sola vez), lo deja en la campana y envía los correos: uno por aviso o un resumen por persona. */
    private void enviar(List<Aviso> todos, LocalDate hoy, Tanda t) {
        // un aviso por actividad y momento: si un recordatorio y una regla coinciden, sale uno (con copia si alguno la pide)
        Map<String, Aviso> unicos = new LinkedHashMap<>();
        for (Aviso v : todos) {
            Aviso p = unicos.putIfAbsent(v.a.getId() + ":" + v.n, v);
            if (p != null) {
                p.copiaAsesor |= v.copiaAsesor;
                p.porCorreo |= v.porCorreo;
            }
        }
        Optional<Usuario> asesor = vista.asesorJuridico();
        boolean resumen = "S".equals(catalogo.parametro("alertas.resumen_diario", "N"));
        Map<Long, List<Aviso>> porPersona = new LinkedHashMap<>();
        Map<Long, List<Long>> reservasPorPersona = new LinkedHashMap<>();
        for (Aviso v : unicos.values()) {
            Long id = correo.reservar("alerta", v.clave, vista.destinos(v.resp), asunto(v));
            if (id == null) {
                continue; // ya se avisó
            }
            t.setAvisos(t.getAvisos() + 1);
            t.getDetalle().add(v.origen + " · " + v.d.getExpediente() + " · " + v.d.getDescripcion() + " → " + v.resp.getNombreCorto());
            campana(v, asesor.orElse(null));
            boolean copia = v.copiaAsesor && asesor.isPresent() && !asesor.get().getId().equals(v.resp.getId());
            if (!v.porCorreo) {
                correo.marcar(Collections.singletonList(id), CorreoEnvio.NO_ENVIADO, "Aviso por correo desactivado en las preferencias de la cuenta");
                continue;
            }
            if (resumen) {
                porPersona.computeIfAbsent(v.resp.getId(), k -> new ArrayList<>()).add(v);
                reservasPorPersona.computeIfAbsent(v.resp.getId(), k -> new ArrayList<>()).add(id);
                if (copia) {
                    porPersona.computeIfAbsent(asesor.get().getId(), k -> new ArrayList<>()).add(v);
                }
                continue;
            }
            VistaCorreo.Correo c = vista.deActividad(v.d, v.resp, v.n);
            List<String> cc = new ArrayList<>();
            if (copia) {
                c.setCc(asesor.get().getNombre());
                cc.addAll(vista.destinos(asesor.get()));
            } else {
                c.setCc(null);
            }
            contar(t, correo.enviar(id, "alerta", c.getPara(), cc, c, correo.enlace("expediente/" + v.d.getExpediente()), null));
        }
        if (resumen) {
            Map<Long, Usuario> cuentas = new HashMap<>();
            unicos.values().forEach(v -> cuentas.put(v.resp.getId(), v.resp));
            asesor.ifPresent(a -> cuentas.put(a.getId(), a));
            for (Map.Entry<Long, List<Aviso>> e : porPersona.entrySet()) {
                Usuario u = cuentas.get(e.getKey());
                VistaCorreo.Correo c = resumen(u, e.getValue(), hoy);
                String estado = correo.enviar(correo.reservar("resumen", "resumen:" + u.getId() + ":" + hoy + ":" + t.getHora(), c.getPara(), c.getAsunto()),
                        "resumen", c.getPara(), null, c, correo.enlace("agenda"), null);
                contar(t, estado);
                List<Long> ids = reservasPorPersona.get(e.getKey());
                if (ids != null) {
                    correo.marcar(ids, estado, "Incluido en el resumen diario");
                }
            }
        }
    }

    private static void contar(Tanda t, String estado) {
        if (CorreoEnvio.ENVIADO.equals(estado)) {
            t.setCorreos(t.getCorreos() + 1);
        } else if (CorreoEnvio.NO_ENVIADO.equals(estado)) {
            t.setNoEnviados(t.getNoEnviados() + 1);
        } else {
            t.setErrores(t.getErrores() + 1);
        }
    }

    private static String asunto(Aviso v) {
        return (v.n < 0 ? "[VENCIDA] " : "[Recordatorio] ") + v.d.getDescripcion() + " · " + v.d.getExpediente();
    }

    private static String cuando(int n) {
        return n < 0 ? "Vencida" : n == 0 ? "Vence hoy" : (n == 1 ? "Falta 1 día" : "Faltan " + n + " días");
    }

    /** Aviso en la campana del responsable (y del Asesor Jurídico si la actividad venció), como los de la demostración. */
    private void campana(Aviso v, Usuario asesor) {
        String ref = String.valueOf(v.a.getId());
        String det = v.d.getDescripcion() + " · " + v.d.getExpediente();
        if (v.n < 0) {
            String d = det + " venció el " + v.a.getFechaLimite().format(FD) + (v.a.getHora() == null ? "" : " a las " + v.a.getHora()) + ".";
            notificaciones.crear(v.resp.getId(), "venc", "Actividad vencida sin cumplimiento", d, "act", ref);
            if (v.copiaAsesor && asesor != null && !asesor.getId().equals(v.resp.getId())) {
                notificaciones.crear(asesor.getId(), "venc", "Actividad vencida sin cumplimiento", d + " Responsable: " + v.resp.getNombreCorto() + ".", "act", ref);
            }
        } else {
            String d = det + ", " + v.a.getFechaLimite().format(FD) + (v.a.getHora() == null ? "" : " " + v.a.getHora()) + ".";
            notificaciones.crear(v.resp.getId(), "rec", v.n == 0 ? "La actividad vence hoy" : "Recordatorio: " + cuando(v.n).toLowerCase(), d, "act", ref);
        }
    }

    /** Un solo correo con todos los avisos de la tanda para una persona (alertas.resumen_diario = S). */
    private VistaCorreo.Correo resumen(Usuario u, List<Aviso> l, LocalDate hoy) {
        VistaCorreo.Correo c = new VistaCorreo.Correo();
        c.setAviso("resumen");
        c.setPara(vista.destinos(u));
        c.setSaludo(VistaCorreo.saludo(u));
        boolean urg = l.stream().anyMatch(v -> v.n <= 0);
        c.setUrgente(urg);
        c.setAsunto("[Resumen] " + Fechas.pl(l.size(), "aviso", "avisos") + " de actividades · " + hoy.format(FD));
        c.setTitulo("Resumen de avisos del día");
        c.setIntro("Estos son los avisos de sus actividades para hoy:");
        l.sort(Comparator.comparingInt((Aviso v) -> v.n < 0 ? -1 : v.n).thenComparing(v -> v.a.getFechaLimite()));
        for (Aviso v : l) {
            VistaCorreo.Fila f = new VistaCorreo.Fila();
            f.setK(cuando(v.n));
            f.setV(v.d.getDescripcion() + " · " + v.d.getExpediente());
            f.setNegrita(true);
            f.setRojo(v.n <= 0);
            f.getLineas().add("Fecha límite: " + Fechas.fdl(v.a.getFechaLimite()) + (v.a.getHora() == null ? "" : ", " + v.a.getHora())
                    + (u.getId().equals(v.resp.getId()) ? "" : " · Responsable: " + v.resp.getNombreCorto()));
            c.getFilas().add(f);
        }
        c.setCierre("Una vez cumplidas, regístrelas en el SISPROJ para cancelar los siguientes avisos.");
        c.setBoton("Abrir la Agenda");
        return c;
    }

    /** 09:00 · «Trámites y documentos sin vincular» de cada cuenta con ese aviso activo (si tiene alguno más antiguo que el plazo). */
    private void pendientesDeVincular(LocalDate hoy, Tanda t) {
        for (Usuario u : usuarios.findByActivoOrderByNombre(true)) {
            if (!Boolean.TRUE.equals(notificaciones.preferencias(u.getId()).getAvisos().get("pend"))) {
                continue;
            }
            VistaCorreo.Correo c = tx.execute(st -> vista.previa(UsuarioSesion.de(u), "pend", null, null));
            if (c == null || c.getVacio() != null || c.getFilas().stream().limit(2).allMatch(f -> f.getV() != null && f.getV().startsWith("0 "))) {
                continue;
            }
            Long id = correo.reservar("pend", "pend:" + u.getId() + ":" + hoy, c.getPara(), c.getAsunto());
            if (id == null) {
                continue;
            }
            t.setAvisos(t.getAvisos() + 1);
            t.getDetalle().add("Pendientes de vincular → " + u.getNombreCorto());
            contar(t, correo.enviar(id, "pend", c.getPara(), null, c, correo.enlace("pendientes"), null));
        }
    }
}
