package ec.com.eeasa.sisproj.historial.web;

import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteConsulta;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteFila;
import ec.com.eeasa.sisproj.historial.HistorialServicio;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Consultas › Historial y trazabilidad: expedientes con su último movimiento (el detalle está en la pestaña Historial). */
@RestController
@RequestMapping("/api/trazabilidad")
@RequiredArgsConstructor
public class TrazabilidadController {

    private final ExpedienteConsulta consulta;
    private final HistorialServicio historial;

    @Data
    public static class Fila {
        private ExpedienteFila expediente;
        private long eventos;
        private LocalDateTime ultimoFecha;
        private String ultimoTitulo;
        private String ultimoTipo;
    }

    @GetMapping
    public Pagina<Fila> listar(@RequestParam(required = false) String q, @RequestParam(defaultValue = "1") int pagina,
                               @RequestParam(defaultValue = "12") int tamano) {
        Map<Long, HistorialServicio.Resumen> res = historial.resumenes();
        List<Fila> l = consulta.buscarMios(SesionActual.get(), q).stream().map(e -> {
            Fila f = new Fila();
            f.setExpediente(e);
            HistorialServicio.Resumen r = res.get(e.getId());
            if (r != null) {
                f.setEventos(r.getEventos());
                f.setUltimoFecha(r.getFechaHora());
                f.setUltimoTitulo(r.getTitulo());
                f.setUltimoTipo(r.getTipo());
            }
            return f;
        }).sorted(Comparator.comparing(Fila::getUltimoFecha, Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing(x -> x.getExpediente().getCodigo())).collect(Collectors.toList());
        return Pagina.deLista(l, pagina, Math.min(tamano, 100));
    }
}
