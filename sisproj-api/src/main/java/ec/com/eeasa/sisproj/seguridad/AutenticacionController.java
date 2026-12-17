package ec.com.eeasa.sisproj.seguridad;

import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.usuarios.dto.PerfilDto;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import javax.validation.Valid;
import javax.validation.constraints.NotBlank;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AutenticacionController {

    private final AutenticacionServicio servicio;
    private final UsuarioRepositorio usuarios;

    @Data
    public static class Credenciales {
        @NotBlank(message = "Ingrese su usuario.")
        private String usuario;
        @NotBlank(message = "Ingrese su contraseña.")
        private String clave;
    }

    @Data
    public static class CambioClave {
        @NotBlank private String actual;
        @NotBlank private String nueva;
    }

    @PostMapping("/ingresar")
    public AutenticacionServicio.Ingreso ingresar(@Valid @RequestBody Credenciales c) {
        return servicio.ingresar(c.getUsuario(), c.getClave());
    }

    @PostMapping("/recuperar")
    public void recuperar(@RequestBody java.util.Map<String, String> cuerpo) {
        servicio.solicitarRecuperacion(cuerpo.get("dato"));
    }

    @GetMapping("/perfil")
    public PerfilDto perfil() {
        return usuarios.findById(SesionActual.get().getId()).map(servicio::perfil)
                .orElseThrow(() -> NegocioException.noEncontrado("La cuenta ya no existe"));
    }

    @PostMapping("/clave")
    public void cambiarClave(@Valid @RequestBody CambioClave c) {
        servicio.cambiarClave(SesionActual.get().getId(), c.getActual(), c.getNueva());
    }
}
