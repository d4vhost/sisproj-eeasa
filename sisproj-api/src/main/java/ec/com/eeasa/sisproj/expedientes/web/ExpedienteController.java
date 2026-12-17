package ec.com.eeasa.sisproj.expedientes.web;

import ec.com.eeasa.sisproj.actividades.servicio.ActividadDto;
import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import ec.com.eeasa.sisproj.documentos.modelo.Documento;
import ec.com.eeasa.sisproj.documentos.servicio.ArchivoServicio;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.documentos.servicio.DocumentoDto;
import ec.com.eeasa.sisproj.expedientes.servicio.*;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/** Expedientes jurídicos: listado, detalle, creación (asistente) y todas las acciones de la ventana del expediente. */
@RestController
@RequestMapping("/api/expedientes")
@RequiredArgsConstructor
public class ExpedienteController {

    private final ExpedienteConsulta consulta;
    private final ExpedienteServicio servicio;
    private final ActividadServicio actividades;
    private final ArchivoServicio archivos;
    private final CodigoServicio codigos;
    private final CatalogoServicio catalogo;
    private final PorVincularServicio porVincular;
    private final ec.com.eeasa.sisproj.reportes.Exportador exportador;

    /** Listado (Expedientes jurídicos, cada proceso y grupo, Archivados). Los parámetros son los campos de {@link ExpedienteConsulta.Filtro}. */
    @GetMapping
    public ExpedienteConsulta.Listado listar(ExpedienteConsulta.Filtro f) {
        f.setTamano(Math.min(Math.max(f.getTamano(), 1), 500));
        return consulta.listar(SesionActual.get(), f);
    }

    /** El mismo listado, completo, en Excel, PDF o CSV (queda en la auditoría). */
    @GetMapping("/exportar")
    public void exportar(ExpedienteConsulta.Filtro f, @RequestParam(defaultValue = "xlsx") String formato, HttpServletResponse res) throws IOException {
        exportador.enviar(res, consulta.tabla(SesionActual.get(), f), formato, f.isArchivados() ? "expedientes_archivados" : "expedientes");
    }

    /** Historial del expediente en PDF (historial completo) o Excel (hoja de seguimiento). */
    @GetMapping("/{codigo}/historial/exportar")
    public void exportarHistorial(@PathVariable String codigo, @RequestParam(defaultValue = "pdf") String formato, HttpServletResponse res) throws IOException {
        exportador.enviar(res, consulta.tablaHistorial(SesionActual.get(), codigo), formato, "trazabilidad_" + codigo);
    }

    /** Lista corta para elegir un expediente (vincular, relacionar, programar desde la agenda). */
    @GetMapping("/opciones")
    public List<ExpedienteFila> opciones(@RequestParam(defaultValue = "false") boolean archivados) {
        return consulta.filas(SesionActual.get(), archivados);
    }

    /** Activos y archivados que coinciden con el texto (vincular un trámite o documento externo a un expediente). */
    @GetMapping("/buscar")
    public List<ExpedienteFila> buscar(@RequestParam(required = false) String q) {
        return consulta.buscar(SesionActual.get(), q);
    }

    /** Código provisional del asistente (siglas del proceso + año + secuencial); el definitivo se asigna al crear. */
    @GetMapping("/codigo-provisional")
    public Map<String, String> codigoProvisional(@RequestParam String proceso) {
        return Collections.singletonMap("codigo", codigos.provisional(catalogo.proceso(proceso).getSigla()));
    }

    /** «Vincular a un expediente existente»: trámites sissol y documentos externos que aún no tienen expediente. */
    @GetMapping("/por-vincular")
    public PorVincularServicio.Respuesta porVincular(@RequestParam(defaultValue = "Todos") String filtro, @RequestParam(required = false) String q,
                                                     @RequestParam(defaultValue = "1") int pagina, @RequestParam(defaultValue = "10") int tamano) {
        return porVincular.listar(SesionActual.get(), filtro, q, pagina, Math.min(Math.max(tamano, 1), 100));
    }

    @GetMapping("/{codigo}")
    public ExpedienteDetalle detalle(@PathVariable String codigo) {
        return consulta.detalle(SesionActual.get(), codigo);
    }

    /** Asistente «Crear o vincular expediente»: datos en la parte «datos» (JSON) y los archivos en «archivos». */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, String> crear(@RequestPart("datos") Solicitudes.Crear datos,
                                     @RequestPart(value = "archivos", required = false) List<MultipartFile> archivosSubidos) {
        return Collections.singletonMap("codigo", servicio.crear(SesionActual.get(), datos, archivosSubidos));
    }

    @PutMapping("/{codigo}")
    public ExpedienteDetalle actualizar(@PathVariable String codigo, @RequestBody Solicitudes.Actualizar s) {
        servicio.actualizar(SesionActual.get(), codigo, s);
        return consulta.detalle(SesionActual.get(), codigo);
    }

    @PostMapping("/{codigo}/relaciones")
    public void relacionar(@PathVariable String codigo, @RequestBody Solicitudes.Relacion r) {
        servicio.relacionar(SesionActual.get(), codigo, r);
    }

    @DeleteMapping("/{codigo}/relaciones/{id}")
    public void quitarRelacion(@PathVariable String codigo, @PathVariable Long id) {
        servicio.quitarRelacion(SesionActual.get(), codigo, id);
    }

    @PostMapping("/{codigo}/tramites")
    public void vincularTramite(@PathVariable String codigo, @RequestBody Solicitudes.Vinculo v) {
        servicio.vincularTramite(SesionActual.get(), codigo, v.getEmtrId(), v.getRelacion());
    }

    @DeleteMapping("/{codigo}/tramites/{emtrId}")
    public void desvincularTramite(@PathVariable String codigo, @PathVariable Long emtrId) {
        servicio.desvincularTramite(SesionActual.get(), codigo, emtrId);
    }

    @PostMapping("/{codigo}/externos")
    public void vincularExterno(@PathVariable String codigo, @RequestBody Solicitudes.Vinculo v) {
        servicio.vincularExterno(SesionActual.get(), codigo, v.getExterno(), v.getRelacion());
    }

    @DeleteMapping("/{codigo}/externos/{externo}")
    public void desvincularExterno(@PathVariable String codigo, @PathVariable String externo) {
        servicio.desvincularExterno(SesionActual.get(), codigo, externo);
    }

    @PostMapping("/{codigo}/actuaciones")
    public void actuacion(@PathVariable String codigo, @RequestBody Solicitudes.Actuacion a) {
        servicio.registrarActuacion(SesionActual.get(), codigo, a);
    }

    @PostMapping("/{codigo}/actividades")
    public ActividadDto programar(@PathVariable String codigo, @RequestBody ActividadServicio.Solicitud s) {
        return actividades.programar(SesionActual.get(), codigo, s);
    }

    @PostMapping(value = "/{codigo}/documentos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public DocumentoDto cargar(@PathVariable String codigo, @RequestPart("archivo") MultipartFile archivo,
                               @RequestParam(required = false) String tipo, @RequestParam(required = false) String actuacion,
                               @RequestParam(required = false) String observacion,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha,
                               @RequestParam(required = false) Long responsable) {
        Documento d = servicio.cargarDocumento(SesionActual.get(), codigo, archivo, tipo, actuacion, observacion, fecha, responsable);
        return DocumentoDto.de(d);
    }

    /** Quita un documento cargado a mano («Desvincular documento»). */
    @DeleteMapping("/{codigo}/documentos/{id}")
    public void quitarDocumento(@PathVariable String codigo, @PathVariable Long id) {
        servicio.quitarDocumento(SesionActual.get(), codigo, id);
    }

    /** Estado de una actuación jurídica. */
    @PutMapping("/{codigo}/actuaciones/{id}")
    public void estadoActuacion(@PathVariable String codigo, @PathVariable Long id, @RequestBody Solicitudes.EstadoActuacion a) {
        servicio.estadoActuacion(SesionActual.get(), codigo, id, a.getEstado());
    }

    @PutMapping("/{codigo}/documentos/{id}/revision")
    public void revisar(@PathVariable String codigo, @PathVariable Long id, @RequestBody Solicitudes.Revision r) {
        servicio.revisarDocumento(SesionActual.get(), codigo, id, r);
    }

    /** Contenido de un archivo del expediente (documento, adjunto externo vinculado, soporte de pago o comprobante). */
    @GetMapping("/{codigo}/archivos/{archivoId}")
    public void archivo(@PathVariable String codigo, @PathVariable Long archivoId, HttpServletResponse res) throws IOException {
        servicio.exigirArchivo(SesionActual.get(), codigo, archivoId);
        archivos.enviar(archivoId, res);
    }

    @PostMapping("/{codigo}/resolucion")
    public void resolver(@PathVariable String codigo, @RequestBody Solicitudes.Resolucion r) {
        servicio.resolver(SesionActual.get(), codigo, r);
    }

    @PostMapping("/{codigo}/archivar")
    public void archivar(@PathVariable String codigo, @RequestBody Solicitudes.Archivo a) {
        servicio.archivar(SesionActual.get(), codigo, a);
    }

    @PostMapping("/{codigo}/reabrir")
    public void reabrir(@PathVariable String codigo) {
        servicio.reabrir(SesionActual.get(), codigo);
    }

    @PostMapping(value = "/{codigo}/pagos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public void pago(@PathVariable String codigo, @RequestPart("datos") Solicitudes.Pago p,
                     @RequestPart(value = "soportes", required = false) List<MultipartFile> soportes) {
        servicio.registrarPago(SesionActual.get(), codigo, p, soportes);
    }

    @PutMapping(value = "/{codigo}/pagos/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public void editarPago(@PathVariable String codigo, @PathVariable Long id, @RequestPart("datos") Solicitudes.Pago p,
                           @RequestPart(value = "soportes", required = false) List<MultipartFile> soportes) {
        servicio.editarPago(SesionActual.get(), codigo, id, p, soportes);
    }
}
