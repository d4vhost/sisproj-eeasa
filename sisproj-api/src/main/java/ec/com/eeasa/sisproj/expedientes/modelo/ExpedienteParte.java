package ec.com.eeasa.sisproj.expedientes.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;

/** Parte procesal (actor, demandado, víctima, procesado, testigo…). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_EXPEDIENTE_PARTE")
public class ExpedienteParte {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer orden;

    private String rol;

    private String nombre;

    private String identificacion;

    private String patrocinio;
}
