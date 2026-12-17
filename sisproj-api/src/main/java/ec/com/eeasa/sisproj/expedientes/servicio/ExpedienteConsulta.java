package ec.com.eeasa.sisproj.expedientes.servicio;

import ec.com.eeasa.sisproj.actividades.modelo.Actividad;
import ec.com.eeasa.sisproj.actividades.repositorio.ActividadRepositorio;
import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.*;
import ec.com.eeasa.sisproj.catalogo.repositorio.*;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.documentos.modelo.Documento;
import ec.com.eeasa.sisproj.documentos.repositorio.DocumentoRepositorio;
import ec.com.eeasa.sisproj.documentos.servicio.ArchivoServicio;
import ec.com.eeasa.sisproj.documentos.servicio.DocumentoDto;
import ec.com.eeasa.sisproj.expedientes.modelo.*;
import ec.com.eeasa.sisproj.expedientes.repositorio.*;
import ec.com.eeasa.sisproj.externos.modelo.DocumentoExterno;
import ec.com.eeasa.sisproj.externos.repositorio.ExternoRepositorio;
import ec.com.eeasa.sisproj.externos.servicio.ExternoServicio;
import ec.com.eeasa.sisproj.historial.Historial;
import ec.com.eeasa.sisproj.historial.HistorialServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.modelo.VinculoSissol;
import ec.com.eeasa.sisproj.sissol.repositorio.VinculoRepositorio;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import ec.com.eeasa.sisproj.sissol.servicio.TramiteFila;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Listado (con búsqueda global) y detalle de los expedientes. */
@Service
@RequiredArgsConstructor
public class ExpedienteConsulta {

    private final ExpedienteRepositorio expedientes;
    private final ExpedienteAcceso acceso;
    private final VinculoRepositorio vinculos;
    private final ExternoRepositorio externos;
    private final ExternoServicio externoServicio;
    private final ActividadRepositorio actividades;
    private final ActividadServicio actividadServicio;
    private final HistorialServicio historial;
    private final SissolServicio sissol;
    private final DocumentoRepositorio documentos;
    private final ArchivoServicio archivos;
    private final RelacionRepositorio relaciones;
    private final PagoRepositorio pagos;
    private final UsuarioRepositorio usuarios;
    private final ProcesoRepositorio procesos;
    private final GrupoRepositorio grupos;
    private final SubprocesoRepositorio subprocesos;
    private final CategoriaRepositorio categorias;
    private final CatalogoServicio catalogo;

    @Data
    public static class Filtro {
        private String q;
        private String proceso;
        private Long grupo;
        private Long subproceso;
        private String estado;
        private Long responsable;
        private String prioridad;
        @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
        private LocalDate desde;
        @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
        private LocalDate hasta;
        /** sis · ext · vacío = todos */
        private String origen;
        private boolean archivados;
        private String orden = "ult";
        private int dir = -1;
        private int pagina = 1;
        private int tamano = 10;
    }

    @Data
    public static class Listado {
        private Pagina<ExpedienteFila> pagina;
        private Map<String, Long> conteos = new LinkedHashMap<>();
        /** Con proceso y grupo: expedientes de cada subproceso del grupo (los chips «Subprocesos»). */
        private Map<Long, Long> subprocesos = new LinkedHashMap<>();
        /** ¿Hay expedientes de otras personas? (si no, la columna Responsable sobra). */
        private boolean variosResponsables;
    }

    @Transactional(readOnly = true)
    public Listado listar(UsuarioSesion u, Filtro f) {
        List<ExpedienteFila> filas = mios(u, f.isArchivados());
        List<ExpedienteFila> base = filtrar(filas, f);
        Listado r = new Listado();
        r.getConteos().put("", (long) base.size());
        r.getConteos().put("sis", base.stream().filter(e -> "SIS".equals(e.getOrigen())).count());
        r.getConteos().put("ext", base.stream().filter(e -> !"SIS".equals(e.getOrigen())).count());
        if (!Textos.vacio(f.getProceso()) && f.getGrupo() != null) {
            filas.stream().filter(e -> f.getProceso().equals(e.getProcesoId()) && f.getGrupo().equals(e.getGrupoId()))
                    .forEach(e -> r.getSubprocesos().merge(e.getSubprocesoId(), 1L, Long::sum));
        }
        List<ExpedienteFila> l = porOrigen(base, f);
        r.setVariosResponsables(l.stream().anyMatch(e -> !e.getResponsableId().equals(u.getId())));
        r.setPagina(Pagina.deLista(l, f.getPagina(), f.getTamano()));
        return r;
    }

    /** El listado completo (sin paginar) como tabla para exportar. */
    @Transactional(readOnly = true)
    public ec.com.eeasa.sisproj.reportes.Tabla tabla(UsuarioSesion u, Filtro f) {
        List<ExpedienteFila> l = porOrigen(filtrar(mios(u, f.isArchivados()), f), f);
        ec.com.eeasa.sisproj.reportes.Tabla t = new ec.com.eeasa.sisproj.reportes.Tabla(f.isArchivados() ? "Expedientes archivados" : "Expedientes jurídicos");
        java.time.format.DateTimeFormatter fd = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy");
        java.util.function.Function<LocalDate, String> fecha = d -> d == null ? "" : d.format(fd);
        if (f.isArchivados()) {
            t.columnas("Código", "Tipo de proceso", "Grupo", "Asunto", "Responsable", "Fecha de archivo", "Ubicación física", "Resultado");
            for (ExpedienteFila e : l) {
                t.fila(e.getCodigo(), nombreProceso(e.getProcesoId()), nombreGrupo(e.getGrupoId()), e.getAsunto(), nombreUsuario(e.getResponsableId()),
                        fecha.apply(e.getFechaCierre()), n(e.getUbicacion()), n(e.getResultado()));
            }
        } else {
            t.columnas("Nº trámite sissol", "Nº de oficio", "Código", "Tipo de proceso", "Grupo", "Asunto", "Nº de causa", "Responsable", "Apertura",
                    "Estado", "Prioridad", "Próximo vencimiento", "Próxima actividad");
            for (ExpedienteFila e : l) {
                t.fila(String.join("\n", e.getTramites()), String.join("\n", e.getOficios()), e.getCodigo(), nombreProceso(e.getProcesoId()), nombreGrupo(e.getGrupoId()),
                        e.getAsunto(), n(e.getNumCausa()), nombreUsuario(e.getResponsableId()), fecha.apply(e.getFechaApertura()), e.getEstado(),
                        n(e.getPrioridad()), fecha.apply(e.getProximaFecha()), n(e.getProximaActividad()));
            }
        }
        return t;
    }

    /**
     * Listados (Expedientes jurídicos, procesos, Archivados): cada persona ve solo sus expedientes, a cargo o como colaboradora,
     * aunque coordine; el administrador ve todos. (La coordinadora llega a los demás por la búsqueda, la agenda o un enlace.)
     */
    private List<ExpedienteFila> mios(UsuarioSesion u, boolean archivados) {
        boolean todo = u.esAdministrador();
        return filasDe(expedientes.findAll().stream()
                .filter(e -> archivados == Expediente.ARCHIVADO.equals(e.getEstado()))
                .filter(e -> todo || u.getId().equals(e.getResponsableId()) || e.getColaboradores().contains(u.getId()))
                .collect(Collectors.toList()));
    }

    private List<ExpedienteFila> filtrar(List<ExpedienteFila> filas, Filtro f) {
        String q = Textos.normalizar(f.getQ());
        Map<Long, String> textos = q.isEmpty() ? Collections.<Long, String>emptyMap() : textos(filas);
        return filas.stream().filter(e ->
                (Textos.vacio(f.getProceso()) || f.getProceso().equals(e.getProcesoId()))
                        && (f.getGrupo() == null || f.getGrupo().equals(e.getGrupoId()))
                        && (f.getSubproceso() == null || f.getSubproceso().equals(e.getSubprocesoId()))
                        && (Textos.vacio(f.getEstado()) || f.getEstado().equals(e.getEstado()))
                        && (f.getResponsable() == null || f.getResponsable().equals(e.getResponsableId()))
                        && (Textos.vacio(f.getPrioridad()) || f.getPrioridad().equals(e.getPrioridad()))
                        && (f.getDesde() == null || !e.getFechaApertura().isBefore(f.getDesde()))
                        && (f.getHasta() == null || !e.getFechaApertura().isAfter(f.getHasta()))
                        && (q.isEmpty() || textos.getOrDefault(e.getId(), "").contains(q)))
                .collect(Collectors.toList());
    }

    private List<ExpedienteFila> porOrigen(List<ExpedienteFila> base, Filtro f) {
        List<ExpedienteFila> l = base.stream().filter(e -> Textos.vacio(f.getOrigen()) || ("sis".equals(f.getOrigen()) == "SIS".equals(e.getOrigen())))
                .collect(Collectors.toList());
        l.sort(orden(f.getOrden(), f.getDir()));
        return l;
    }

    private String nombreProceso(String id) {
        return procesos.findById(id).map(p -> p.getNombre()).orElse(n(id));
    }

    /** Historial completo del expediente para exportar (Nº, fecha y hora, tipo, evento, detalle, registrado por y estado). */
    @Transactional(readOnly = true)
    public ec.com.eeasa.sisproj.reportes.Tabla tablaHistorial(UsuarioSesion u, String codigo) {
        Expediente e = acceso.paraVer(u, codigo);
        ec.com.eeasa.sisproj.reportes.Tabla t = new ec.com.eeasa.sisproj.reportes.Tabla("Historial y trazabilidad · " + e.getCodigo()).subtitulo(e.getAsunto())
                .columnas("Nº", "Fecha y hora", "Tipo", "Evento", "Detalle", "Registrado por", "Estado");
        java.time.format.DateTimeFormatter f = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
        int n = 0;
        for (ec.com.eeasa.sisproj.historial.Historial h : historial.deExpediente(e.getId())) {
            t.fila(String.format("%04d", ++n), h.getFechaHora() == null ? "" : h.getFechaHora().format(f), h.getTipo(), h.getTitulo(),
                    h.getDescripcion(), h.getUsuarioId() == null ? "sissol (automático)" : nombreUsuario(h.getUsuarioId()), h.getEstado());
        }
        return t;
    }

    private String nombreUsuario(Long id) {
        return id == null ? "" : usuarios.findById(id).map(x -> x.getCorto()).orElse("");
    }

    private String nombreGrupo(Long id) {
        return id == null ? "" : grupos.findById(id).map(g -> g.getCodigo() + ". " + g.getNombre()).orElse("");
    }

    /** Activos y archivados que coinciden con el texto, con la regla de abrir expedientes (búsqueda global de la barra). */
    @Transactional(readOnly = true)
    public List<ExpedienteFila> buscar(UsuarioSesion u, String texto) {
        List<ExpedienteFila> l = new ArrayList<>(filas(u, false));
        l.addAll(filas(u, true));
        return porTexto(l, texto);
    }

    /** Como los listados: el administrador ve todos; los demás, los suyos o donde colaboran (activos y archivados). */
    @Transactional(readOnly = true)
    public List<ExpedienteFila> buscarMios(UsuarioSesion u, String texto) {
        List<ExpedienteFila> l = new ArrayList<>(mios(u, false));
        l.addAll(mios(u, true));
        return porTexto(l, texto);
    }

    private List<ExpedienteFila> porTexto(List<ExpedienteFila> l, String texto) {
        String q = Textos.normalizar(texto);
        if (q.isEmpty()) {
            return l;
        }
        Map<Long, String> t = textos(l);
        return l.stream().filter(e -> t.getOrDefault(e.getId(), "").contains(q)).collect(Collectors.toList());
    }

    /** Filas de los expedientes que la persona puede ver (activos o archivados) con sus números vinculados, última actuación y próximo plazo. */
    @Transactional(readOnly = true)
    public List<ExpedienteFila> filas(UsuarioSesion u, boolean archivados) {
        boolean todo = acceso.veTodo(u);
        List<Expediente> l = expedientes.findAll().stream()
                .filter(e -> archivados == Expediente.ARCHIVADO.equals(e.getEstado()))
                .filter(e -> todo || acceso.puedeVer(u, e)).collect(Collectors.toList());
        return filasDe(l);
    }

    @Transactional(readOnly = true)
    public List<ExpedienteFila> filasDe(List<Expediente> l) {
        Set<Long> ids = l.stream().map(Expediente::getId).collect(Collectors.toSet());
        Map<Long, List<VinculoSissol>> vin = vinculos.findAll().stream().filter(v -> ids.contains(v.getExpedienteId()))
                .collect(Collectors.groupingBy(VinculoSissol::getExpedienteId));
        Map<Long, TramiteFila> tram = sissol.filasDe(vin.values().stream().flatMap(List::stream).map(VinculoSissol::getEmtrId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(TramiteFila::getEmtrId, Function.identity(), (a, b) -> a));
        Map<Long, List<DocumentoExterno>> ext = externos.findAll().stream().filter(x -> x.getExpedienteId() != null && ids.contains(x.getExpedienteId()))
                .collect(Collectors.groupingBy(DocumentoExterno::getExpedienteId));
        Map<Long, Object[]> ult = historial.ultimasActuaciones();
        Map<Long, Actividad> prox = new HashMap<>();
        for (Actividad a : actividades.findByExpedienteIdIn(ids)) {
            if (a.estaCumplida()) {
                continue;
            }
            Actividad p = prox.get(a.getExpedienteId());
            if (p == null || a.getFechaLimite().isBefore(p.getFechaLimite())
                    || (a.getFechaLimite().equals(p.getFechaLimite()) && String.valueOf(a.getHora()).compareTo(String.valueOf(p.getHora())) < 0)) {
                prox.put(a.getExpedienteId(), a);
            }
        }
        List<ExpedienteFila> r = new ArrayList<>();
        for (Expediente e : l) {
            ExpedienteFila f = fila(e);
            for (VinculoSissol v : vin.getOrDefault(e.getId(), Collections.<VinculoSissol>emptyList())) {
                f.getTramites().add(v.getNumeroTramite());
                TramiteFila t = tram.get(v.getEmtrId());
                if (t != null && !Textos.vacio(t.getNumeroOficio())) {
                    f.getOficios().add(t.getNumeroOficio());
                }
            }
            for (DocumentoExterno x : ext.getOrDefault(e.getId(), Collections.<DocumentoExterno>emptyList())) {
                f.getOficios().add(0, x.getNumOficio());
            }
            f.setNumExternos(ext.getOrDefault(e.getId(), Collections.<DocumentoExterno>emptyList()).size());
            if (!Textos.vacio(e.getNumOficio()) && !f.getOficios().contains(e.getNumOficio())) {
                f.getOficios().add(e.getNumOficio());
            }
            Object[] ua = ult.get(e.getId());
            if (ua != null) {
                f.setUltimaFecha(((LocalDateTime) ua[0]).toLocalDate());
                f.setUltimaActuacion((String) ua[1]);
            } else {
                f.setUltimaFecha(e.getFechaApertura());
                f.setUltimaActuacion("Expediente creado");
            }
            Actividad p = prox.get(e.getId());
            if (p != null && !e.estaCerrado()) {
                f.setProximaFecha(p.getFechaLimite());
                f.setProximaHora(p.getHora());
                f.setProximaActividad(p.getDescripcion());
                f.setProximaTipo(p.getTipo());
            }
            r.add(f);
        }
        return r;
    }

    public static ExpedienteFila fila(Expediente e) {
        ExpedienteFila f = new ExpedienteFila();
        f.setId(e.getId());
        f.setCodigo(e.getCodigo());
        f.setProcesoId(e.getProcesoId());
        f.setGrupoId(e.getGrupoId());
        f.setSubprocesoId(e.getSubprocesoId());
        f.setCategoriaId(e.getCategoriaId());
        f.setSeguimiento(e.getSeguimiento());
        f.setAsunto(e.getAsunto());
        f.setNumCausa(e.getNumCausa());
        f.setEstado(e.getEstado());
        f.setPrioridad(e.getPrioridad());
        f.setResponsableId(e.getResponsableId());
        f.setColaboradores(e.getColaboradores().size());
        f.setFechaApertura(e.getFechaApertura());
        f.setOrigen(e.getOrigen());
        f.setFechaCierre(e.getFechaCierre());
        f.setResultado(e.getResultado());
        Object ub = e.getDatos().get(ExpedienteServicio.CLAVE_UBICACION);
        f.setUbicacion(ub == null ? null : String.valueOf(ub));
        return f;
    }

    /** Texto donde busca la búsqueda global: códigos, números vinculados, partes, clasificación, responsable y campos del formulario. */
    private Map<Long, String> textos(List<ExpedienteFila> filas) {
        Set<Long> ids = filas.stream().map(ExpedienteFila::getId).collect(Collectors.toSet());
        Map<Long, StringBuilder> m = new HashMap<>();
        Map<String, String> proc = procesos.findAll().stream().collect(Collectors.toMap(Proceso::getId, Proceso::getNombre));
        Map<Long, String> grp = grupos.findAll().stream().collect(Collectors.toMap(Grupo::getId, Grupo::getNombre));
        Map<Long, String> sub = subprocesos.findAll().stream().collect(Collectors.toMap(Subproceso::getId, s -> s.getCodigo() + " " + s.getNombre()));
        Map<Long, String> cat = categorias.findAll().stream().collect(Collectors.toMap(Categoria::getId, Categoria::getNombre));
        Map<Long, String> usu = usuarios.findAll().stream().collect(Collectors.toMap(Usuario::getId, x -> x.getNombre() + " " + x.getCorto()));
        Map<Long, Expediente> exp = expedientes.findAllById(ids).stream().collect(Collectors.toMap(Expediente::getId, Function.identity()));
        for (ExpedienteFila f : filas) {
            Expediente e = exp.get(f.getId());
            StringBuilder b = new StringBuilder();
            b.append(f.getCodigo()).append(' ').append(f.getAsunto()).append(' ').append(n(f.getNumCausa())).append(' ').append(n(f.getSeguimiento())).append(' ')
                    .append(n(proc.get(f.getProcesoId()))).append(' ').append(n(grp.get(f.getGrupoId()))).append(' ').append(n(sub.get(f.getSubprocesoId()))).append(' ')
                    .append(n(cat.get(f.getCategoriaId()))).append(' ').append(n(usu.get(f.getResponsableId()))).append(' ')
                    .append(String.join(" ", f.getTramites())).append(' ').append(String.join(" ", f.getOficios())).append(' ');
            if (e != null) {
                e.getDatos().values().forEach(v -> b.append(v).append(' '));
            }
            m.put(f.getId(), b);
        }
        for (Object[] p : expedientes.partes()) {
            StringBuilder b = m.get((Long) p[0]);
            if (b != null) {
                b.append(n((String) p[2])).append(' ').append(n((String) p[3])).append(' ');
            }
        }
        for (DocumentoExterno x : externos.findAll()) {
            StringBuilder b = x.getExpedienteId() == null ? null : m.get(x.getExpedienteId());
            if (b != null) {
                b.append(x.getCodigo()).append(' ').append(x.getNumOficio()).append(' ').append(x.getRemitente()).append(' ')
                        .append(n(x.getCorreoRemitente())).append(' ').append(x.getAsunto()).append(' ');
            }
        }
        Map<Long, String> r = new HashMap<>();
        m.forEach((k, v) -> r.put(k, Textos.normalizar(v.toString())));
        return r;
    }

    private static String n(String s) {
        return s == null ? "" : s;
    }

    private static Comparator<ExpedienteFila> orden(String k, int dir) {
        Comparator<ExpedienteFila> c;
        String clave = k == null ? "ult" : k;
        switch (clave) {
            case "codigo": c = Comparator.comparing(ExpedienteFila::getCodigo); break;
            case "ap": c = Comparator.comparing(ExpedienteFila::getFechaApertura); break;
            case "venc": c = Comparator.comparing(ExpedienteFila::getProximaFecha, Comparator.nullsLast(Comparator.naturalOrder())); break;
            case "estado": c = Comparator.comparing(ExpedienteFila::getEstado); break;
            case "resp": c = Comparator.comparing(ExpedienteFila::getResponsableId); break;
            case "tipo": c = Comparator.comparing((ExpedienteFila x) -> x.getProcesoId()).thenComparing(ExpedienteFila::getGrupoId); break;
            case "asunto": c = Comparator.comparing(x -> Textos.normalizar(x.getAsunto())); break;
            case "causa": c = Comparator.comparing(x -> n(x.getNumCausa())); break;
            case "cierre": c = Comparator.comparing(ExpedienteFila::getFechaCierre, Comparator.nullsFirst(Comparator.naturalOrder())); break;
            default: c = Comparator.comparing(ExpedienteFila::getUltimaFecha, Comparator.nullsFirst(Comparator.naturalOrder()));
        }
        c = c.thenComparing(ExpedienteFila::getCodigo);
        return dir < 0 ? c.reversed() : c;
    }

    // ------------------------------------------------------------------ detalle

    @Transactional(readOnly = true)
    public ExpedienteDetalle detalle(UsuarioSesion u, String codigo) {
        Expediente e = acceso.paraVer(u, codigo);
        ExpedienteDetalle d = new ExpedienteDetalle();
        d.setResumen(filasDe(Collections.singletonList(e)).get(0));
        d.setClasificacion(catalogo.ruta(e.getProcesoId(), e.getGrupoId(), e.getSubprocesoId(), e.getCategoriaId()));
        d.setEtapa(e.getEtapa() == null ? 0 : e.getEtapa());
        d.setEtapas(catalogo.proceso(e.getProcesoId()).getEtapas().stream().map(ProcesoEtapa::getNombre).collect(Collectors.toList()));
        d.setNumOficio(e.getNumOficio());
        d.setAntecedentes(e.getAntecedentes());
        Map<String, Object> datos = new LinkedHashMap<>(e.getDatos());
        datos.remove(ExpedienteServicio.CLAVE_UBICACION);
        datos.remove(ExpedienteServicio.CLAVE_OBS_ARCHIVO);
        d.setDatos(datos);
        d.setColaboradores(new ArrayList<>(e.getColaboradores()));
        for (ExpedienteParte p : e.getPartes()) {
            ExpedienteDetalle.Parte x = new ExpedienteDetalle.Parte();
            x.setId(p.getId());
            x.setRol(p.getRol());
            x.setNombre(p.getNombre());
            x.setIdentificacion(p.getIdentificacion());
            x.setPatrocinio(p.getPatrocinio());
            d.getPartes().add(x);
        }
        for (ExpedienteRelacion r : relaciones.findByExpedienteIdOrRelacionadoId(e.getId(), e.getId())) {
            boolean inversa = !r.getExpedienteId().equals(e.getId());
            expedientes.findById(inversa ? r.getExpedienteId() : r.getRelacionadoId()).ifPresent(o -> {
                ExpedienteDetalle.Relacion x = new ExpedienteDetalle.Relacion();
                x.setId(r.getId());
                x.setCodigo(o.getCodigo());
                x.setTipo(r.getTipo());
                x.setNota(r.getNota());
                x.setAsunto(o.getAsunto());
                x.setEstado(o.getEstado());
                x.setInversa(inversa);
                d.getRelaciones().add(x);
            });
        }
        List<VinculoSissol> vs = vinculos.findByExpedienteIdOrderByFechaAsc(e.getId());
        for (VinculoSissol v : vs) {
            ExpedienteDetalle.Vinculo x = new ExpedienteDetalle.Vinculo();
            x.setEmtrId(v.getEmtrId());
            x.setNumeroTramite(v.getNumeroTramite());
            x.setRelacion(v.getRelacion());
            x.setFecha(v.getFecha());
            x.setUsuarioId(v.getUsuarioId());
            d.getVinculos().add(x);
        }
        // en el orden en que se vincularon (primero el trámite de ingreso), como en el prototipo
        List<Long> orden = vs.stream().map(VinculoSissol::getEmtrId).collect(Collectors.toList());
        List<TramiteFila> tf = sissol.filasDe(orden);
        tf.sort(Comparator.comparingInt(t -> orden.indexOf(t.getEmtrId())));
        d.setTramites(tf);
        d.setExternos(externoServicio.dtos(externos.findByExpedienteIdOrderByFechaRecepcionDesc(e.getId())));
        Map<String, String> extCod = d.getExternos().stream().collect(Collectors.toMap(x -> String.valueOf(x.getId()), x -> x.getCodigo()));
        for (Documento doc : documentos.findByExpedienteIdAndOrigenNotOrderByFechaDescIdDesc(e.getId(), Documento.SISSOL)) {
            DocumentoDto x = DocumentoDto.de(doc);
            x.setDocumentoExternoCodigo(doc.getDocumentoExternoId() == null ? null : extCod.get(String.valueOf(doc.getDocumentoExternoId())));
            d.getDocumentos().add(x);
        }
        d.setActividades(actividadServicio.deExpediente(e.getId(), e.getCodigo()));
        for (Historial h : historial.deExpediente(e.getId())) {
            ExpedienteDetalle.EventoDto x = new ExpedienteDetalle.EventoDto();
            x.setId(h.getId());
            x.setFechaHora(h.getFechaHora());
            x.setCategoria(h.getCategoria());
            x.setTipo(h.getTipo());
            x.setTitulo(h.getTitulo());
            x.setDescripcion(h.getDescripcion());
            x.setUsuarioId(h.getUsuarioId());
            x.setDocumento(h.getDocumento());
            x.setReferencia(h.getReferencia());
            x.setEstado(h.getEstado());
            x.setDetalle(h.getDetalle());
            d.getHistorial().add(x);
            if (HistorialServicio.ACTUACIONES.contains(h.getCategoria())) {
                d.getActuaciones().add(x);
            }
        }
        ExpedienteDetalle.Cierre c = d.getCierre();
        c.setResultado(e.getResultado());
        c.setFechaCierre(e.getFechaCierre());
        c.setObservacion(e.getObservacionCierre());
        c.setValorRecuperado(e.getValorRecuperado());
        Object ub = e.getDatos().get(ExpedienteServicio.CLAVE_UBICACION);
        c.setUbicacion(ub == null ? null : String.valueOf(ub));
        Object tr = e.getDatos().get(ExpedienteServicio.CLAVE_TIPO_RESOLUCION);
        c.setTipoResolucion(tr == null ? null : String.valueOf(tr));
        Object oa = e.getDatos().get(ExpedienteServicio.CLAVE_OBS_ARCHIVO);
        c.setObservacionArchivo(oa == null ? null : String.valueOf(oa));
        if ("FIS".equals(e.getProcesoId()) || e.getMontoReparacion() != null) {
            ExpedienteDetalle.Reparacion rp = new ExpedienteDetalle.Reparacion();
            rp.setMonto(e.getMontoReparacion());
            BigDecimal pagado = BigDecimal.ZERO;
            List<ReparacionPago> ps = pagos.findByExpedienteIdOrderByFechaAscIdAsc(e.getId());
            Map<Long, DocumentoDto.ArchivoDto> meta = archivos.metadatos(ps.stream().flatMap(p -> p.getArchivos().stream()).collect(Collectors.toSet()));
            for (ReparacionPago p : ps) {
                ExpedienteDetalle.Pago x = new ExpedienteDetalle.Pago();
                x.setId(p.getId());
                x.setFecha(p.getFecha());
                x.setMonto(p.getMonto());
                x.setDescripcion(p.getDescripcion());
                x.setUsuarioId(p.getUsuarioId());
                p.getArchivos().forEach(a -> {
                    if (meta.containsKey(a)) {
                        x.getArchivos().add(meta.get(a));
                    }
                });
                rp.getPagos().add(x);
                pagado = pagado.add(p.getMonto());
            }
            rp.setPagado(pagado);
            rp.setSaldo(e.getMontoReparacion() == null ? null : e.getMontoReparacion().subtract(pagado).max(BigDecimal.ZERO));
            d.setReparacion(rp);
        }
        d.setEditable(acceso.puedeEditar(u, e) && !e.estaCerrado());
        d.setPuedeReabrir(e.estaCerrado() && acceso.puedeEditar(u, e));
        d.setCreadoPor(e.getCreadoPor());
        d.setFechaCreacion(e.getFechaCreacion());
        d.setVersion(e.getVersion());
        return d;
    }
}
