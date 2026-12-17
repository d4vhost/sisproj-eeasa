package ec.com.eeasa.sisproj.documentos.servicio;

import ec.com.eeasa.sisproj.documentos.modelo.Documento;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Documento del expediente (cargado o recibido como documento externo). */
@Data
public class DocumentoDto {
    private Long id;
    private String origen;
    private String medio;
    private String nombre;
    private String tipoDocumento;
    private String actuacion;
    private LocalDate fecha;
    private Long archivoId;
    private Long documentoExternoId;
    private String documentoExternoCodigo;
    private Integer paginas;
    private Long bytes;
    private String subidoPor;
    private Long responsableId;
    private String estadoRevision;
    private String observacion;
    private LocalDateTime fechaRegistro;

    public static DocumentoDto de(Documento d) {
        DocumentoDto x = new DocumentoDto();
        x.id = d.getId();
        x.origen = d.getOrigen();
        x.medio = d.getMedio();
        x.nombre = d.getNombre();
        x.tipoDocumento = d.getTipoDocumento();
        x.actuacion = d.getActuacion();
        x.fecha = d.getFecha();
        x.archivoId = d.getArchivoId();
        x.documentoExternoId = d.getDocumentoExternoId();
        x.paginas = d.getPaginas();
        x.bytes = d.getBytes();
        x.subidoPor = d.getSubidoPor();
        x.responsableId = d.getResponsableId();
        x.estadoRevision = d.getEstadoRevision();
        x.observacion = d.getObservacion();
        x.fechaRegistro = d.getFechaRegistro();
        return x;
    }

    /** Archivo adjunto (sin contenido). */
    @Data
    public static class ArchivoDto {
        private Long id;
        private String nombre;
        private String tipoMime;
        private Long bytes;
        private LocalDateTime fecha;
        private String subidoPor;
    }
}
