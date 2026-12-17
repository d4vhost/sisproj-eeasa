package ec.com.eeasa.sisproj.expedientes.modelo;

import ec.com.eeasa.sisproj.comun.jpa.JsonConvertidor;
import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Expediente jurídico. Código «SIGLA-AÑO-NNNN» (AM, JUR, FS, GI) generado con SPJ_SECUENCIA.
 * DATOS: valores de los campos específicos del formulario de su proceso (JSON).
 */
@Getter
@Setter
@Entity
@Table(name = "SPJ_EXPEDIENTE")
public class Expediente {

    public static final String ARCHIVADO = "Archivado";
    public static final String RESUELTO = "Resuelto";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String codigo;

    @Column(name = "PROCESO_ID")
    private String procesoId;

    @Column(name = "GRUPO_ID")
    private Long grupoId;

    @Column(name = "SUBPROCESO_ID")
    private Long subprocesoId;

    @Column(name = "CATEGORIA_ID")
    private Long categoriaId;

    private String seguimiento;

    private Integer etapa = 0;

    private String asunto;

    @Column(name = "NUM_CAUSA")
    private String numCausa;

    private String estado;

    private String prioridad = "Media";

    @Column(name = "RESPONSABLE_ID")
    private Long responsableId;

    @Column(name = "FECHA_APERTURA")
    private LocalDate fechaApertura;

    /** SIS (trámite sissol) · EXT (documento externo) · MAN (registro directo). */
    private String origen;

    @Column(name = "NUM_OFICIO")
    private String numOficio;

    @Lob
    private String antecedentes;

    @Lob
    @Convert(converter = JsonConvertidor.class)
    private Map<String, Object> datos = new LinkedHashMap<>();

    @Column(name = "MONTO_REPARACION")
    private BigDecimal montoReparacion;

    private String resultado;

    @Column(name = "VALOR_RECUPERADO")
    private BigDecimal valorRecuperado;

    @Column(name = "FECHA_CIERRE")
    private LocalDate fechaCierre;

    @Column(name = "OBSERVACION_CIERRE")
    private String observacionCierre;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean archivado = false;

    @Column(name = "CREADO_POR")
    private String creadoPor;

    @Column(name = "FECHA_CREACION", insertable = false, updatable = false)
    private LocalDateTime fechaCreacion;

    @Column(name = "MODIFICADO_POR")
    private String modificadoPor;

    @Column(name = "FECHA_MODIFICACION")
    private LocalDateTime fechaModificacion;

    @Version
    private Integer version;

    @ElementCollection
    @CollectionTable(name = "SPJ_EXPEDIENTE_COLABORADOR", joinColumns = @JoinColumn(name = "EXPEDIENTE_ID"))
    @Column(name = "USUARIO_ID")
    private Set<Long> colaboradores = new LinkedHashSet<>();

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "EXPEDIENTE_ID", nullable = false)
    @OrderBy("orden")
    private List<ExpedienteParte> partes = new ArrayList<>();

    public boolean estaCerrado() {
        return ARCHIVADO.equals(estado) || Boolean.TRUE.equals(archivado);
    }
}
