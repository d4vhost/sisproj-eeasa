package ec.com.eeasa.sisproj.documentos.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Documento del expediente. ORIGEN: SISSOL (adjunto de un trámite vinculado: ETAD_ID, el contenido sigue en sissol) ·
 * CARGA (subido en el SISPROJ: ARCHIVO_ID) · EXTERNO (adjunto de un documento externo vinculado: ARCHIVO_ID).
 */
@Getter
@Setter
@Entity
@Table(name = "SPJ_DOCUMENTO")
public class Documento {

    public static final String SISSOL = "SISSOL";
    public static final String CARGA = "CARGA";
    public static final String EXTERNO = "EXTERNO";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "EXPEDIENTE_ID")
    private Long expedienteId;

    private String origen;

    /** Cómo llegó: sissol · Correo empresarial · Carga manual · Ventanilla. */
    private String medio;

    private String nombre;

    @Column(name = "TIPO_DOCUMENTO")
    private String tipoDocumento;

    private String actuacion;

    private LocalDate fecha;

    @Column(name = "ARCHIVO_ID")
    private Long archivoId;

    @Column(name = "ETAD_ID")
    private Long etadId;

    @Column(name = "NUMERO_TRAMITE")
    private String numeroTramite;

    @Column(name = "DOCUMENTO_EXTERNO_ID")
    private Long documentoExternoId;

    private Integer paginas;

    private Long bytes;

    @Column(name = "SUBIDO_POR")
    private String subidoPor;

    @Column(name = "RESPONSABLE_ID")
    private Long responsableId;

    /** PENDIENTE · REVISADO · OBSERVADO */
    @Column(name = "ESTADO_REVISION")
    private String estadoRevision = "PENDIENTE";

    private String observacion;

    @Column(name = "FECHA_REGISTRO", insertable = false, updatable = false)
    private LocalDateTime fechaRegistro;
}
