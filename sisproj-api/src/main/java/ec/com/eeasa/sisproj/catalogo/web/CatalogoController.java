package ec.com.eeasa.sisproj.catalogo.web;

import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoDto;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/catalogo")
@RequiredArgsConstructor
public class CatalogoController {

    private final CatalogoServicio servicio;

    /** Procesos › grupos › subprocesos › categorías, listas, formularios, equipo, cargos, feriados y parámetros. */
    @GetMapping
    public CatalogoDto completo() {
        return servicio.completo();
    }
}
