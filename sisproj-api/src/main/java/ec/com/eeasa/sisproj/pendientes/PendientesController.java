package ec.com.eeasa.sisproj.pendientes;

import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import ec.com.eeasa.sisproj.externos.modelo.DocumentoExterno;
import ec.com.eeasa.sisproj.externos.repositorio.ExternoRepositorio;
import ec.com.eeasa.sisproj.notificaciones.servicio.NotificacionServicio;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import ec.com.eeasa.sisproj.sissol.servicio.TramiteFila;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/** Números del menú: Pendientes (por clasificar + requiere atención), Trámites (sin vincular), Agenda (vencidas) y campana. */
@RestController
@RequestMapping("/api/pendientes")
@RequiredArgsConstructor
public class PendientesController {

    private final SissolServicio sissol;
    private final ActividadServicio actividades;
    private final ExternoRepositorio externos;
    private final NotificacionServicio notificaciones;

    @GetMapping("/conteo")
    public Map<String, Long> conteo() {
        UsuarioSesion u = SesionActual.get();
        long sis = sissol.contarPorClasificar(u);
        long aten = actividades.contarAtencion(u);
        Map<String, Long> m = new LinkedHashMap<>();
        m.put("porClasificar", sis);
        m.put("atencion", aten);
        m.put("total", sis + aten);
        m.put("sissol", sissol.bandeja(u, TramiteFila.SIN_VINCULAR, null, null, null, -1, 1, 1, null).getConteos().getOrDefault(TramiteFila.SIN_VINCULAR, 0L));
        m.put("externos", externos.countByEstado(DocumentoExterno.SIN_VINCULAR));
        m.put("vencidas", actividades.contarVencidas(u));
        m.put("avisos", notificaciones.contar(u.getId()).getNoLeidas());
        return m;
    }
}
