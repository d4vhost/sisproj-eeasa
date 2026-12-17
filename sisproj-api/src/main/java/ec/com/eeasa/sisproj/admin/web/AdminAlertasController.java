package ec.com.eeasa.sisproj.admin.web;

import ec.com.eeasa.sisproj.admin.AlertasAdminServicio;
import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.correo.CorreoEnvio;
import ec.com.eeasa.sisproj.notificaciones.servicio.AlertasServicio;
import ec.com.eeasa.sisproj.notificaciones.servicio.VistaCorreo;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import ec.com.eeasa.sisproj.reportes.ReporteProgramadoServicio;
import java.util.stream.Collectors;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.Map;

/** Administración › Configuración de alertas (solo el rol Administrador: /api/admin/**). */
@RestController
@RequestMapping("/api/admin/alertas")
@RequiredArgsConstructor
public class AdminAlertasController {

    private final AlertasAdminServicio servicio;
    private final VistaCorreo vista;
    private final AlertasServicio alertas;
    private final ReporteProgramadoServicio reportes;
    private final CorreoEnvio.Repositorio envios;
    private final AuditoriaServicio auditoria;

    @Data
    public static class Preferencias {
        private String hora;
        private Boolean finesSemana;
        private Boolean resumenDiario;
    }

    @GetMapping
    public AlertasAdminServicio.Config config() {
        return servicio.config();
    }

    @PostMapping("/reglas")
    public Map<String, Long> crear(@RequestBody AlertasAdminServicio.Regla r) {
        return Collections.singletonMap("id", servicio.crear(r));
    }

    @PutMapping("/reglas/{id}/activa")
    public void activa(@PathVariable Long id, @RequestParam boolean valor) {
        servicio.activa(id, valor);
    }

    @PutMapping("/preferencias")
    public void preferencias(@RequestBody Preferencias p) {
        servicio.preferencias(p.getHora(), p.getFinesSemana(), p.getResumenDiario());
    }

    /**
     * Ejecuta ahora las tandas de alertas cuya hora ya pasó y que hoy no se han ejecutado (las mismas que corren solas cada día).
     * fecha/hora: para recuperar un día concreto (pruebas y contingencias); por omisión, ahora.
     */
    @PostMapping("/ejecutar")
    public Map<String, Object> ejecutar(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha,
                                               @RequestParam(required = false) String hora) {
        LocalDateTime ahora = LocalDateTime.now(AlertasServicio.ZONA);
        if (fecha != null || hora != null) {
            LocalTime h = hora == null ? LocalTime.of(23, 59) : LocalTime.parse(hora);
            ahora = LocalDateTime.of(fecha == null ? ahora.toLocalDate() : fecha, h);
        }
        List<AlertasServicio.Tanda> r = alertas.revisar(ahora);
        List<ReporteProgramadoServicio.Envio> rep = reportes.enviarPendientes(ahora);
        auditoria.registrar("Configuración", "Alertas", "Ejecución manual de alertas: " + (r.isEmpty() ? "sin tandas pendientes"
                : r.stream().map(t -> t.getHora() + " " + t.getEstado().toLowerCase() + " (" + t.getAvisos() + " avisos)").collect(Collectors.joining(", ")))
                + (rep.isEmpty() ? "" : " · " + rep.size() + " reportes programados"), "Exitoso");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("tandas", r);
        m.put("reportes", rep);
        return m;
    }

    /** Los últimos 50 correos registrados (enviados, sin servidor o con error), para revisar el envío. */
    @GetMapping("/envios")
    public List<CorreoEnvio> envios() {
        return envios.findTop50ByTipoNotOrderByIdDesc("tanda");
    }

    /** Vista previa del correo automático para cualquier actividad pendiente: dias &gt; 0 antes · 0 vence hoy · −1 vencida. */
    @GetMapping("/vista-previa")
    public VistaCorreo.Correo vistaPrevia(@RequestParam(required = false) Long actividad, @RequestParam(defaultValue = "3") int dias) {
        return vista.previaRegla(actividad, Math.max(-1, Math.min(30, dias)));
    }
}
