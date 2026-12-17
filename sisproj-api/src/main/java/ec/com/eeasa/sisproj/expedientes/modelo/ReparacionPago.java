package ec.com.eeasa.sisproj.expedientes.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;

/** Pago de la reparación integral (Fiscalía). Registrar un pago NO cierra el expediente. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_REPARACION_PAGO")
public class ReparacionPago {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "EXPEDIENTE_ID")
    private Long expedienteId;

    private LocalDate fecha;

    private BigDecimal monto;

    private String descripcion;

    @Column(name = "USUARIO_ID")
    private Long usuarioId;

    @Column(name = "FECHA_REGISTRO", insertable = false, updatable = false)
    private LocalDateTime fechaRegistro;

    @ElementCollection
    @CollectionTable(name = "SPJ_REPARACION_PAGO_ARCHIVO", joinColumns = @JoinColumn(name = "PAGO_ID"))
    @Column(name = "ARCHIVO_ID")
    private Set<Long> archivos = new LinkedHashSet<>();
}
