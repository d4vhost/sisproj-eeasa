package ec.com.eeasa.sisproj.admin;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.correo.CorreoEnvio;
import ec.com.eeasa.sisproj.correo.CorreoServicio;
import ec.com.eeasa.sisproj.notificaciones.servicio.VistaCorreo;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.Collections;
import java.util.stream.Collectors;

/**
 * Contraseña temporal por correo («Enviar correo de activación» al registrar una cuenta y «Restablecer contraseña»): va solo al
 * correo institucional. Si salió, la respuesta ya no trae la contraseña; si no hay servidor de correo o el envío falló, se devuelve
 * para mostrarla una vez (como antes). El registro de envíos guarda el asunto y el destinatario, nunca la contraseña.
 */
@Service
@RequiredArgsConstructor
public class ClaveTemporalCorreo {

    private final CorreoServicio correo;

    public UsuariosAdminServicio.ClaveTemporal notificar(UsuariosAdminServicio.ClaveTemporal r, boolean nueva, boolean enviar) {
        UsuariosAdminServicio.UsuarioAdmin u = r.getUsuario();
        if (!enviar) {
            return r;
        }
        if (!correo.disponible()) {
            r.setAviso("El envío de correos aún no está configurado en este servidor.");
            return r;
        }
        if (Textos.vacio(u.getCorreo())) {
            r.setAviso("La cuenta no tiene correo institucional.");
            return r;
        }
        VistaCorreo.Correo c = new VistaCorreo.Correo();
        c.setAsunto(nueva ? "[SISPROJ] Su cuenta del Sistema de Procesos Jurídicos" : "[SISPROJ] Contraseña restablecida");
        c.setTitulo(nueva ? "Cuenta creada en el SISPROJ" : "Contraseña restablecida");
        c.setSaludo("Estimada/o " + (Textos.vacio(u.getTitulo()) ? "" : u.getTitulo() + " ")
                + Arrays.stream(u.getNombre().trim().split("\\s+")).limit(2).collect(Collectors.joining(" ")) + ":");
        c.setIntro(nueva ? "Se creó su cuenta en el Sistema de Procesos Jurídicos (SISPROJ) de la EEASA. Ingrese con estos datos:"
                : "Se restableció la contraseña de su cuenta del SISPROJ. Ingrese con estos datos:");
        VistaCorreo.Fila f1 = new VistaCorreo.Fila();
        f1.setK("Usuario");
        f1.setV(u.getUsuario());
        f1.setNegrita(true);
        VistaCorreo.Fila f2 = new VistaCorreo.Fila();
        f2.setK("Contraseña temporal");
        f2.setV(r.getClave());
        f2.setNegrita(true);
        c.getFilas().add(f1);
        c.getFilas().add(f2);
        c.setCierre("Al ingresar, el sistema le pedirá cambiarla. Si no esperaba este correo, comuníquese con el administrador del SISPROJ.");
        c.setBoton("Ingresar al SISPROJ");
        String para = u.getNombre() + " <" + u.getCorreo().trim() + ">";
        String estado = correo.enviar(null, "clave", Collections.singletonList(para), null, c, correo.enlace("login"), null);
        if (CorreoEnvio.ENVIADO.equals(estado)) {
            r.setEnviadoA(u.getCorreo().trim());
            r.setClave(null);
        } else {
            r.setAviso("No se pudo enviar el correo: entréguele esta contraseña personalmente.");
        }
        return r;
    }
}
