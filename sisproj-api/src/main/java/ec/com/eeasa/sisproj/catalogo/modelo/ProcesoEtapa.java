package ec.com.eeasa.sisproj.catalogo.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;

/** Etapas del avance del expediente en cada proceso (la barra de etapas del expediente). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_PROCESO_ETAPA")
public class ProcesoEtapa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer orden;

    private String nombre;
}
