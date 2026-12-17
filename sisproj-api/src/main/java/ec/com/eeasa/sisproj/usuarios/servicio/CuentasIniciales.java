package ec.com.eeasa.sisproj.usuarios.servicio;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.config.SisprojPropiedades;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Al arrancar:
 * <ul>
 *   <li>Desarrollo: pone la contraseña de demostración ({@code sisproj.demo.clave}) a las cuentas que aún no tienen.</li>
 *   <li>Producción: si no existe ningún administrador, crea el primero con {@code sisproj.admin-inicial.*}.</li>
 * </ul>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CuentasIniciales implements ApplicationRunner {

    private final UsuarioRepositorio usuarios;
    private final PasswordEncoder claves;
    private final SisprojPropiedades props;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        String demo = props.getDemo().getClave();
        if (!Textos.vacio(demo)) {
            for (Usuario u : usuarios.findByClaveHashIsNull()) {
                u.setClaveHash(claves.encode(demo));
                log.info("Cuenta de demostración lista: {}", u.getUsuario());
            }
        }
        SisprojPropiedades.AdminInicial adm = props.getAdminInicial();
        if (!Textos.vacio(adm.getUsuario()) && !Textos.vacio(adm.getClave()) && !usuarios.existsByRol(Usuario.ROL_ADMIN)) {
            Usuario u = new Usuario();
            u.setUsuario(adm.getUsuario().trim().toLowerCase());
            u.setNombre("Administrador del SISPROJ");
            u.setNombreCorto("Administrador");
            u.setCargo("Administrador del sistema");
            u.setRol(Usuario.ROL_ADMIN);
            u.setColor("#646464");
            u.setClaveHash(claves.encode(adm.getClave()));
            u.setCambiarClave(true);   // la clave vino de una variable del servidor: se cambia al primer ingreso
            usuarios.save(u);
            log.warn("Se creó el administrador inicial «{}». El sistema le pedirá cambiar la contraseña al ingresar.", u.getUsuario());
        }
    }
}
