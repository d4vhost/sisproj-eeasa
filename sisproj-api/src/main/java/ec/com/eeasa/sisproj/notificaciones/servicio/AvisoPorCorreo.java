package ec.com.eeasa.sisproj.notificaciones.servicio;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.correo.CorreoServicio;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Avisos de la campana que también van por correo cuando la cuenta lo pidió en Notificaciones › Preferencias: expediente o
 * actividad asignada (asig), documento externo sin vincular (ext) y documento incorporado a su expediente (doc). Se envían después
 * de confirmar la transacción y en segundo plano (el servidor de correo no demora la pantalla). Los recordatorios y vencimientos
 * los envía AlertasServicio en sus tandas diarias.
 */
@Slf4j
@Component
public class AvisoPorCorreo {

    private static final Map<String, String> ETIQUETA = new HashMap<>();

    static {
        ETIQUETA.put("asig", "Asignación");
        ETIQUETA.put("ext", "Bandeja externa");
        ETIQUETA.put("doc", "Documento");
    }

    private final CorreoServicio correo;
    private final VistaCorreo vista;
    private final UsuarioRepositorio usuarios;
    private final NotificacionServicio notificaciones;
    private final ObjectProvider<TaskExecutor> ejecutor;

    public AvisoPorCorreo(CorreoServicio correo, VistaCorreo vista, UsuarioRepositorio usuarios, NotificacionServicio notificaciones,
                          @Qualifier("applicationTaskExecutor") ObjectProvider<TaskExecutor> ejecutor) {
        this.correo = correo;
        this.vista = vista;
        this.usuarios = usuarios;
        this.notificaciones = notificaciones;
        this.ejecutor = ejecutor;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void alCrear(NotificacionServicio.Creada n) {
        if (!ETIQUETA.containsKey(n.getTipo())) {
            return;
        }
        TaskExecutor t = ejecutor.getIfAvailable();
        if (t != null) {
            t.execute(() -> enviar(n));
        } else {
            enviar(n);
        }
    }

    void enviar(NotificacionServicio.Creada n) {
        try {
            Usuario u = usuarios.findById(n.getUsuarioId()).orElse(null);
            if (u == null || !Boolean.TRUE.equals(u.getActivo())
                    || !Boolean.TRUE.equals(notificaciones.preferencias(u.getId()).getAvisos().get(n.getTipo()))) {
                return;
            }
            VistaCorreo.Correo c = new VistaCorreo.Correo();
            String det = n.getDetalle() == null ? "" : n.getDetalle();
            c.setAsunto("[" + ETIQUETA.get(n.getTipo()) + "] " + (det.length() > 90 ? det.substring(0, 89) + "…" : det.isEmpty() ? n.getTitulo() : det));
            c.setTitulo(n.getTitulo());
            c.setSaludo(VistaCorreo.saludo(u));
            c.setIntro(det);
            String ruta;
            if ("exp".equals(n.getRefTipo()) && !Textos.vacio(n.getRefId())) {
                c.setBoton("Abrir expediente");
                ruta = "expediente/" + n.getRefId();
            } else if ("ext".equals(n.getRefTipo())) {
                c.setBoton("Abrir la Bandeja externa");
                ruta = "externos";
            } else if ("act".equals(n.getRefTipo())) {
                c.setBoton("Abrir la Agenda");
                ruta = "agenda";
            } else {
                c.setBoton("Abrir el SISPROJ");
                ruta = "pendientes";
            }
            c.setCierre("Puede verlo también en la campana de notificaciones del SISPROJ.");
            List<String> para = vista.destinos(u);
            Long id = correo.reservar("aviso", "notif:" + n.getId(), para, c.getAsunto());
            if (id != null) {
                correo.enviar(id, "aviso", para, null, c, correo.enlace(ruta), null);
            }
        } catch (RuntimeException ex) {
            log.warn("No se pudo enviar por correo el aviso {}: {}", n.getId(), ex.getMessage());
        }
    }
}
