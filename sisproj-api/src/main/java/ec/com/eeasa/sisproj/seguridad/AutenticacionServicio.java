package ec.com.eeasa.sisproj.seguridad;

import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.config.SisprojPropiedades;
import ec.com.eeasa.sisproj.notificaciones.servicio.NotificacionServicio;
import ec.com.eeasa.sisproj.usuarios.dto.PerfilDto;
import ec.com.eeasa.sisproj.usuarios.modelo.Rol;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Optional;

/**
 * Ingreso con el usuario de la SISSOL (mmorales, parcos…) o el correo institucional.
 * Tras {@code sisproj.seguridad.intentos-maximos} claves erradas la cuenta se bloquea {@code minutos-bloqueo} minutos.
 */
@Service
@RequiredArgsConstructor
public class AutenticacionServicio {

    private final UsuarioRepositorio usuarios;
    private final PasswordEncoder claves;
    private final JwtServicio jwt;
    private final SisprojPropiedades props;
    private final AuditoriaServicio auditoria;
    private final NotificacionServicio notificaciones;
    private final Rol.Repositorio roles;

    @Data
    public static class Ingreso {
        private String token;
        private long expiraEnMs;
        private PerfilDto usuario;
        private LocalDateTime ingresoAnterior;
        /** Ingresó con una contraseña temporal: debe cambiarla ahora. */
        private boolean cambiarClave;
    }

    @Transactional(noRollbackFor = NegocioException.class)
    public Ingreso ingresar(String usuario, String clave) {
        String u = usuario == null ? "" : usuario.trim();
        Optional<Usuario> op = usuarios.findByUsuarioIgnoreCase(u);
        if (!op.isPresent() && u.contains("@")) {
            op = usuarios.findByCorreoIgnoreCase(u);
        }
        if (!op.isPresent() || !Boolean.TRUE.equals(op.get().getActivo()) || op.get().getClaveHash() == null) {
            auditoria.registrar(op.isPresent() ? op.get().getUsuario() : "Desconocido", "Inicio de sesión", "cuenta: " + u,
                    op.isPresent() ? "Cuenta inactiva" : "Usuario inexistente", "Fallido");
            throw new NegocioException(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos.");
        }
        Usuario cta = op.get();
        LocalDateTime ahora = LocalDateTime.now();
        if (cta.getBloqueadoHasta() != null && cta.getBloqueadoHasta().isAfter(ahora)) {
            auditoria.registrar(cta.getUsuario(), "Inicio de sesión", "cuenta: " + cta.getUsuario(), "Cuenta bloqueada temporalmente", "Fallido");
            throw new NegocioException(HttpStatus.UNAUTHORIZED, "La cuenta está bloqueada temporalmente. Intente de nuevo a las "
                    + cta.getBloqueadoHasta().format(DateTimeFormatter.ofPattern("HH:mm")) + ".");
        }
        if (!claves.matches(clave == null ? "" : clave, cta.getClaveHash())) {
            int n = (cta.getIntentosFallidos() == null ? 0 : cta.getIntentosFallidos()) + 1;
            int max = props.getSeguridad().getIntentosMaximos();
            cta.setIntentosFallidos(n);
            auditoria.registrar(cta.getUsuario(), "Inicio de sesión", "cuenta: " + cta.getUsuario(),
                    "Contraseña incorrecta (" + n + (n == 1 ? " intento)" : " intentos)"), "Fallido");
            if (n >= max) {
                cta.setIntentosFallidos(0);
                cta.setBloqueadoHasta(ahora.plusMinutes(props.getSeguridad().getMinutosBloqueo()));
                throw new NegocioException(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos. La cuenta quedó bloqueada "
                        + props.getSeguridad().getMinutosBloqueo() + " minutos.");
            }
            int quedan = max - n;
            throw new NegocioException(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos. "
                    + (quedan == 1 ? "Queda 1 intento" : "Quedan " + quedan + " intentos") + " antes del bloqueo temporal de la cuenta.");
        }
        Ingreso r = new Ingreso();
        r.setIngresoAnterior(cta.getUltimoIngreso());
        cta.setIntentosFallidos(0);
        cta.setBloqueadoHasta(null);
        cta.setUltimoIngreso(ahora);
        r.setToken(jwt.emitir(UsuarioSesion.de(cta)));
        r.setExpiraEnMs(jwt.getDuracionMs());
        r.setUsuario(perfil(cta));
        r.setCambiarClave(Boolean.TRUE.equals(cta.getCambiarClave()));
        auditoria.registrar(cta.getUsuario(), "Inicio de sesión", "Cuenta", Boolean.TRUE.equals(cta.getCambiarClave())
                ? "Autenticación institucional (contraseña temporal)" : "Autenticación institucional", "Exitoso");
        return r;
    }

    /** Perfil de la cuenta con el nombre real de su rol (roles personalizados de Administración › Roles y permisos). */
    public PerfilDto perfil(Usuario u) {
        return PerfilDto.de(u, roles.findById(u.getRol() == null ? "" : u.getRol()).map(Rol::getNombre).orElse(null));
    }

    /** «¿Olvidó su contraseña?»: avisa a los administradores para que la restablezcan (no revela si la cuenta existe). */
    @Transactional
    public void solicitarRecuperacion(String dato) {
        String d = dato == null ? "" : dato.trim();
        Optional<Usuario> u = usuarios.findByUsuarioIgnoreCase(d);
        if (!u.isPresent()) {
            u = usuarios.findByCorreoIgnoreCase(d);
        }
        if (u.isPresent()) {
            Usuario cta = u.get();
            for (Usuario adm : usuarios.findByRolAndActivo(Usuario.ROL_ADMIN, true)) {
                notificaciones.crear(adm.getId(), "sys", "Solicitud para restablecer contraseña",
                        cta.getNombre() + " (" + cta.getUsuario() + ") pidió restablecer su contraseña.", "usr", String.valueOf(cta.getId()));
            }
            auditoria.registrar(cta.getUsuario(), "Recuperar contraseña", "Cuenta", "Solicitud enviada a los administradores", "Exitoso");
        }
    }

    @Transactional
    public void cambiarClave(Long usuarioId, String actual, String nueva) {
        Usuario cta = usuarios.findById(usuarioId).orElseThrow(() -> NegocioException.noEncontrado("La cuenta no existe"));
        if (!claves.matches(actual == null ? "" : actual, cta.getClaveHash())) {
            throw NegocioException.invalido("La contraseña actual no es correcta");
        }
        validarClave(nueva);
        if (claves.matches(nueva, cta.getClaveHash())) {
            throw NegocioException.invalido("La nueva contraseña debe ser distinta de la actual");
        }
        cta.setClaveHash(claves.encode(nueva));
        cta.setCambiarClave(false);
        auditoria.registrar(cta.getUsuario(), "Cambio de contraseña", "Cuenta", "La persona cambió su contraseña", "Exitoso");
    }

    public static void validarClave(String nueva) {
        if (nueva == null || nueva.length() < 8 || !nueva.matches(".*\\d.*") || !nueva.matches(".*[A-Za-zÁÉÍÓÚáéíóúÑñ].*")) {
            throw NegocioException.invalido("La contraseña debe tener al menos 8 caracteres, con letras y números");
        }
    }
}
