package ec.com.eeasa.sisproj.usuarios.repositorio;

import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UsuarioRepositorio extends JpaRepository<Usuario, Long> {

    Optional<Usuario> findByUsuarioIgnoreCase(String usuario);

    Optional<Usuario> findByCorreoIgnoreCase(String correo);

    /** Los lógicos S/N van como parámetro (Hibernate aplica el convertidor; con «True» en el nombre no lo hace). */
    List<Usuario> findByActivoOrderByNombre(Boolean activo);

    List<Usuario> findByRolAndActivo(String rol, Boolean activo);

    boolean existsByRol(String rol);

    List<Usuario> findByClaveHashIsNull();
}
