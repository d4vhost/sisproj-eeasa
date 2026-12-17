package ec.com.eeasa.sisproj.sissol.servicio;

import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Descargas;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.modelo.*;
import ec.com.eeasa.sisproj.sissol.repositorio.DescartadoRepositorio;
import ec.com.eeasa.sisproj.sissol.repositorio.SissolRepositorio;
import ec.com.eeasa.sisproj.sissol.repositorio.VinculoRepositorio;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Bandeja sissol: lee los trámites de las vistas (solo lectura) y les suma su situación en el SISPROJ
 * (vinculado a un expediente, descartado o sin vincular). Cada persona ve los trámites en los que participa en sissol;
 * el Administrador ve todos.
 */
@Service
@RequiredArgsConstructor
public class SissolServicio {

    /** Los datos de sissol de una bandeja se reutilizan unos segundos (paginar u ordenar no vuelve a consultar sissol). */
    private static final long CACHE_MS = 20_000;

    private final SissolRepositorio sissol;
    private final VinculoRepositorio vinculos;
    private final DescartadoRepositorio descartados;
    private final ExpedienteRepositorio expedientes;
    private final UsuarioRepositorio usuarios;
    private final AuditoriaServicio auditoria;

    private final Map<String, Object[]> cache = new ConcurrentHashMap<>();

    @Data
    public static class Bandeja {
        private Pagina<TramiteFila> pagina;
        private Map<String, Long> conteos = new LinkedHashMap<>();
        private List<String> estados = new ArrayList<>();
        private String usuarioSissol;
        /** Pestaña con la que se respondió (cambia si se pidió ir a un trámite de otra pestaña). */
        private String filtro;
    }

    // ------------------------------------------------------------------ bandejas

    /**
     * @param filtro Todos · Sin vincular · Vinculado · No requiere seguimiento
     * @param orden  num · fecha · solicitante · estado · vinculacion
     * @param ir     emtrId que se quiere ver resaltado: se responde con su pestaña y su página (sin búsqueda ni filtro de estado)
     */
    @Transactional(readOnly = true)
    public Bandeja bandeja(UsuarioSesion u, String filtro, String q, String estado, String orden, int dir, int pagina, int tamano, Long ir) {
        List<TramiteFila> todos = filas(u);
        TramiteFila buscado = ir == null ? null : todos.stream().filter(x -> ir.equals(x.getEmtrId())).findFirst().orElse(null);
        if (buscado != null) {
            filtro = buscado.getVinculacion();
            q = null;
            estado = null;
        }
        final String f0 = filtro, q0 = q, e0 = estado;
        Bandeja b = new Bandeja();
        b.setUsuarioSissol(u.getUsuarioSissol());
        b.getConteos().put("Todos", (long) todos.size());
        for (String f : Arrays.asList(TramiteFila.SIN_VINCULAR, TramiteFila.VINCULADO, TramiteFila.DESCARTADO)) {
            b.getConteos().put(f, todos.stream().filter(x -> f.equals(x.getVinculacion())).count());
        }
        b.setEstados(todos.stream().map(TramiteFila::getEstadoTarea).filter(Objects::nonNull).distinct().sorted().collect(Collectors.toList()));
        b.setFiltro(Textos.vacio(f0) ? "Todos" : f0);
        String qn = norm(q0);
        List<TramiteFila> l = todos.stream()
                .filter(x -> Textos.vacio(f0) || "Todos".equals(f0) || f0.equals(x.getVinculacion()))
                .filter(x -> Textos.vacio(e0) || e0.equals(x.getEstadoTarea()))
                .filter(x -> qn.isEmpty() || norm(x.getNumeroTramite()).contains(qn))
                .collect(Collectors.toList());
        Comparator<TramiteFila> c;
        if ("solicitante".equals(orden)) {
            c = Comparator.comparing(x -> Textos.normalizar(x.getSolicitante()));
        } else if ("estado".equals(orden)) {
            c = Comparator.comparing(x -> String.valueOf(x.getEstadoTarea()));
        } else if ("vinculacion".equals(orden)) {
            c = Comparator.comparing(TramiteFila::getVinculacion);
        } else if ("num".equals(orden)) {
            c = Comparator.comparing((TramiteFila x) -> x.getAnio() == null ? 0 : x.getAnio()).thenComparing(x -> x.getNumero() == null ? 0 : x.getNumero());
        } else {
            c = Comparator.comparing(TramiteFila::getFechaIngreso, Comparator.nullsFirst(Comparator.naturalOrder()));
        }
        if (dir < 0) {
            c = c.reversed();
        }
        l.sort(c);
        if (buscado != null) {
            pagina = l.indexOf(buscado) / Math.max(1, tamano) + 1;
        }
        b.setPagina(Pagina.deLista(l, pagina, tamano));
        return b;
    }

    /** Buscador de la barra superior: número de trámite, Nº de oficio, asunto o solicitante (los más recientes primero). */
    @Transactional(readOnly = true)
    public List<TramiteFila> buscarTexto(UsuarioSesion u, String q, int max) {
        String t = Textos.normalizar(q);
        return filas(u).stream()
                .filter(x -> Textos.normalizar(String.join(" ", Arrays.asList(x.getNumeroTramite(), String.valueOf(x.getNumeroOficio()),
                        String.valueOf(x.getAsunto()), String.valueOf(x.getSolicitante())))).contains(t))
                .sorted(Comparator.comparing(TramiteFila::getFechaIngreso, Comparator.nullsFirst(Comparator.naturalOrder())).reversed())
                .limit(max).collect(Collectors.toList());
    }

    /** Todos los trámites que la persona puede ver (búsqueda avanzada). */
    @Transactional(readOnly = true)
    public List<TramiteFila> visibles(UsuarioSesion u) {
        return new ArrayList<>(filas(u));
    }

    /** «Vincular a un expediente existente»: trámites sin vincular cuyo Nº de trámite contiene lo escrito (el último primero). */
    @Transactional(readOnly = true)
    public List<TramiteFila> porVincular(UsuarioSesion u, String q) {
        String qn = norm(q);
        return filas(u).stream()
                .filter(x -> TramiteFila.SIN_VINCULAR.equals(x.getVinculacion()))
                .filter(x -> qn.isEmpty() || norm(x.getNumeroTramite()).contains(qn))
                .sorted(Comparator.comparing(TramiteFila::getFechaIngreso, Comparator.nullsFirst(Comparator.naturalOrder())).reversed())
                .collect(Collectors.toList());
    }

    /** Pendientes › «Trámites sissol por clasificar»: sin vincular y aún en trámite en sissol. */
    @Transactional(readOnly = true)
    public Pagina<TramiteFila> porClasificar(UsuarioSesion u, String q, int pagina, int tamano) {
        String qn = norm(q);
        List<TramiteFila> l = filas(u).stream()
                .filter(x -> TramiteFila.SIN_VINCULAR.equals(x.getVinculacion()) && "EN TRAMITE".equals(x.getEstadoCalculado()))
                .filter(x -> qn.isEmpty() || norm(x.getNumeroTramite()).contains(qn))
                .sorted(Comparator.comparing(TramiteFila::getFechaIngreso, Comparator.nullsFirst(Comparator.naturalOrder())).reversed())
                .collect(Collectors.toList());
        return Pagina.deLista(l, pagina, tamano);
    }

    /** Trámites sin vincular para «Vincular trámite» desde un expediente: primero los sugeridos para ese expediente. */
    @Transactional(readOnly = true)
    public List<TramiteFila> paraExpediente(UsuarioSesion u, String expediente) {
        return filas(u).stream().filter(x -> TramiteFila.SIN_VINCULAR.equals(x.getVinculacion()))
                .sorted(Comparator.comparing((TramiteFila x) -> expediente != null && expediente.equals(x.getSugerido()) ? 0 : 1)
                        .thenComparing(TramiteFila::getFechaIngreso, Comparator.nullsLast(Comparator.reverseOrder())))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public long contarPorClasificar(UsuarioSesion u) {
        return filas(u).stream().filter(x -> TramiteFila.SIN_VINCULAR.equals(x.getVinculacion()) && "EN TRAMITE".equals(x.getEstadoCalculado())).count();
    }

    /** Trámites › «Trámites sissol descartados»: el último descartado primero. */
    @Transactional(readOnly = true)
    public Pagina<TramiteFila> descartados(UsuarioSesion u, String q, int pagina, int tamano) {
        String qn = norm(q);
        List<TramiteFila> l = filas(u).stream()
                .filter(x -> TramiteFila.DESCARTADO.equals(x.getVinculacion()))
                .filter(x -> qn.isEmpty() || norm(x.getNumeroTramite()).contains(qn))
                .sorted(Comparator.comparing(TramiteFila::getFechaDescarte, Comparator.nullsFirst(Comparator.naturalOrder()))
                        .thenComparing(TramiteFila::getFechaIngreso, Comparator.nullsFirst(Comparator.naturalOrder())).reversed())
                .collect(Collectors.toList());
        return Pagina.deLista(l, pagina, tamano);
    }

    /**
     * Crear o vincular · búsqueda por número exacto (2026-18447 o 18447) dentro de lo que la persona puede ver.
     * Si lo escrito es parte de un número, devuelve los candidatos sin vincular que lo contienen.
     */
    @Transactional(readOnly = true)
    public List<TramiteFila> buscarPorNumero(UsuarioSesion u, String numero, boolean soloCandidatos) {
        String qn = norm(numero);
        if (qn.isEmpty()) {
            return Collections.emptyList();
        }
        List<TramiteFila> todos = filas(u);
        List<TramiteFila> exactos = todos.stream().filter(x -> norm(x.getNumeroTramite()).equals(qn) || String.valueOf(x.getNumero()).equals(qn))
                .collect(Collectors.toList());
        if (!exactos.isEmpty()) {
            return exactos;
        }
        return todos.stream().filter(x -> norm(x.getNumeroTramite()).contains(qn))
                .filter(x -> !soloCandidatos || TramiteFila.SIN_VINCULAR.equals(x.getVinculacion()))
                .sorted(Comparator.comparing(TramiteFila::getFechaIngreso, Comparator.nullsFirst(Comparator.naturalOrder())).reversed())
                .limit(30).collect(Collectors.toList());
    }

    // ------------------------------------------------------------------ ficha y documentos

    @Transactional(readOnly = true)
    public FichaTramite ficha(UsuarioSesion u, long emtrId) {
        TramiteSissol t = sissol.tramite(emtrId).orElseThrow(() -> NegocioException.noEncontrado("El trámite no existe en sissol"));
        exigirAcceso(u, emtrId);
        List<Long> id = Collections.singletonList(emtrId);
        List<TareaSissol> tareas = sissol.tareas(id);
        List<AsignacionSissol> asign = sissol.asignaciones(id);
        TramiteFila f = base(t, tareas, asign);
        situacion(Collections.singletonList(f));
        FichaTramite r = new FichaTramite();
        r.setTramite(f);
        r.setArchivadoSissol("S".equals(t.getArchivadoSissol()));
        r.setTareasNoRecibidas((int) tareas.stream().filter(k -> "N".equals(k.getRecibida())).count());
        r.setTareas(tareas);
        r.setAsignaciones(asign);
        List<DocumentoSissol> docs = new ArrayList<>(sissol.documentos(id));
        docs.sort(Comparator.comparing(DocumentoSissol::getFechaRegistro, Comparator.nullsLast(Comparator.reverseOrder())));
        r.setAdjuntos(docs);
        r.setSumillas(sissol.sumillas(emtrId));
        for (VinculoSissol v : vinculos.findByEmtrId(emtrId)) {
            expedientes.findById(v.getExpedienteId()).ifPresent(e -> {
                FichaTramite.Vinculo fv = new FichaTramite.Vinculo();
                fv.setExpediente(e.getCodigo());
                fv.setEstadoExpediente(e.getEstado());
                fv.setAsunto(e.getAsunto());
                fv.setRelacion(v.getRelacion());
                fv.setFecha(v.getFecha());
                r.getVinculos().add(fv);
            });
        }
        return r;
    }

    /** Envía el adjunto de sissol: valida que ETAD_ID sea del trámite y que la persona pueda ver el trámite; queda auditado. */
    @Transactional(readOnly = true)
    public void descargar(UsuarioSesion u, long emtrId, long etadId, HttpServletResponse res) throws IOException {
        exigirAcceso(u, emtrId);
        DocumentoSissol d = sissol.documento(emtrId, etadId).orElseThrow(() -> NegocioException.noEncontrado("El documento no pertenece a este trámite"));
        byte[] cab = sissol.cabecera(emtrId, etadId);
        if (cab == null) {
            throw NegocioException.noEncontrado("El documento no tiene contenido en sissol");
        }
        Descargas.cabeceras(res, Descargas.tipoPorContenido(cab, d.getNombre()), d.getNombre(), null);
        auditoria.registrar("Ver documento sissol", d.getNombre(), "Trámite " + emtrId + " · ETAD_ID " + etadId, "Exitoso");
        sissol.copiarContenido(emtrId, etadId, res.getOutputStream());
    }

    /** Admin: todo · el resto: si participa en sissol o si el trámite está vinculado a un expediente (visible para el área). */
    public void exigirAcceso(UsuarioSesion u, long emtrId) {
        if (u.esAdministrador() || vinculos.existsByEmtrId(emtrId) || sissol.participa(u.getUsuarioSissol(), emtrId)) {
            return;
        }
        auditoria.registrar("Acceso denegado", "Trámite " + emtrId, "Sin participación en sissol", "Denegado");
        throw NegocioException.prohibido("No participa en este trámite de sissol");
    }

    // ------------------------------------------------------------------ descartar / reactivar

    @Transactional
    public void descartar(UsuarioSesion u, List<Long> emtrIds, String motivo, String comentario) {
        if (Textos.vacio(motivo)) {
            throw NegocioException.invalido("Seleccione un motivo");
        }
        for (Long id : emtrIds) {
            TramiteSissol t = sissol.tramite(id).orElseThrow(() -> NegocioException.noEncontrado("El trámite no existe en sissol"));
            exigirAcceso(u, id);
            if (vinculos.existsByEmtrId(id)) {
                throw NegocioException.conflicto("El trámite " + t.getNumeroTramite() + " ya está vinculado a un expediente");
            }
            TramiteDescartado d = descartados.findById(id).orElseGet(TramiteDescartado::new);
            d.setEmtrId(id);
            d.setNumeroTramite(t.getNumeroTramite());
            d.setEstado("DESCARTADO");
            d.setMotivo(motivo.trim());
            d.setObservacion(Textos.recortar(comentario));
            d.setUsuarioId(u.getId());
            d.setFecha(LocalDateTime.now());
            descartados.save(d);
            auditoria.registrar("Descartar trámite", t.getNumeroTramite(), motivo, "Exitoso");
        }
    }

    @Transactional
    public TramiteFila reactivar(UsuarioSesion u, long emtrId) {
        TramiteSissol t = sissol.tramite(emtrId).orElseThrow(() -> NegocioException.noEncontrado("El trámite no existe en sissol"));
        exigirAcceso(u, emtrId);
        descartados.findById(emtrId).ifPresent(descartados::delete);
        auditoria.registrar("Reactivar trámite", t.getNumeroTramite(), "Vuelve a pendientes", "Exitoso");
        TramiteFila f = base(t, sissol.tareas(Collections.singletonList(emtrId)), sissol.asignaciones(Collections.singletonList(emtrId)));
        f.setVinculacion(TramiteFila.SIN_VINCULAR);
        return f;
    }

    /** Datos de sissol para otros módulos (vincular, crear expediente). */
    @Transactional(readOnly = true)
    public TramiteSissol tramite(UsuarioSesion u, long emtrId) {
        TramiteSissol t = sissol.tramite(emtrId).orElseThrow(() -> NegocioException.noEncontrado("El trámite no existe en sissol"));
        exigirAcceso(u, emtrId);
        return t;
    }

    @Transactional(readOnly = true)
    public List<TramiteFila> filasDe(Collection<Long> emtrIds) {
        if (emtrIds.isEmpty()) {
            return new ArrayList<>();
        }
        List<TramiteFila> l = construir(sissol.tramites(emtrIds));
        situacion(l);
        return l;
    }

    @Transactional(readOnly = true)
    public List<DocumentoSissol> documentosDe(Collection<Long> emtrIds) {
        return emtrIds.isEmpty() ? new ArrayList<>() : sissol.documentos(emtrIds);
    }

    public void olvidarCache() {
        cache.clear();
    }

    // ------------------------------------------------------------------ armado

    private List<TramiteFila> filas(UsuarioSesion u) {
        String clave = u.esAdministrador() ? "*" : String.valueOf(u.getUsuarioSissol());
        Object[] c = cache.get(clave);
        List<TramiteFila> base;
        if (c != null && System.currentTimeMillis() - (Long) c[0] < CACHE_MS) {
            @SuppressWarnings("unchecked") List<TramiteFila> l = (List<TramiteFila>) c[1];
            base = l;
        } else {
            if (!u.esAdministrador() && Textos.vacio(u.getUsuarioSissol())) {
                base = new ArrayList<>();
            } else {
                base = construir(sissol.tramitesDe(u.esAdministrador() ? null : u.getUsuarioSissol()));
            }
            cache.put(clave, new Object[]{System.currentTimeMillis(), base});
        }
        List<TramiteFila> copia = base.stream().map(TramiteFila::copia).collect(Collectors.toList());
        situacion(copia);
        return copia;
    }

    private List<TramiteFila> construir(List<TramiteSissol> tramites) {
        List<Long> ids = tramites.stream().map(TramiteSissol::getEmtrId).collect(Collectors.toList());
        Map<Long, List<TareaSissol>> tareas = sissol.tareas(ids).stream().collect(Collectors.groupingBy(TareaSissol::getEmtrId));
        Map<Long, List<AsignacionSissol>> asign = sissol.asignaciones(ids).stream().collect(Collectors.groupingBy(AsignacionSissol::getEmtrId));
        List<TramiteFila> r = new ArrayList<>();
        for (TramiteSissol t : tramites) {
            r.add(base(t, tareas.getOrDefault(t.getEmtrId(), Collections.<TareaSissol>emptyList()),
                    asign.getOrDefault(t.getEmtrId(), Collections.<AsignacionSissol>emptyList())));
        }
        return r;
    }

    /** Ficha corta: la tarea vigente es la última pendiente (si no hay, la última) y «anterior / actual» sale de sus asignaciones. */
    private TramiteFila base(TramiteSissol t, List<TareaSissol> tareas, List<AsignacionSissol> asign) {
        TramiteFila f = new TramiteFila();
        f.setEmtrId(t.getEmtrId());
        f.setNumeroTramite(t.getNumeroTramite());
        f.setAnio(t.getAnio());
        f.setNumero(t.getNumero());
        f.setNumeroOficio(t.getNumeroOficio());
        f.setFechaIngreso(t.getFechaIngreso());
        f.setSolicitante(t.getSolicitante());
        f.setTipoSolicitante(t.getTipoSolicitante());
        f.setTipoEntrada(t.getTipoEntrada());
        f.setAgencia(t.getAgenciaNombre());
        f.setAsunto(t.getAsunto());
        f.setObservacion(t.getObservacion());
        f.setProcesoSissol(t.getProcesoSissol());
        f.setTipoDocumento(t.getTipoDocumento());
        f.setEstadoCalculado(t.getEstadoCalculado());
        f.setNumAdjuntos(tareas.stream().mapToInt(k -> k.getNumAdjuntos() == null ? 0 : k.getNumAdjuntos()).sum());
        TareaSissol vig = null;
        for (TareaSissol k : tareas) {
            if ("S".equals(k.getPendiente())) {
                vig = k;
            }
        }
        if (vig == null && !tareas.isEmpty()) {
            vig = tareas.get(tareas.size() - 1);
        }
        if (vig != null) {
            final Long etmt = vig.getEtmtId();
            List<AsignacionSissol> a = asign.stream().filter(x -> etmt.equals(x.getEtmtId())).collect(Collectors.toList());
            AsignacionSissol ult = a.isEmpty() ? null : a.get(a.size() - 1);
            String prev = a.size() > 1 ? a.get(a.size() - 2).getAsignadoUsuario() : vig.getRemitenteUsuario();
            String act = vig.getResponsableUsuario() != null ? vig.getResponsableUsuario() : vig.getDestinatarioUsuario();
            f.setTareaVigente(vig.getEtmtId());
            f.setEstadoTarea(vig.getEstadoTarea());
            f.setAnteriorActual(prev != null && act != null && !prev.equals(act) ? prev + " / " + act : act != null ? act : prev);
            f.setFechaAsignacion(ult != null ? ult.getFechaRegistro() : vig.getFechaEnvio());
            f.setFechaRecepcion(vig.getFechaRecepcion());
        }
        return f;
    }

    /** Suma lo propio del SISPROJ: vínculos, descartes y el posible expediente relacionado (por número de causa u oficio). */
    private void situacion(List<TramiteFila> filas) {
        if (filas.isEmpty()) {
            return;
        }
        Set<Long> ids = filas.stream().map(TramiteFila::getEmtrId).collect(Collectors.toSet());
        Map<Long, List<VinculoSissol>> vin = vinculos.findAll().stream().filter(v -> ids.contains(v.getEmtrId()))
                .collect(Collectors.groupingBy(VinculoSissol::getEmtrId));
        Map<Long, TramiteDescartado> desc = descartados.findAll().stream().filter(d -> ids.contains(d.getEmtrId())).collect(Collectors.toMap(TramiteDescartado::getEmtrId, Function.identity()));
        Set<Long> expIds = vin.values().stream().flatMap(List::stream).map(VinculoSissol::getExpedienteId).collect(Collectors.toSet());
        Map<Long, String> codigos = new HashMap<>();
        if (!expIds.isEmpty()) {
            for (Object[] r : expedientes.codigos(expIds)) {
                codigos.put((Long) r[0], (String) r[1]);
            }
        }
        Map<Long, String> nombres = new HashMap<>();
        List<Object[]> conCausa = null;
        for (TramiteFila f : filas) {
            List<VinculoSissol> v = vin.get(f.getEmtrId());
            TramiteDescartado d = desc.get(f.getEmtrId());
            if (v != null && !v.isEmpty()) {
                f.setVinculacion(TramiteFila.VINCULADO);
                v.forEach(x -> f.getExpedientes().add(codigos.get(x.getExpedienteId())));
            } else if (d != null) {
                f.setVinculacion(TramiteFila.DESCARTADO);
                f.setMotivo(d.getMotivo());
                f.setComentario(d.getObservacion());
                f.setFechaDescarte(d.getFecha());
                if (d.getUsuarioId() != null) {
                    f.setDescartadoPor(nombres.computeIfAbsent(d.getUsuarioId(), k -> usuarios.findById(k).map(Usuario::getCorto).orElse(null)));
                }
            } else {
                f.setVinculacion(TramiteFila.SIN_VINCULAR);
                if (conCausa == null) {
                    conCausa = expedientes.referencias();
                }
                sugerir(f, conCausa);
            }
        }
    }

    /** @param refs filas [código, nº de causa, nº de oficio, estado] de los expedientes */
    private static void sugerir(TramiteFila f, List<Object[]> refs) {
        String texto = norm(String.join(" ", Arrays.asList(String.valueOf(f.getAsunto()), String.valueOf(f.getObservacion()), String.valueOf(f.getNumeroOficio()))));
        for (Object[] e : refs) {
            String causa = norm((String) e[1]);
            if (causa.length() >= 6 && texto.contains(causa)) {
                f.setSugerido((String) e[0]);
                f.setSugeridoPorque("Coincide el número de causa " + e[1] + (Expediente.ARCHIVADO.equals(e[3]) ? " (expediente archivado)" : ""));
                return;
            }
            String ofi = norm((String) e[2]);
            if (ofi.length() >= 6 && ofi.equals(norm(f.getNumeroOficio()))) {
                f.setSugerido((String) e[0]);
                f.setSugeridoPorque("Mismo número de oficio " + e[2]);
                return;
            }
        }
    }

    static String norm(String s) {
        return s == null ? "" : s.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
    }
}
