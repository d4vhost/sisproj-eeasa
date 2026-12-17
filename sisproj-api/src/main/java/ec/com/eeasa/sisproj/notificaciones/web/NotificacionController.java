package ec.com.eeasa.sisproj.notificaciones.web;

import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.notificaciones.modelo.Notificacion;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.notificaciones.servicio.NotificacionServicio;
import ec.com.eeasa.sisproj.notificaciones.servicio.VistaCorreo;
import ec.com.eeasa.sisproj.correo.CorreoEnvio;
import ec.com.eeasa.sisproj.correo.CorreoServicio;
import java.util.Collections;
import java.util.Map;
import org.springframework.http.HttpStatus;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Avisos de la persona (campana y ventana Notificaciones) y sus preferencias. */
@RestController
@RequestMapping("/api/notificaciones")
@RequiredArgsConstructor
public class NotificacionController {

    private final NotificacionServicio servicio;
    private final VistaCorreo vista;
    private final CorreoServicio correo;

    @GetMapping
    public Pagina<Notificacion> listar(@RequestParam(defaultValue = "todas") String filtro, @RequestParam(defaultValue = "1") int pagina,
                                       @RequestParam(defaultValue = "10") int tamano) {
        return servicio.listar(SesionActual.get().getId(), filtro, pagina, Math.min(tamano, 100));
    }

    @GetMapping("/conteo")
    public NotificacionServicio.Conteo conteo() {
        return servicio.contar(SesionActual.get().getId());
    }

    @PostMapping("/{id}/leida")
    public void leida(@PathVariable Long id) {
        servicio.marcarLeida(SesionActual.get().getId(), id);
    }

    @PostMapping("/leidas")
    public void todasLeidas() {
        servicio.marcarTodas(SesionActual.get().getId());
    }

    @GetMapping("/preferencias")
    public NotificacionServicio.PreferenciasDto preferencias() {
        return servicio.preferencias(SesionActual.get().getId());
    }

    /** Preferencias › «Vista previa del correo» de un aviso (rec · hoy · venc · sis · ext · pend · asig · doc). */
    @GetMapping("/vista-previa")
    public VistaCorreo.Correo vistaPrevia(@RequestParam(defaultValue = "rec") String aviso, @RequestParam(required = false) Long actividad,
                                          @RequestParam(required = false) Integer dias) {
        return vista.previa(SesionActual.get(), aviso, actividad, dias);
    }

    /**
     * «Enviar prueba a mi correo»: el recordatorio de ejemplo de la cuenta, a sus correos de destino. 503 si el servidor no tiene
     * correo configurado; 502 si el servidor de correo lo rechazó.
     */
    @PostMapping("/prueba")
    public Map<String, Object> prueba() {
        if (!correo.disponible()) {
            throw new NegocioException(HttpStatus.SERVICE_UNAVAILABLE, "El envío de correos aún no está configurado en este servidor.");
        }
        VistaCorreo.Correo c = vista.previa(SesionActual.get(), "rec", null, null);
        if (c.getVacio() != null) {
            c = vista.previa(SesionActual.get(), "asig", null, null);
        }
        c.setAsunto("[Prueba] " + (c.getAsunto() == null ? "Correo de prueba del SISPROJ" : c.getAsunto()));
        String estado = correo.enviar(null, "prueba", c.getPara(), null, c, correo.urlSistema(), null);
        if (!CorreoEnvio.ENVIADO.equals(estado)) {
            throw new NegocioException(HttpStatus.BAD_GATEWAY, "El servidor de correo no aceptó el mensaje. Revise la configuración del correo.");
        }
        return Collections.singletonMap("para", c.getPara());
    }

    @PutMapping("/preferencias")
    public NotificacionServicio.PreferenciasDto guardar(@RequestBody NotificacionServicio.PreferenciasDto d) {
        return servicio.guardarPreferencias(SesionActual.get().getId(), d);
    }
}
