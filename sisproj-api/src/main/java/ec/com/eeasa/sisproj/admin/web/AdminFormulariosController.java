package ec.com.eeasa.sisproj.admin.web;

import com.fasterxml.jackson.databind.JsonNode;
import ec.com.eeasa.sisproj.admin.FormulariosAdminServicio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Administración › Configuración de formularios (solo el rol Administrador: /api/admin/**). La versión publicada de cada formulario
 * se lee con el catálogo (/api/catalogo); aquí van el borrador, la publicación y el historial de versiones.
 */
@RestController
@RequestMapping("/api/admin/formularios")
@RequiredArgsConstructor
public class AdminFormulariosController {

    private final FormulariosAdminServicio servicio;

    @Data
    public static class Borrador {
        private String nombre;
        private JsonNode definicion;
    }

    @GetMapping
    public List<FormulariosAdminServicio.Estado> estados() {
        return servicio.estados();
    }

    @GetMapping("/{grupo}")
    public FormulariosAdminServicio.Editor editor(@PathVariable Long grupo) {
        return servicio.editor(grupo);
    }

    @PutMapping("/{grupo}/borrador")
    public void guardar(@PathVariable Long grupo, @RequestBody Borrador b) {
        servicio.guardarBorrador(grupo, b.getNombre(), b.getDefinicion());
    }

    @DeleteMapping("/{grupo}/borrador")
    public void descartar(@PathVariable Long grupo) {
        servicio.descartar(grupo);
    }

    @PostMapping("/{grupo}/publicar")
    public Map<String, Integer> publicar(@PathVariable Long grupo) {
        return Collections.singletonMap("version", servicio.publicar(grupo));
    }

    @PostMapping("/{grupo}/restaurar/{version}")
    public void restaurar(@PathVariable Long grupo, @PathVariable int version) {
        servicio.restaurar(grupo, version);
    }
}
