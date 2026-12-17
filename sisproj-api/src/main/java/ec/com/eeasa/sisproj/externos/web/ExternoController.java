package ec.com.eeasa.sisproj.externos.web;

import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.documentos.servicio.ArchivoServicio;
import ec.com.eeasa.sisproj.externos.modelo.DocumentoExterno;
import ec.com.eeasa.sisproj.externos.servicio.ExternoDto;
import ec.com.eeasa.sisproj.externos.servicio.ExternoServicio;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Map;

/** Bandeja externa: documentos recibidos fuera de sissol. */
@RestController
@RequestMapping("/api/externos")
@RequiredArgsConstructor
public class ExternoController {

    private final ExternoServicio servicio;
    private final ArchivoServicio archivos;

    @GetMapping
    public ExternoServicio.Bandeja bandeja(@RequestParam(defaultValue = "Todos") String filtro, @RequestParam(required = false) String q,
                                           @RequestParam(defaultValue = "1") int pagina, @RequestParam(defaultValue = "10") int tamano,
                                           @RequestParam(required = false) String ir) {
        return servicio.bandeja(filtro, q, pagina, Math.min(tamano, 100), ir);
    }

    @GetMapping("/sin-vincular")
    public Pagina<ExternoDto> sinVincular(@RequestParam(required = false) String q, @RequestParam(defaultValue = "1") int pagina,
                                          @RequestParam(defaultValue = "10") int tamano) {
        return servicio.sinVincular(q, pagina, Math.min(tamano, 100));
    }

    /** ¿Existe ya ese Nº de oficio? 204 si no existe. */
    @GetMapping("/oficio")
    public ResponseEntity<ExternoDto> porOficio(@RequestParam String numero) {
        return servicio.porOficio(numero).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/{codigo}")
    public ExternoDto detalle(@PathVariable String codigo) {
        return servicio.detalle(codigo);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ExternoDto registrar(@RequestPart("datos") ExternoServicio.Registro datos, @RequestPart("adjuntos") List<MultipartFile> adjuntos) {
        DocumentoExterno d = servicio.registrar(SesionActual.get(), datos, adjuntos);
        return servicio.detalle(d.getCodigo());
    }

    @PostMapping("/{codigo}/descartar")
    public void descartar(@PathVariable String codigo, @RequestBody Map<String, String> cuerpo) {
        servicio.descartar(SesionActual.get(), codigo, cuerpo.get("motivo"));
    }

    @PostMapping("/{codigo}/reactivar")
    public void reactivar(@PathVariable String codigo) {
        servicio.reactivar(SesionActual.get(), codigo);
    }

    @GetMapping("/{codigo}/adjuntos/{archivoId}")
    public void adjunto(@PathVariable String codigo, @PathVariable Long archivoId, HttpServletResponse res) throws IOException {
        servicio.exigirAdjunto(codigo, archivoId);
        archivos.enviar(archivoId, res);
    }
}
