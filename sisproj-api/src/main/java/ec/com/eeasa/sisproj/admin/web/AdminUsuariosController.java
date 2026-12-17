package ec.com.eeasa.sisproj.admin.web;

import ec.com.eeasa.sisproj.admin.ClaveTemporalCorreo;
import ec.com.eeasa.sisproj.admin.UsuariosAdminServicio;
import ec.com.eeasa.sisproj.reportes.Exportador;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalDate;
import java.util.List;

/** Administración › Usuarios y permisos (solo el rol Administrador: /api/admin/**). */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminUsuariosController {

    private final UsuariosAdminServicio servicio;
    private final ClaveTemporalCorreo claves;
    private final Exportador exportador;

    @GetMapping("/usuarios")
    public List<UsuariosAdminServicio.UsuarioAdmin> usuarios() {
        return servicio.listar();
    }

    @PostMapping("/usuarios")
    public UsuariosAdminServicio.ClaveTemporal crear(@RequestBody UsuariosAdminServicio.Solicitud s) {
        // el correo sale después de guardar la cuenta (fuera de la transacción)
        return claves.notificar(servicio.crear(s), true, !Boolean.FALSE.equals(s.getEnviarCorreo()));
    }

    @PutMapping("/usuarios/{id}")
    public UsuariosAdminServicio.UsuarioAdmin editar(@PathVariable Long id, @RequestBody UsuariosAdminServicio.Solicitud s) {
        return servicio.editar(id, s, SesionActual.get());
    }

    @PutMapping("/usuarios/{id}/activo")
    public UsuariosAdminServicio.UsuarioAdmin activo(@PathVariable Long id, @RequestParam boolean valor) {
        return servicio.activar(id, valor, SesionActual.get());
    }

    /** Contraseña temporal: va al correo institucional (o, sin servidor de correo, se muestra una vez); se cambia al ingresar. */
    @PostMapping("/usuarios/{id}/clave")
    public UsuariosAdminServicio.ClaveTemporal restablecer(@PathVariable Long id) {
        return claves.notificar(servicio.restablecer(id), false, true);
    }

    @GetMapping("/usuarios/exportar")
    public void exportarUsuarios(@RequestParam(defaultValue = "xlsx") String formato, HttpServletResponse res) throws IOException {
        exportador.enviar(res, servicio.tablaUsuarios(), formato, "usuarios");
    }

    @GetMapping("/roles")
    public UsuariosAdminServicio.Matriz roles() {
        return servicio.matriz();
    }

    @PostMapping("/roles")
    public UsuariosAdminServicio.RolDto crearRol(@RequestBody UsuariosAdminServicio.NuevoRol s) {
        return servicio.crearRol(s);
    }

    @PutMapping("/roles/{rol}/permisos/{permiso}")
    public void permiso(@PathVariable String rol, @PathVariable String permiso, @RequestParam boolean valor) {
        servicio.permiso(rol, permiso, valor);
    }

    @GetMapping("/auditoria")
    public UsuariosAdminServicio.AuditoriaPagina auditoria(@RequestParam(required = false) String q, @RequestParam(required = false) String accion,
                                                           @RequestParam(required = false) String resultado,
                                                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
                                                           @RequestParam(defaultValue = "1") int pagina, @RequestParam(defaultValue = "15") int tamano) {
        return servicio.auditoria(q, accion, resultado, desde, pagina, tamano);
    }

    @GetMapping("/auditoria/exportar")
    public void exportarAuditoria(@RequestParam(required = false) String q, @RequestParam(required = false) String accion,
                                  @RequestParam(required = false) String resultado,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
                                  @RequestParam(defaultValue = "csv") String formato, HttpServletResponse res) throws IOException {
        exportador.enviar(res, servicio.tablaAuditoria(q, accion, resultado, desde), formato, "auditoria");
    }
}
