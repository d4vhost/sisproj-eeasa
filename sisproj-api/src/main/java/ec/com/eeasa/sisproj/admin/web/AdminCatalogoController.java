package ec.com.eeasa.sisproj.admin.web;

import ec.com.eeasa.sisproj.admin.CatalogoAdminServicio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Administración › Configuración de módulos y Subprocesos y categorías (solo el rol Administrador: /api/admin/**). La lectura del
 * catálogo es la de siempre (/api/catalogo); aquí van los cambios y los contadores de uso.
 */
@RestController
@RequestMapping("/api/admin/catalogo")
@RequiredArgsConstructor
public class AdminCatalogoController {

    private final CatalogoAdminServicio servicio;

    @Data
    public static class Nombre {
        private String nombre;
    }

    @GetMapping("/uso")
    public CatalogoAdminServicio.Uso uso() {
        return servicio.uso();
    }

    @PutMapping("/procesos/{id}/activo")
    public void procesoActivo(@PathVariable String id, @RequestParam boolean valor) {
        servicio.procesoActivo(id, valor);
    }

    @PutMapping("/procesos/{id}/etapas")
    public void etapas(@PathVariable String id, @RequestBody List<String> etapas) {
        servicio.etapas(id, etapas);
    }

    @PutMapping("/procesos/{id}/responsable")
    public void responsable(@PathVariable String id, @RequestParam(required = false) Long usuario) {
        servicio.responsable(id, usuario);
    }

    @PostMapping("/procesos/{id}/grupos")
    public Map<String, Long> crearGrupo(@PathVariable String id, @RequestBody Nombre n) {
        return Collections.singletonMap("id", servicio.crearGrupo(id, n.getNombre()));
    }

    @PutMapping("/grupos/{id}/activo")
    public void grupoActivo(@PathVariable Long id, @RequestParam boolean valor) {
        servicio.grupoActivo(id, valor);
    }

    @PostMapping("/grupos/{id}/subprocesos")
    public Map<String, Long> crearSubproceso(@PathVariable Long id, @RequestBody Nombre n) {
        return Collections.singletonMap("id", servicio.crearSubproceso(id, n.getNombre()));
    }

    @PutMapping("/subprocesos/{id}")
    public void renombrarSubproceso(@PathVariable Long id, @RequestBody Nombre n) {
        servicio.renombrarSubproceso(id, n.getNombre());
    }

    @PutMapping("/subprocesos/{id}/activo")
    public void subprocesoActivo(@PathVariable Long id, @RequestParam boolean valor) {
        servicio.subprocesoActivo(id, valor);
    }

    @DeleteMapping("/subprocesos/{id}")
    public void eliminarSubproceso(@PathVariable Long id) {
        servicio.eliminarSubproceso(id);
    }

    @PostMapping("/subprocesos/{id}/categorias")
    public Map<String, Long> crearCategoria(@PathVariable Long id, @RequestBody Nombre n) {
        return Collections.singletonMap("id", servicio.crearCategoria(id, n.getNombre()));
    }

    @DeleteMapping("/categorias/{id}")
    public void eliminarCategoria(@PathVariable Long id) {
        servicio.eliminarCategoria(id);
    }
}
