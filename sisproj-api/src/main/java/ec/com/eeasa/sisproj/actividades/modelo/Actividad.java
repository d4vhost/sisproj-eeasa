package ec.com.eeasa.sisproj.actividades.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Plazo o actividad del expediente (audiencia, entrega de escrito, informe…) con sus recordatorios. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_ACTIVIDAD")
public class Actividad {

    public static final String PENDIENTE = "PENDIENTE";
    public static final String CUMPLIDA = "CUMPLIDA";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "EXPEDIENTE_ID")
    private Long expedienteId;

    private String tipo;

    private String descripcion;

    @Column(name = "FECHA_LIMITE")
    private LocalDate fechaLimite;

    private String hora;

    private String lugar;

    @Column(name = "RESPONSABLE_ID")
    private Long responsableId;

    private String estado = PENDIENTE;

    /** Cómo se calculó la fecha: «Fecha expresa», «10 días hábiles», «5 días calendario»… */
    private String computo;

    @Column(name = "FECHA_CUMPLIDA")
    private LocalDate fechaCumplida;

    @Column(name = "MEDIO_CUMPLIMIENTO")
    private String medioCumplimiento;

    /** Archivo con el comprobante del cumplimiento (opcional). */
    @Column(name = "COMPROBANTE_ID")
    private Long comprobanteId;

    private String observacion;

    @Column(name = "CREADO_POR")
    private String creadoPor;

    @Column(name = "FECHA_CREACION", insertable = false, updatable = false)
    private LocalDateTime fechaCreacion;

    @ElementCollection
    @CollectionTable(name = "SPJ_ACTIVIDAD_RECORDATORIO", joinColumns = @JoinColumn(name = "ACTIVIDAD_ID"))
    @OrderBy("diasAntes DESC")
    private List<Recordatorio> recordatorios = new ArrayList<>();

    public boolean estaCumplida() {
        return CUMPLIDA.equals(estado);
    }
}
