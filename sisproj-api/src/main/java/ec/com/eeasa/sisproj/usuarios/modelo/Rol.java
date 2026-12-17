package ec.com.eeasa.sisproj.usuarios.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

import javax.persistence.*;
import java.util.LinkedHashSet;
import java.util.Set;

/** Rol del SISPROJ y sus permisos (Administración › Roles y permisos). Los de sistema no se eliminan. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_ROL")
public class Rol {

    @Id
    private String codigo;

    private String nombre;

    private String descripcion;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean sistema = false;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "SPJ_ROL_PERMISO", joinColumns = @JoinColumn(name = "ROL"))
    @Column(name = "PERMISO")
    private Set<String> permisos = new LinkedHashSet<>();

    public interface Repositorio extends JpaRepository<Rol, String> {
    }
}
