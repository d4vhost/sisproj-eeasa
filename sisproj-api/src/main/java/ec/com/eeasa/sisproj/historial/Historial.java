package ec.com.eeasa.sisproj.historial;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;

/**
 * Evento de la trazabilidad del expediente. CATEGORIA: sis (sissol) · ext (documento externo) · exp (expediente) · act (actuación)
 * · not (notificación) · doc (documento) · aud (audiencia / actividad) · rec (recordatorio) · res (resolución) · arc (archivo).
 * USUARIO_ID nulo = registro automático de sissol.
 */
@Getter
@Setter
@Entity
@Table(name = "SPJ_HISTORIAL")
public class Historial {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "EXPEDIENTE_ID")
    private Long expedienteId;

    @Column(name = "FECHA_HORA")
    private LocalDateTime fechaHora;

    private String categoria;

    private String tipo;

    private String titulo;

    private String descripcion;

    @Column(name = "USUARIO_ID")
    private Long usuarioId;

    private String documento;

    private String referencia;

    private String estado;

    @Lob
    private String detalle;
}
