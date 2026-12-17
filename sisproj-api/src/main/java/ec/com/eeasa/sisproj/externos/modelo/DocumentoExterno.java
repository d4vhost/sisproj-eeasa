package ec.com.eeasa.sisproj.externos.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;

/** Documento recibido fuera de sissol (correo, ventanilla, notificación judicial electrónica). Nº de oficio único. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_DOCUMENTO_EXTERNO")
public class DocumentoExterno {

    public static final String SIN_VINCULAR = "SIN_VINCULAR";
    public static final String VINCULADO = "VINCULADO";
    public static final String DESCARTADO = "DESCARTADO";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String codigo;

    @Column(name = "NUM_OFICIO")
    private String numOficio;

    @Column(name = "FECHA_RECEPCION")
    private LocalDateTime fechaRecepcion;

    private String remitente;

    @Column(name = "CORREO_REMITENTE")
    private String correoRemitente;

    private String asunto;

    private String estado = SIN_VINCULAR;

    @Column(name = "MOTIVO_DESCARTE")
    private String motivoDescarte;

    @Column(name = "EXPEDIENTE_ID")
    private Long expedienteId;

    private String relacion;

    @Column(name = "FECHA_VINCULO")
    private LocalDateTime fechaVinculo;

    @Column(name = "VINCULADO_POR")
    private Long vinculadoPor;

    @Column(name = "REGISTRADO_POR")
    private Long registradoPor;

    @Column(name = "FECHA_REGISTRO")
    private LocalDateTime fechaRegistro;

    @ElementCollection
    @CollectionTable(name = "SPJ_DOCUMENTO_EXTERNO_ADJUNTO", joinColumns = @JoinColumn(name = "DOCUMENTO_EXTERNO_ID"))
    @Column(name = "ARCHIVO_ID")
    @OrderBy
    private Set<Long> adjuntos = new LinkedHashSet<>();
}
