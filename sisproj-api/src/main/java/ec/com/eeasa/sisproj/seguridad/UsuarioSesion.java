package ec.com.eeasa.sisproj.seguridad;

import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import lombok.AllArgsConstructor;
import lombok.Getter;

import java.io.Serializable;

/** Quién hace la petición (viene del token JWT). */
@Getter
@AllArgsConstructor
public class UsuarioSesion implements Serializable {

    private final Long id;
    private final String usuario;
    private final String nombre;
    private final String rol;
    private final String usuarioSissol;

    public boolean esAdministrador() {
        return Usuario.ROL_ADMIN.equals(rol);
    }

    public static UsuarioSesion de(Usuario u) {
        return new UsuarioSesion(u.getId(), u.getUsuario(), u.getNombre(), u.getRol(), u.getUsuarioSissol());
    }
}
