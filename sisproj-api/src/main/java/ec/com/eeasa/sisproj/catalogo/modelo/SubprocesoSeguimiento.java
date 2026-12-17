package ec.com.eeasa.sisproj.catalogo.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;

/** Opciones de seguimiento de un subproceso (p. ej. Denuncia · Indagación previa · Instrucción fiscal). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_SUBPROCESO_SEGUIMIENTO")
public class SubprocesoSeguimiento {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer orden;

    private String nombre;
}
