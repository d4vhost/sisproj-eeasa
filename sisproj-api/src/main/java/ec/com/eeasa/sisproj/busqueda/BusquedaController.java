package ec.com.eeasa.sisproj.busqueda;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteConsulta;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteFila;
import ec.com.eeasa.sisproj.externos.servicio.ExternoServicio;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Búsqueda global de la barra superior: expedientes, trámites sissol, documentos externos y personas involucradas. */
@RestController
@RequestMapping("/api/busqueda")
@RequiredArgsConstructor
public class BusquedaController {

    private final ExpedienteConsulta consulta;
    private final ExpedienteRepositorio expedientes;
    private final SissolServicio sissol;
    private final ExternoServicio externos;
    private final BusquedaAvanzadaServicio avanzada;
    private final ec.com.eeasa.sisproj.reportes.Exportador exportador;

    @GetMapping("/rapida")
    public Map<String, Object> rapida(@RequestParam String q) {
        UsuarioSesion u = SesionActual.get();
        Map<String, Object> r = new LinkedHashMap<>();
        String t = Textos.normalizar(q);
        if (t.length() < 2) {
            return r;
        }
        List<ExpedienteFila> exp = consulta.buscar(u, q);
        r.put("expedientes", exp.stream().limit(5).map(e -> mapa("codigo", e.getCodigo(), "asunto", e.getAsunto(), "procesoId", e.getProcesoId()))
                .collect(Collectors.toList()));
        r.put("tramites", sissol.buscarTexto(u, q, 4).stream()
                .map(x -> mapa("emtrId", x.getEmtrId(), "numero", x.getNumeroTramite(), "oficio", x.getNumeroOficio(), "asunto", x.getAsunto()))
                .collect(Collectors.toList()));
        r.put("externos", externos.bandeja("Todos", q, 1, 4, null).getPagina().getContenido().stream()
                .map(x -> mapa("codigo", x.getCodigo(), "oficio", x.getNumOficio(), "remitente", x.getRemitente(), "asunto", x.getAsunto()))
                .collect(Collectors.toList()));
        Map<Long, ExpedienteFila> vis = exp.stream().collect(Collectors.toMap(ExpedienteFila::getId, Function.identity(), (a, b) -> a));
        List<Map<String, Object>> personas = new ArrayList<>();
        for (Object[] p : expedientes.partes()) {
            ExpedienteFila e = vis.get((Long) p[0]);
            if (e != null && Textos.normalizar((String) p[2]).contains(t) && personas.size() < 3) {
                personas.add(mapa("nombre", p[2], "rol", p[1], "expediente", e.getCodigo()));
            }
        }
        r.put("personas", personas);
        return r;
    }

    /** Búsqueda avanzada: expedientes, trámites sissol, documentos y actuaciones en una lista paginada. */
    @GetMapping("/avanzada")
    public ec.com.eeasa.sisproj.comun.web.Pagina<BusquedaAvanzadaServicio.Fila> avanzada(BusquedaAvanzadaServicio.Criterios c) {
        return avanzada.buscar(SesionActual.get(), c);
    }

    @GetMapping("/avanzada/exportar")
    public void exportarAvanzada(BusquedaAvanzadaServicio.Criterios c, @RequestParam(defaultValue = "xlsx") String formato,
                                 javax.servlet.http.HttpServletResponse res) throws java.io.IOException {
        exportador.enviar(res, avanzada.tabla(SesionActual.get(), c), formato, "busqueda");
    }

    private static Map<String, Object> mapa(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            if (kv[i + 1] != null) {
                m.put((String) kv[i], kv[i + 1]);
            }
        }
        return m;
    }
}
