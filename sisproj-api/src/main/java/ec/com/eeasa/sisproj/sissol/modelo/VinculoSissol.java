package ec.com.eeasa.sisproj.sissol.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;

/** Vínculo expediente ↔ trámite de sissol (guarda EMTR_ID y Nº de trámite; no copia datos de sissol). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_VINCULO_SISSOL")
public class VinculoSissol {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "EXPEDIENTE_ID")
    private Long expedienteId;

    @Column(name = "EMTR_ID")
    private Long emtrId;

    @Column(name = "NUMERO_TRAMITE")
    private String numeroTramite;

    /** Documento de ingreso · Documento de respaldo · Nueva notificación… */
    private String relacion;

    @Column(name = "USUARIO_ID")
    private Long usuarioId;

    private LocalDateTime fecha;
}
