package ec.com.eeasa.sisproj.admin.web;

import ec.com.eeasa.sisproj.admin.ListasAdminServicio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Administración › Listas de selección (solo el rol Administrador: /api/admin/**). Las listas se leen con el catálogo
 * (/api/catalogo); aquí van los cambios y dónde las usan los formularios.
 */
@RestController
@RequestMapping("/api/admin/listas")
@RequiredArgsConstructor
public class AdminListasController {

    private final ListasAdminServicio servicio;

    @Data
    public static class Nombre {
        private String nombre;
    }

    @Data
    public static class Opcion {
        private String valor;
        private String extra;
    }

    @GetMapping("/uso")
    public Map<String, List<String>> uso() {
        return servicio.usoEnFormularios();
    }

    @PostMapping
    public Map<String, String> crear(@RequestBody Nombre n) {
        return Collections.singletonMap("id", servicio.crear(n.getNombre()));
    }

    @PutMapping("/{id}")
    public void renombrar(@PathVariable String id, @RequestBody Nombre n) {
        servicio.renombrar(id, n.getNombre());
    }

    @DeleteMapping("/{id}")
    public void eliminar(@PathVariable String id) {
        servicio.eliminar(id);
    }

    @PutMapping("/{id}/otro")
    public void permiteOtro(@PathVariable String id, @RequestParam boolean valor) {
        servicio.permiteOtro(id, valor);
    }

    @PostMapping("/{id}/items")
    public Map<String, Long> agregar(@PathVariable String id, @RequestBody Opcion o) {
        return Collections.singletonMap("id", servicio.agregar(id, o.getValor(), o.getExtra()));
    }

    @PostMapping("/{id}/items/varias")
    public Map<String, Integer> agregarVarias(@PathVariable String id, @RequestBody List<String> valores) {
        return Collections.singletonMap("agregadas", servicio.agregarVarias(id, valores));
    }

    @PutMapping("/{id}/items/{item}")
    public void editar(@PathVariable String id, @PathVariable Long item, @RequestBody Opcion o) {
        servicio.editar(id, item, o.getValor(), o.getExtra());
    }

    @PutMapping("/{id}/items/{item}/activo")
    public void activo(@PathVariable String id, @PathVariable Long item, @RequestParam boolean valor) {
        servicio.activo(id, item, valor);
    }

    @PutMapping("/{id}/items/{item}/mover")
    public void mover(@PathVariable String id, @PathVariable Long item, @RequestParam int direccion) {
        servicio.mover(id, item, direccion);
    }

    @DeleteMapping("/{id}/items/{item}")
    public void quitar(@PathVariable String id, @PathVariable Long item) {
        servicio.quitar(id, item);
    }
}
