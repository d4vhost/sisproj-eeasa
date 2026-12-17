package ec.com.eeasa.sisproj.usuarios.dto;

import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import lombok.Data;

import java.time.LocalDateTime;

/** Datos públicos de una cuenta (nunca incluye la clave). */
@Data
public class PerfilDto {

    private Long id;
    private String usuario;
    private String nombre;
    private String titulo;
    private String nombreCorto;
    private String cargo;
    private String rol;
    private String rolNombre;
    private boolean coordinador;
    private String correo;
    private String correoPersonal;
    private String usuarioSissol;
    private String color;
    private boolean activo;
    private LocalDateTime ultimoIngreso;
    /** Tiene una contraseña temporal: debe cambiarla antes de seguir. */
    private boolean cambiarClave;

    /** Con el nombre del rol tal como se ve en Administración › Roles y permisos (incluye los personalizados). */
    public static PerfilDto de(Usuario u, String rolNombre) {
        PerfilDto d = de(u);
        if (rolNombre != null) {
            d.rolNombre = rolNombre;
        }
        return d;
    }

    public static PerfilDto de(Usuario u) {
        PerfilDto d = new PerfilDto();
        d.id = u.getId();
        d.usuario = u.getUsuario();
        d.nombre = u.getNombre();
        d.titulo = u.getTitulo();
        d.nombreCorto = u.getCorto();
        d.cargo = u.getCargo();
        d.rol = u.getRol();
        d.rolNombre = u.esAdministrador() ? "Administrador" : "Usuario jurídico";
        d.coordinador = Boolean.TRUE.equals(u.getCoordinador());
        d.correo = u.getCorreo();
        d.correoPersonal = u.getCorreoPersonal();
        d.usuarioSissol = u.getUsuarioSissol();
        d.color = u.getColor();
        d.activo = Boolean.TRUE.equals(u.getActivo());
        d.ultimoIngreso = u.getUltimoIngreso();
        d.cambiarClave = Boolean.TRUE.equals(u.getCambiarClave());
        return d;
    }
}
