package ec.com.eeasa.sisproj.actividades.web;

import ec.com.eeasa.sisproj.actividades.servicio.ActividadDto;
import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Agenda personal, «Requiere atención» y acciones sobre plazos y actividades. */
@RestController
@RequestMapping("/api/actividades")
@RequiredArgsConstructor
public class ActividadController {

    private final ActividadServicio servicio;

    @GetMapping("/agenda")
    public List<ActividadDto> agenda(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
                                     @RequestParam(defaultValue = "todas") String estado) {
        return servicio.agenda(SesionActual.get(), desde, hasta, estado);
    }

    @GetMapping("/atencion")
    public Pagina<ActividadDto> atencion(@RequestParam(defaultValue = "1") int pagina, @RequestParam(defaultValue = "10") int tamano) {
        return servicio.atencion(SesionActual.get(), pagina, Math.min(tamano, 100));
    }

    @GetMapping("/{id}")
    public ActividadDto detalle(@PathVariable Long id) {
        return servicio.detalle(SesionActual.get(), id);
    }

    @PutMapping("/{id}")
    public ActividadDto editar(@PathVariable Long id, @RequestBody ActividadServicio.Solicitud s) {
        return servicio.editar(SesionActual.get(), id, s);
    }

    @PutMapping("/{id}/responsable")
    public void responsable(@PathVariable Long id, @RequestBody Map<String, Long> cuerpo) {
        servicio.cambiarResponsable(SesionActual.get(), id, cuerpo.get("responsableId"));
    }

    @PostMapping(value = "/{id}/cumplir", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ActividadDto cumplir(@PathVariable Long id, @RequestPart("datos") ActividadServicio.Cumplimiento c,
                                @RequestPart(value = "comprobante", required = false) MultipartFile comprobante) {
        return servicio.cumplir(SesionActual.get(), id, c, comprobante);
    }

    @PostMapping("/{id}/reabrir")
    public void reabrir(@PathVariable Long id) {
        servicio.reabrir(SesionActual.get(), id);
    }

    @DeleteMapping("/{id}")
    public void eliminar(@PathVariable Long id) {
        servicio.eliminar(SesionActual.get(), id);
    }
}
