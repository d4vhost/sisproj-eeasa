package ec.com.eeasa.sisproj.reportes.web;

import ec.com.eeasa.sisproj.reportes.Exportador;
import ec.com.eeasa.sisproj.reportes.ReporteServicio;
import ec.com.eeasa.sisproj.reportes.ReporteEnvioServicio;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalDate;
import java.time.YearMonth;

/** Consultas › Reportes jurídicos. */
@RestController
@RequestMapping("/api/reportes")
@RequiredArgsConstructor
public class ReporteController {

    private final ReporteServicio reportes;
    private final ReporteEnvioServicio envios;
    private final Exportador exportador;

    /** Indicadores de los expedientes abiertos en el período (y del proceso, si se elige). */
    @GetMapping("/resumen")
    public ReporteServicio.Resumen resumen(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
                                           @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
                                           @RequestParam(required = false) String proceso) {
        return reportes.resumen(SesionActual.get(), desde, hasta, proceso);
    }

    /** Procesos pagados entre fechas: pagos de reparación integral, el más reciente primero. */
    @GetMapping("/pagos")
    public ReporteServicio.Pagos pagos(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
                                       @RequestParam(defaultValue = "1") int pagina, @RequestParam(defaultValue = "10") int tamano) {
        return reportes.pagos(SesionActual.get(), desde, hasta, pagina, tamano);
    }

    /** Detalle de expedientes (del proceso elegido) y trámites sissol sin vincular. */
    @GetMapping("/detalle")
    public ReporteServicio.Detalle detalle(@RequestParam(required = false) String proceso, @RequestParam(defaultValue = "1") int pagina,
                                           @RequestParam(defaultValue = "10") int tamano) {
        return reportes.detalle(SesionActual.get(), proceso, pagina, tamano);
    }

    /** El reporte completo en Excel (hojas «Reporte» y «Reparación integral») o CSV (una fila por registro). */
    @GetMapping("/exportar")
    public void exportar(@RequestParam(defaultValue = "xlsx") String formato, @RequestParam(required = false) String proceso,
                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
                         HttpServletResponse res) throws IOException {
        if ("pdf".equalsIgnoreCase(formato)) {
            throw ec.com.eeasa.sisproj.comun.excepcion.NegocioException.invalido("El PDF es el reporte mensual: use /api/reportes/mensual.");
        }
        LocalDate h = hasta != null ? hasta : LocalDate.now();
        LocalDate d = desde != null ? desde : h.withDayOfYear(1);
        exportador.enviar(res, reportes.tablas(SesionActual.get(), proceso, d, h), formato, "reporte_juridico");
    }

    /** Datos del reporte mensual («2026-11»); el navegador lo arma con el formato de la EEASA para imprimir o guardar como PDF. */
    @GetMapping("/mensual")
    public ReporteServicio.Mensual mensual(@RequestParam String mes, @RequestParam(required = false) String proceso) {
        YearMonth m;
        try {
            m = YearMonth.parse(mes);
        } catch (java.time.format.DateTimeParseException e) {
            throw ec.com.eeasa.sisproj.comun.excepcion.NegocioException.invalido("Mes no válido: use el formato 2026-11.");
        }
        if (m.isAfter(YearMonth.now()) || m.isBefore(YearMonth.now().minusMonths(11))) {
            throw ec.com.eeasa.sisproj.comun.excepcion.NegocioException.invalido("El reporte mensual se genera para los últimos doce meses.");
        }
        return reportes.mensual(SesionActual.get(), m, proceso);
    }

    @GetMapping("/envio")
    public ReporteEnvioServicio.EnvioDto envio() {
        return envios.leer(SesionActual.get());
    }

    @PutMapping("/envio")
    public ReporteEnvioServicio.EnvioDto programar(@RequestBody ReporteEnvioServicio.EnvioDto d) {
        return envios.programar(SesionActual.get(), d);
    }

    @DeleteMapping("/envio")
    public void cancelar() {
        envios.cancelar(SesionActual.get());
    }
}
