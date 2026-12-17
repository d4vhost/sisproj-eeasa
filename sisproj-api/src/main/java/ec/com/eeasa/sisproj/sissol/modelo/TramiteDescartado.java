package ec.com.eeasa.sisproj.sissol.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;

/** Trámite de sissol marcado en el SISPROJ como «No requiere seguimiento» (tabla propia; sissol no se modifica). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_TRAMITE_SISSOL")
public class TramiteDescartado {

    @Id
    @Column(name = "EMTR_ID")
    private Long emtrId;

    @Column(name = "NUMERO_TRAMITE")
    private String numeroTramite;

    private String estado = "DESCARTADO";

    private String motivo;

    private String observacion;

    @Column(name = "USUARIO_ID")
    private Long usuarioId;

    private LocalDateTime fecha;
}
