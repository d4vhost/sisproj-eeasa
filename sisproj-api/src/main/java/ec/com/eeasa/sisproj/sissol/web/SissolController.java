package ec.com.eeasa.sisproj.sissol.web;

import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import ec.com.eeasa.sisproj.sissol.servicio.FichaTramite;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import ec.com.eeasa.sisproj.sissol.servicio.TramiteFila;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpServletResponse;
import javax.validation.Valid;
import javax.validation.constraints.NotBlank;
import javax.validation.constraints.NotEmpty;
import java.io.IOException;
import java.util.List;

/** Integración de SOLO LECTURA con sissol (vistas VW_JUR_*). Lo único que se guarda es propio del SISPROJ (descartes). */
@RestController
@RequestMapping("/api/sissol")
@RequiredArgsConstructor
public class SissolController {

    private final SissolServicio servicio;

    @Data
    public static class Descarte {
        @NotEmpty private List<Long> tramites;
        @NotBlank(message = "Seleccione un motivo.") private String motivo;
        private String comentario;
    }

    @GetMapping("/tramites")
    public SissolServicio.Bandeja bandeja(@RequestParam(defaultValue = "Todos") String filtro, @RequestParam(required = false) String q,
                                          @RequestParam(required = false) String estado, @RequestParam(defaultValue = "fecha") String orden,
                                          @RequestParam(defaultValue = "-1") int dir, @RequestParam(defaultValue = "1") int pagina,
                                          @RequestParam(defaultValue = "10") int tamano, @RequestParam(required = false) Long ir) {
        return servicio.bandeja(SesionActual.get(), filtro, q, estado, orden, dir, pagina, Math.min(tamano, 100), ir);
    }

    @GetMapping("/por-clasificar")
    public Pagina<TramiteFila> porClasificar(@RequestParam(required = false) String q, @RequestParam(defaultValue = "1") int pagina,
                                             @RequestParam(defaultValue = "10") int tamano) {
        return servicio.porClasificar(SesionActual.get(), q, pagina, Math.min(tamano, 100));
    }

    /** Trámites sin vincular para vincularlos a un expediente (primero los sugeridos para él). */
    @GetMapping("/por-vincular")
    public List<TramiteFila> porVincular(@RequestParam(required = false) String expediente) {
        return servicio.paraExpediente(SesionActual.get(), expediente);
    }

    @GetMapping("/descartados")
    public Pagina<TramiteFila> descartados(@RequestParam(required = false) String q, @RequestParam(defaultValue = "1") int pagina,
                                           @RequestParam(defaultValue = "10") int tamano) {
        return servicio.descartados(SesionActual.get(), q, pagina, Math.min(tamano, 100));
    }

    /** Búsqueda por número de trámite (exacto o parcial). */
    @GetMapping("/buscar")
    public List<TramiteFila> buscar(@RequestParam String numero, @RequestParam(defaultValue = "false") boolean candidatos) {
        return servicio.buscarPorNumero(SesionActual.get(), numero, candidatos);
    }

    @GetMapping("/tramites/{emtrId}")
    public FichaTramite ficha(@PathVariable long emtrId) {
        return servicio.ficha(SesionActual.get(), emtrId);
    }

    @GetMapping("/tramites/{emtrId}/documentos/{etadId}/contenido")
    public void documento(@PathVariable long emtrId, @PathVariable long etadId, HttpServletResponse res) throws IOException {
        servicio.descargar(SesionActual.get(), emtrId, etadId, res);
    }

    @PostMapping("/descartar")
    public void descartar(@Valid @RequestBody Descarte d) {
        servicio.descartar(SesionActual.get(), d.getTramites(), d.getMotivo(), d.getComentario());
    }

    @PostMapping("/tramites/{emtrId}/reactivar")
    public TramiteFila reactivar(@PathVariable long emtrId) {
        return servicio.reactivar(SesionActual.get(), emtrId);
    }
}
