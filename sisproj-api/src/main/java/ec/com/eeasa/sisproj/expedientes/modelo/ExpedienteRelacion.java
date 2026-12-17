package ec.com.eeasa.sisproj.expedientes.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;

/** Relación entre expedientes (Antecedente, Relacionado, Misma causa, Acumulado…). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_EXPEDIENTE_RELACION")
public class ExpedienteRelacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "EXPEDIENTE_ID")
    private Long expedienteId;

    @Column(name = "RELACIONADO_ID")
    private Long relacionadoId;

    private String tipo;

    private String nota;
}
