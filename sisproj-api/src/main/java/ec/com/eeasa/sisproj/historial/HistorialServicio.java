package ec.com.eeasa.sisproj.historial;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Registra la trazabilidad de los expedientes (lo usan todos los módulos que cambian un expediente). */
@Service
@RequiredArgsConstructor
public class HistorialServicio {

    /** Categorías que cuentan como «actuación jurídica» (pestaña Actuaciones y plazos, y «Última actuación»). */
    public static final List<String> ACTUACIONES = java.util.Arrays.asList("act", "not", "res", "doc");

    public interface Repositorio extends JpaRepository<Historial, Long>, JpaSpecificationExecutor<Historial> {
        List<Historial> findByExpedienteIdOrderByFechaHoraAscIdAsc(Long expedienteId);

        /** [expedienteId, fechaHora, titulo] de las actuaciones, la más reciente primero. */
        @org.springframework.data.jpa.repository.Query("select h.expedienteId, h.fechaHora, h.titulo from Historial h where h.categoria in :cats order by h.fechaHora desc, h.id desc")
        List<Object[]> actuaciones(@org.springframework.data.repository.query.Param("cats") java.util.Collection<String> categorias);

        /** [expedienteId, número de eventos] */
        @org.springframework.data.jpa.repository.Query("select h.expedienteId, count(h) from Historial h group by h.expedienteId")
        List<Object[]> conteos();

        /** [expedienteId, fechaHora, titulo, tipo] del último evento de cada expediente. */
        @org.springframework.data.jpa.repository.Query("select h.expedienteId, h.fechaHora, h.titulo, h.tipo from Historial h where h.fechaHora = "
                + "(select max(x.fechaHora) from Historial x where x.expedienteId = h.expedienteId) order by h.id desc")
        List<Object[]> ultimos();
    }

    /** Último movimiento y número de eventos de un expediente (pantalla Historial y trazabilidad). */
    @lombok.Data
    public static class Resumen {
        private long eventos;
        private java.time.LocalDateTime fechaHora;
        private String titulo;
        private String tipo;
    }

    private final Repositorio repo;
    private final ObjectMapper json;

    /** Evento simple. */
    @Transactional
    public Historial registrar(Long expedienteId, String categoria, String tipo, String titulo, String descripcion, Long usuarioId) {
        return registrar(expedienteId, categoria, tipo, titulo, descripcion, usuarioId, null, null, "Registrado", null);
    }

    @Transactional
    public Historial registrar(Long expedienteId, String categoria, String tipo, String titulo, String descripcion, Long usuarioId,
                               String documento, String referencia, String estado, Map<String, ?> detalle) {
        Historial h = new Historial();
        h.setExpedienteId(expedienteId);
        h.setFechaHora(LocalDateTime.now());
        h.setCategoria(categoria);
        h.setTipo(corta(tipo, 120));
        h.setTitulo(corta(titulo, 300));
        h.setDescripcion(corta(descripcion, 2000));
        h.setUsuarioId(usuarioId);
        h.setDocumento(corta(documento, 260));
        h.setReferencia(corta(referencia, 80));
        h.setEstado(estado);
        if (detalle != null && !detalle.isEmpty()) {
            try {
                h.setDetalle(json.writeValueAsString(detalle));
            } catch (JsonProcessingException e) {
                throw new IllegalStateException(e);
            }
        }
        return repo.save(h);
    }

    /** Un evento del expediente (para cambiar el estado de una actuación). */
    @Transactional
    public Historial evento(Long expedienteId, Long id) {
        return repo.findById(id).filter(h -> expedienteId.equals(h.getExpedienteId()))
                .orElseThrow(() -> ec.com.eeasa.sisproj.comun.excepcion.NegocioException.noEncontrado("La actuación no pertenece a este expediente"));
    }

    @Transactional(readOnly = true)
    public List<Historial> deExpediente(Long expedienteId) {
        return repo.findByExpedienteIdOrderByFechaHoraAscIdAsc(expedienteId);
    }

    /** Última actuación de cada expediente: expedienteId → [fechaHora, titulo]. */
    @Transactional(readOnly = true)
    public java.util.Map<Long, Object[]> ultimasActuaciones() {
        java.util.Map<Long, Object[]> m = new java.util.HashMap<>();
        for (Object[] r : repo.actuaciones(ACTUACIONES)) {
            m.putIfAbsent((Long) r[0], new Object[]{r[1], r[2]});
        }
        return m;
    }

    @Transactional(readOnly = true)
    public java.util.Map<Long, Resumen> resumenes() {
        java.util.Map<Long, Resumen> m = new java.util.HashMap<>();
        for (Object[] r : repo.conteos()) {
            Resumen x = new Resumen();
            x.setEventos((Long) r[1]);
            m.put((Long) r[0], x);
        }
        java.util.Set<Long> vistos = new java.util.HashSet<>();
        for (Object[] r : repo.ultimos()) {
            Resumen x = m.get((Long) r[0]);
            if (x != null && vistos.add((Long) r[0])) {
                x.setFechaHora((java.time.LocalDateTime) r[1]);
                x.setTitulo((String) r[2]);
                x.setTipo((String) r[3]);
            }
        }
        return m;
    }

    private static String corta(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }
}
