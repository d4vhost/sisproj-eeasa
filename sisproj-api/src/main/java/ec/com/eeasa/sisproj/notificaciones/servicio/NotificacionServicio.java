package ec.com.eeasa.sisproj.notificaciones.servicio;

import ec.com.eeasa.sisproj.actividades.modelo.Actividad;
import ec.com.eeasa.sisproj.actividades.repositorio.ActividadRepositorio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.notificaciones.modelo.Notificacion;
import ec.com.eeasa.sisproj.notificaciones.modelo.Preferencia;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Avisos de cada cuenta (campana, página Notificaciones) y sus preferencias. */
@Service
@RequiredArgsConstructor
public class NotificacionServicio {

    public interface Repositorio extends JpaRepository<Notificacion, Long>, JpaSpecificationExecutor<Notificacion> {
        long countByUsuarioIdAndLeida(Long usuarioId, Boolean leida);

        @Modifying
        @Query("update Notificacion n set n.leida = :si where n.usuarioId = :u and n.leida = :no")
        int marcarTodas(@Param("u") Long usuarioId, @Param("si") Boolean si, @Param("no") Boolean no);
    }

    public interface Preferencias extends JpaRepository<Preferencia, Long> { }

    /** Avisos configurables (los obligatorios «hoy» y «venc» son reglas del administrador). */
    public static final List<String> AVISOS = Arrays.asList("rec", "hoy", "venc", "sis", "ext", "pend", "asig", "doc");
    private static final Map<String, Boolean> AVISOS_DEF = new LinkedHashMap<>();
    static {
        AVISOS_DEF.put("rec", true);
        AVISOS_DEF.put("hoy", true);
        AVISOS_DEF.put("venc", true);
        AVISOS_DEF.put("sis", false);
        AVISOS_DEF.put("ext", false);
        AVISOS_DEF.put("pend", true);
        AVISOS_DEF.put("asig", true);
        AVISOS_DEF.put("doc", false);
    }

    private final Repositorio repo;
    private final Preferencias preferencias;
    private final UsuarioRepositorio usuarios;
    private final ActividadRepositorio actividades;
    private final ExpedienteRepositorio expedientes;
    private final ApplicationEventPublisher eventos;

    /** Se publica al crear un aviso: AvisoPorCorreo lo envía por correo (tras confirmar la transacción) si la cuenta lo pidió. */
    @Data
    public static class Creada {
        private final Long id;
        private final Long usuarioId;
        private final String tipo;
        private final String titulo;
        private final String detalle;
        private final String refTipo;
        private final String refId;
    }

    @Data
    public static class Conteo {
        private long todas;
        private long noLeidas;
        private long sissol;
        private long externa;
    }

    @Data
    public static class PreferenciasDto {
        /** Correo institucional de la cuenta (solo lectura). */
        private String correo;
        /** Dirección del correo personal (se guarda en la cuenta). */
        private String direccionPersonal;
        private boolean correoInstitucional;
        private boolean correoPersonal;
        private List<Integer> diasRecordatorio = new ArrayList<>();
        private Map<String, Boolean> avisos = new LinkedHashMap<>();
    }

    @Transactional
    public Notificacion crear(Long usuarioId, String tipo, String titulo, String detalle, String refTipo, String refId) {
        Notificacion n = new Notificacion();
        n.setUsuarioId(usuarioId);
        n.setFechaHora(LocalDateTime.now());
        n.setTipo(tipo);
        n.setTitulo(titulo);
        n.setDetalle(detalle != null && detalle.length() > 1000 ? detalle.substring(0, 997) + "…" : detalle);
        n.setRefTipo(refTipo);
        n.setRefId(refId);
        n.setLeida(false);
        Notificacion r = repo.save(n);
        eventos.publishEvent(new Creada(r.getId(), usuarioId, tipo, titulo, r.getDetalle(), refTipo, refId));
        return r;
    }

    /** filtro: todas · noleidas · sis · ext */
    @Transactional(readOnly = true)
    public Pagina<Notificacion> listar(Long usuarioId, String filtro, int pagina, int tamano) {
        Specification<Notificacion> spec = (r, q, cb) -> {
            javax.persistence.criteria.Predicate p = cb.equal(r.get("usuarioId"), usuarioId);
            if ("noleidas".equals(filtro)) {
                p = cb.and(p, cb.equal(r.get("leida"), false));
            } else if ("sis".equals(filtro) || "ext".equals(filtro)) {
                p = cb.and(p, cb.equal(r.get("tipo"), filtro));
            }
            return p;
        };
        Pagina<Notificacion> r = Pagina.de(repo.findAll(spec, PageRequest.of(Math.max(0, pagina - 1), tamano, Sort.by(Sort.Direction.DESC, "fechaHora", "id"))), n -> n);
        referencias(r.getContenido());
        return r;
    }

    /** «Referencia»: el trámite, el documento externo o el expediente (de una actividad, su expediente y su tipo). */
    private void referencias(List<Notificacion> l) {
        Set<Long> ids = new HashSet<>();
        for (Notificacion n : l) {
            if ("act".equals(n.getRefTipo()) && n.getRefId() != null && n.getRefId().matches("\\d+")) {
                ids.add(Long.valueOf(n.getRefId()));
            }
        }
        Map<Long, Actividad> acts = ids.isEmpty() ? Collections.emptyMap()
                : actividades.findAllById(ids).stream().collect(Collectors.toMap(Actividad::getId, Function.identity()));
        Set<Long> exps = acts.values().stream().map(Actividad::getExpedienteId).collect(Collectors.toSet());
        Map<Long, String> codigos = exps.isEmpty() ? Collections.emptyMap()
                : expedientes.findAllById(exps).stream().collect(Collectors.toMap(Expediente::getId, Expediente::getCodigo));
        for (Notificacion n : l) {
            String t = n.getRefTipo() == null ? "" : n.getRefTipo();
            switch (t) {
                case "sis": ref(n, n.getRefId(), "Trámite sissol"); break;
                case "ext": ref(n, n.getRefId(), "Documento externo"); break;
                case "exp": ref(n, n.getRefId(), "Expediente"); break;
                case "doc": ref(n, n.getRefId(), "Documento"); break;
                case "sislist": ref(n, "Bandeja sissol", "Varios trámites"); break;
                case "corlist": ref(n, "Bandeja externa", "Varios documentos"); break;
                case "sys": ref(n, "Formularios", "Configuración"); break;
                case "act": {
                    Actividad a = n.getRefId() != null && n.getRefId().matches("\\d+") ? acts.get(Long.valueOf(n.getRefId())) : null;
                    if (a != null) {
                        ref(n, codigos.get(a.getExpedienteId()), a.getTipo());
                    }
                    break;
                }
                default: break;
            }
        }
    }

    private static void ref(Notificacion n, String texto, String sub) {
        if (!Textos.vacio(texto)) {
            n.setRefTexto(texto);
            n.setRefSub(sub);
        }
    }

    @Transactional(readOnly = true)
    public Conteo contar(Long usuarioId) {
        Conteo c = new Conteo();
        c.setNoLeidas(repo.countByUsuarioIdAndLeida(usuarioId, false));
        c.setTodas(repo.count((r, q, cb) -> cb.equal(r.get("usuarioId"), usuarioId)));
        c.setSissol(repo.count((r, q, cb) -> cb.and(cb.equal(r.get("usuarioId"), usuarioId), cb.equal(r.get("tipo"), "sis"))));
        c.setExterna(repo.count((r, q, cb) -> cb.and(cb.equal(r.get("usuarioId"), usuarioId), cb.equal(r.get("tipo"), "ext"))));
        return c;
    }

    @Transactional
    public void marcarLeida(Long usuarioId, Long id) {
        Notificacion n = repo.findById(id).filter(x -> x.getUsuarioId().equals(usuarioId))
                .orElseThrow(() -> NegocioException.noEncontrado("El aviso no existe"));
        n.setLeida(true);
    }

    @Transactional
    public int marcarTodas(Long usuarioId) {
        return repo.marcarTodas(usuarioId, true, false);
    }

    @Transactional(readOnly = true)
    public PreferenciasDto preferencias(Long usuarioId) {
        Preferencia p = preferencias.findById(usuarioId).orElse(null);
        PreferenciasDto d = new PreferenciasDto();
        usuarios.findById(usuarioId).ifPresent(u -> {
            d.setCorreo(u.getCorreo());
            d.setDireccionPersonal(u.getCorreoPersonal());
        });
        d.setCorreoInstitucional(p == null || Boolean.TRUE.equals(p.getCorreoInstitucional()));
        d.setCorreoPersonal(p != null && Boolean.TRUE.equals(p.getCorreoPersonal()));
        if (p != null && p.getDiasRecordatorio() != null) {
            for (String s : p.getDiasRecordatorio().split(",")) {
                if (!s.trim().isEmpty()) {
                    d.getDiasRecordatorio().add(Integer.valueOf(s.trim()));
                }
            }
        }
        for (Map.Entry<String, Boolean> e : AVISOS_DEF.entrySet()) {
            Boolean v = p == null ? null : p.getAvisos().get(e.getKey());
            d.getAvisos().put(e.getKey(), "hoy".equals(e.getKey()) || "venc".equals(e.getKey()) || (v == null ? e.getValue() : v));
        }
        return d;
    }

    @Transactional
    public PreferenciasDto guardarPreferencias(Long usuarioId, PreferenciasDto d) {
        if (!d.isCorreoInstitucional() && !d.isCorreoPersonal()) {
            throw NegocioException.invalido("Elija al menos un correo de destino");
        }
        String personal = Textos.vacio(d.getDireccionPersonal()) ? null : d.getDireccionPersonal().trim();
        if ((d.isCorreoPersonal() || personal != null) && !VistaCorreo.correoValido(personal)) {
            throw NegocioException.invalido("Escriba su correo personal para recibir ahí los avisos.");
        }
        Usuario u = usuarios.findById(usuarioId).orElseThrow(() -> NegocioException.noEncontrado("La cuenta no existe"));
        u.setCorreoPersonal(personal);
        Preferencia p = preferencias.findById(usuarioId).orElseGet(() -> {
            Preferencia n = new Preferencia();
            n.setUsuarioId(usuarioId);
            return n;
        });
        p.setCorreoInstitucional(d.isCorreoInstitucional());
        p.setCorreoPersonal(d.isCorreoPersonal());
        StringBuilder dias = new StringBuilder();
        new TreeSet<>(d.getDiasRecordatorio()).descendingSet().forEach(x -> dias.append(dias.length() == 0 ? "" : ",").append(x));
        p.setDiasRecordatorio(dias.length() == 0 ? null : dias.toString());
        for (String k : AVISOS_DEF.keySet()) {
            if (!"hoy".equals(k) && !"venc".equals(k) && d.getAvisos().containsKey(k)) {
                p.getAvisos().put(k, Boolean.TRUE.equals(d.getAvisos().get(k)));
            }
        }
        preferencias.save(p);
        return preferencias(usuarioId);
    }

    /** ¿Esta cuenta quiere el aviso por correo? */
    @Transactional(readOnly = true)
    public boolean quiereCorreo(Long usuarioId, String aviso) {
        return Boolean.TRUE.equals(preferencias(usuarioId).getAvisos().get(aviso));
    }
}
