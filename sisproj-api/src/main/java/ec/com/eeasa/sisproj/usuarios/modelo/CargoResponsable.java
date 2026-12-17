package ec.com.eeasa.sisproj.usuarios.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;

/** Cargos del equipo jurídico a los que se asignan expedientes (Asesor Jurídico, Especialista, Patrocinio, Pasante). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_CARGO_RESPONSABLE")
public class CargoResponsable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer orden;

    private String cargo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "USUARIO_ID")
    private Usuario usuario;
}
