package ec.com.eeasa.sisproj.reportes;

import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.ListaItem;
import ec.com.eeasa.sisproj.catalogo.repositorio.ListaRepositorio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.reportes.modelo.ReporteEnvio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Reportes › «Programar envío»: a quién (solo correos de la lista «Encargados que reciben reportes»), en qué formato, cada cuánto y a
 * qué hora. Aquí se guarda y se calcula el primer envío; el correo lo manda la tarea programada de avisos.
 */
@Service
@RequiredArgsConstructor
public class ReporteEnvioServicio {

    public static final String LISTA = "dest_reportes";
    private static final List<String> FORMATOS = Arrays.asList("xlsx", "pdf", "csv");
    private static final List<String> FRECUENCIAS = Arrays.asList("Semanal", "Mensual", "Trimestral");

    private final ReporteEnvio.Repositorio repo;
    private final ListaRepositorio listas;
    private final AuditoriaServicio auditoria;

    @Data
    public static class EnvioDto {
        private boolean programado;
        private List<String> destinatarios = new ArrayList<>();
        private String formato = "pdf";
        private String frecuencia = "Mensual";
        private String hora = "08:00";
        private String proceso;
        private LocalDate proximoEnvio;
    }

    @Transactional(readOnly = true)
    public EnvioDto leer(UsuarioSesion u) {
        return repo.findById(u.getId()).map(ReporteEnvioServicio::dto).orElseGet(EnvioDto::new);
    }

    @Transactional
    public EnvioDto programar(UsuarioSesion u, EnvioDto d) {
        Set<String> validos = listas.findById(LISTA).map(l -> l.getItems().stream().filter(i -> !Boolean.FALSE.equals(i.getActivo()))
                .map(ListaItem::getExtra).filter(x -> !Textos.vacio(x)).map(x -> x.trim().toLowerCase()).collect(Collectors.toSet()))
                .orElse(Collections.emptySet());
        List<String> dest = d.getDestinatarios() == null ? Collections.emptyList()
                : d.getDestinatarios().stream().filter(Objects::nonNull).map(x -> x.trim().toLowerCase()).distinct().collect(Collectors.toList());
        if (dest.isEmpty()) {
            throw NegocioException.invalido("Marque al menos un destinatario.");
        }
        if (!validos.containsAll(dest)) {
            throw NegocioException.invalido("Los destinatarios deben ser de la lista «Encargados que reciben reportes».");
        }
        if (!FORMATOS.contains(d.getFormato())) {
            throw NegocioException.invalido("Formato no permitido: use xlsx, pdf o csv.");
        }
        if (!FRECUENCIAS.contains(d.getFrecuencia())) {
            throw NegocioException.invalido("Frecuencia no permitida.");
        }
        String hora = d.getHora() == null ? "" : d.getHora().trim();
        if (!hora.matches("([01]\\d|2[0-3]):[0-5]\\d")) {
            throw NegocioException.invalido("Escriba la hora de envío (hh:mm).");
        }
        ReporteEnvio e = repo.findById(u.getId()).orElseGet(ReporteEnvio::new);
        e.setUsuarioId(u.getId());
        e.setDestinatarios(String.join(",", dest));
        e.setFormato(d.getFormato());
        e.setFrecuencia(d.getFrecuencia());
        e.setHora(hora);
        e.setProcesoId(Textos.vacio(d.getProceso()) ? null : d.getProceso());
        e.setProximoEnvio(primerEnvio(d.getFrecuencia(), LocalDate.now()));
        e.setFechaRegistro(LocalDateTime.now());
        repo.save(e);
        auditoria.registrar("Programar envío de reporte", "Reporte jurídico", dest.size() + " destinatarios · " + e.getFrecuencia().toLowerCase()
                + " · " + e.getFormato() + " · primer envío " + e.getProximoEnvio() + " " + hora, "Exitoso");
        return dto(e);
    }

    @Transactional
    public void cancelar(UsuarioSesion u) {
        if (repo.existsById(u.getId())) {
            repo.deleteById(u.getId());
            auditoria.registrar("Cancelar envío de reporte", "Reporte jurídico", "Envío programado cancelado", "Exitoso");
        }
    }

    /** Semanal: el próximo lunes; mensual: el día 1 del mes siguiente; trimestral: el día 1 del próximo trimestre. */
    public static LocalDate primerEnvio(String frecuencia, LocalDate hoy) {
        if ("Semanal".equals(frecuencia)) {
            return hoy.with(TemporalAdjusters.next(DayOfWeek.MONDAY));
        }
        int meses = "Trimestral".equals(frecuencia) ? 3 - ((hoy.getMonthValue() - 1) % 3) : 1;
        return hoy.plusMonths(meses).withDayOfMonth(1);
    }

    private static EnvioDto dto(ReporteEnvio e) {
        EnvioDto d = new EnvioDto();
        d.setProgramado(true);
        d.setDestinatarios(new ArrayList<>(Arrays.asList(e.getDestinatarios().split(","))));
        d.setFormato(e.getFormato());
        d.setFrecuencia(e.getFrecuencia());
        d.setHora(e.getHora());
        d.setProceso(e.getProcesoId());
        d.setProximoEnvio(e.getProximoEnvio());
        return d;
    }
}
