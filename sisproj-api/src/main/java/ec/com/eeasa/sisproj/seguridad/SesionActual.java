package ec.com.eeasa.sisproj.seguridad;

import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import javax.servlet.http.HttpServletRequest;

/** Acceso a la persona que hace la petición y a su IP (para auditoría). */
public final class SesionActual {

    private SesionActual() { }

    public static UsuarioSesion get() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !(a.getPrincipal() instanceof UsuarioSesion)) {
            throw new NegocioException(HttpStatus.UNAUTHORIZED, "La sesión terminó. Vuelva a ingresar.");
        }
        return (UsuarioSesion) a.getPrincipal();
    }

    public static UsuarioSesion getOpcional() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a != null && a.getPrincipal() instanceof UsuarioSesion ? (UsuarioSesion) a.getPrincipal() : null;
    }

    public static String ip() {
        ServletRequestAttributes r = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (r == null) {
            return null;
        }
        HttpServletRequest req = r.getRequest();
        String f = req.getHeader("X-Forwarded-For");
        return f != null && !f.isEmpty() ? f.split(",")[0].trim() : req.getRemoteAddr();
    }
}
