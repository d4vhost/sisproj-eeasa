package ec.com.eeasa.sisproj.reportes;

import ec.com.eeasa.sisproj.actividades.modelo.Actividad;
import ec.com.eeasa.sisproj.actividades.repositorio.ActividadRepositorio;
import ec.com.eeasa.sisproj.catalogo.modelo.Proceso;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.util.Fechas;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.documentos.servicio.ArchivoServicio;
import ec.com.eeasa.sisproj.documentos.servicio.DocumentoDto;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.expedientes.modelo.ReparacionPago;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.expedientes.repositorio.PagoRepositorio;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteConsulta;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteFila;
import ec.com.eeasa.sisproj.historial.HistorialServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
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
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Consultas › Reportes jurídicos: indicadores, reparación integral, pagos entre fechas, detalle de expedientes y trámites, Excel y
 * CSV, y los datos del reporte mensual (el PDF lo arma el navegador con el formato de la EEASA). Cada persona ve lo que puede abrir:
 * el administrador y la coordinación, todos los expedientes; los demás, los suyos y donde colaboran.
 */
@Service
@RequiredArgsConstructor
public class ReporteServicio {

    public static final String FISCALIA = "FIS";
    private static final Set<String> FINALES = new HashSet<>(Arrays.asList(Expediente.RESUELTO, Expediente.ARCHIVADO));
    /** Estados en el orden de los filtros (todos, aunque no haya expedientes). */
    private static final List<String> ESTADOS = Arrays.asList("En trámite", "Pendiente", "En espera de resolución", "Suspendido", Expediente.RESUELTO, Expediente.ARCHIVADO);
    /** Filas de las tablas del reporte mensual (el detalle completo va en Excel). */
    public static final int MAX_MENSUAL = 10;

    private final ExpedienteConsulta consulta;
    private final ExpedienteRepositorio expedientes;
    private final PagoRepositorio pagos;
    private final ActividadRepositorio actividades;
    private final SissolServicio sissol;
    private final HistorialServicio.Repositorio historial;
    private final ArchivoServicio archivos;
    private final UsuarioRepositorio usuarios;
    private final CatalogoServicio catalogo;

    // ------------------------------------------------------------------ respuestas

    @Data
    public static class PorProceso {
        private String procesoId;
        private String nombre;
        private long total;
        private long activos;
        private long finalizados;
    }

    @Data
    public static class Conteo {
        private String k;
        private long n;

        Conteo(String k, long n) {
            this.k = k;
            this.n = n;
        }
    }

    @Data
    public static class RepFila {
        private String codigo;
        private String asunto;
        private BigDecimal fijado;
        private BigDecimal pagado;
        private BigDecimal saldo;
    }

    @Data
    public static class Reparacion {
        private BigDecimal fijado = BigDecimal.ZERO;
        private BigDecimal recuperado = BigDecimal.ZERO;
        private BigDecimal saldo = BigDecimal.ZERO;
        private List<RepFila> filas = new ArrayList<>();
    }

    @Data
    public static class Resumen {
        private long expedientes;
        private long activos;
        private long finalizados;
        /** % de resultado favorable entre los finalizados con resultado (null: ninguno). */
        private Integer favorable;
        private long conResultado;
        private long vencidas;
        private long sissolSinVincular;
        private List<PorProceso> porProceso = new ArrayList<>();
        private List<Conteo> porEstado = new ArrayList<>();
        private List<Conteo> resultados = new ArrayList<>();
        private Reparacion reparacion;
        private long detalleExpedientes;
        private long detalleSissol;
        private long conPendientes;
        private long conVencidas;
    }

    @Data
    public static class PagoFila {
        private Long id;
        private LocalDate fecha;
        private String codigo;
        private String causa;
        private String asunto;
        private String procesoId;
        private BigDecimal monto;
        private String descripcion;
        private Long usuarioId;
        private List<DocumentoDto.ArchivoDto> archivos = new ArrayList<>();
    }

    @Data
    public static class Pagos {
        private long pagos;
        private long procesos;
        private BigDecimal total = BigDecimal.ZERO;
        private LocalDate ultimoFecha;
        private String ultimoCodigo;
        private Pagina<PagoFila> pagina;
    }

    /** Una fila del detalle: un expediente o un trámite sissol sin vincular (mismas columnas en pantalla, Excel y CSV). */
    @Data
    public static class DetalleFila {
        private String tipo;
        private Long emtrId;
        private String codigo;
        private String procesoId;
        private Long responsableId;
        private String sissol;
        private String oficio;
        private String causa;
        private String proceso;
        private String grupo;
        private String subproceso;
        private String categoria;
        private String asunto;
        private String solicitante;
        private String origen;
        private String responsable;
        private String estado;
        private String prioridad;
        private LocalDate apertura;
        private Long dias;
        private Integer pendientes;
        private Integer vencidas;
        private String proxima;
        private String proximaTipo;
        private LocalDate proximaFecha;
        private String proximaHora;
        private String ultima;
        private LocalDate ultimaFecha;
        private String resultado;
        private BigDecimal reparacion;
        private BigDecimal recuperado;
        private BigDecimal saldo;
        private String pagos;
    }

    @Data
    public static class Detalle {
        private long expedientes;
        private long sissol;
        private Pagina<DetalleFila> pagina;
    }

    // ------------------------------------------------------------------ contexto de una consulta

    /** Lo que la persona puede ver, cargado una vez por consulta. */
    private final class Ctx {
        final List<ExpedienteFila> filas;
        final Map<Long, Expediente> exp;
        final Map<Long, List<ReparacionPago>> pagosDe;
        final Map<Long, List<Actividad>> actsDe;
        final Map<Long, String> nombres;
        final Map<String, List<String>> rutas = new HashMap<>();

        Ctx(UsuarioSesion u) {
            List<ExpedienteFila> l = new ArrayList<>(consulta.filas(u, false));
            l.addAll(consulta.filas(u, true));
            filas = l;
            Set<Long> ids = l.stream().map(ExpedienteFila::getId).collect(Collectors.toSet());
            exp = ids.isEmpty() ? Collections.emptyMap() : expedientes.findAllById(ids).stream().collect(Collectors.toMap(Expediente::getId, Function.identity()));
            pagosDe = pagos.findAll().stream().filter(p -> ids.contains(p.getExpedienteId()))
                    .collect(Collectors.groupingBy(ReparacionPago::getExpedienteId));
            actsDe = ids.isEmpty() ? Collections.emptyMap() : actividades.findByExpedienteIdIn(ids).stream().collect(Collectors.groupingBy(Actividad::getExpedienteId));
            nombres = usuarios.findAll().stream().collect(Collectors.toMap(Usuario::getId, Usuario::getNombre));
        }

        List<ExpedienteFila> de(String proceso) {
            return Textos.vacio(proceso) ? filas : filas.stream().filter(e -> proceso.equals(e.getProcesoId())).collect(Collectors.toList());
        }

        BigDecimal fijado(ExpedienteFila e) {
            Expediente x = exp.get(e.getId());
            return x == null || x.getMontoReparacion() == null ? BigDecimal.ZERO : x.getMontoReparacion();
        }

        BigDecimal pagado(ExpedienteFila e) {
            return pagosDe.getOrDefault(e.getId(), Collections.emptyList()).stream().map(ReparacionPago::getMonto)
                    .filter(Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
        }

        String nombre(Long id) {
            return id == null ? "" : nombres.getOrDefault(id, "");
        }

        List<String> ruta(ExpedienteFila e) {
            String k = e.getProcesoId() + "|" + e.getGrupoId() + "|" + e.getSubprocesoId() + "|" + e.getCategoriaId();
            return rutas.computeIfAbsent(k, x -> catalogo.ruta(e.getProcesoId(), e.getGrupoId(), e.getSubprocesoId(), e.getCategoriaId()));
        }
    }

    private static boolean finalizado(ExpedienteFila e) {
        return FINALES.contains(e.getEstado());
    }

    private static boolean entre(LocalDate d, LocalDate desde, LocalDate hasta) {
        return d != null && (desde == null || !d.isBefore(desde)) && (hasta == null || !d.isAfter(hasta));
    }

    // ------------------------------------------------------------------ indicadores

    /** Indicadores de los expedientes abiertos entre desde y hasta (y del proceso, si se elige). */
    @Transactional(readOnly = true)
    public Resumen resumen(UsuarioSesion u, LocalDate desde, LocalDate hasta, String proceso) {
        Ctx c = new Ctx(u);
        LocalDate hoy = LocalDate.now();
        List<ExpedienteFila> periodo = c.filas.stream().filter(e -> entre(e.getFechaApertura(), desde, hasta)).collect(Collectors.toList());
        List<ExpedienteFila> base = Textos.vacio(proceso) ? periodo : periodo.stream().filter(e -> proceso.equals(e.getProcesoId())).collect(Collectors.toList());
        Resumen r = new Resumen();
        r.setExpedientes(base.size());
        r.setFinalizados(base.stream().filter(ReporteServicio::finalizado).count());
        r.setActivos(r.getExpedientes() - r.getFinalizados());
        List<String> res = base.stream().filter(ReporteServicio::finalizado).map(ExpedienteFila::getResultado).filter(x -> !Textos.vacio(x)).collect(Collectors.toList());
        r.setConResultado(res.size());
        if (!res.isEmpty()) {
            long fav = res.stream().filter(x -> Textos.normalizar(x).startsWith("favorable")).count();
            r.setFavorable((int) Math.round(fav * 100.0 / res.size()));
        }
        r.setResultados(res.stream().collect(Collectors.groupingBy(x -> x, LinkedHashMap::new, Collectors.counting())).entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed()).map(x -> new Conteo(x.getKey(), x.getValue())).collect(Collectors.toList()));
        Map<String, Long> est = base.stream().collect(Collectors.groupingBy(ExpedienteFila::getEstado, Collectors.counting()));
        ESTADOS.forEach(k -> r.getPorEstado().add(new Conteo(k, est.getOrDefault(k, 0L))));
        est.keySet().stream().filter(k -> !ESTADOS.contains(k)).forEach(k -> r.getPorEstado().add(new Conteo(k, est.get(k))));
        for (Proceso p : catalogo.procesosActivos()) {
            PorProceso x = new PorProceso();
            x.setProcesoId(p.getId());
            x.setNombre(p.getNombre());
            List<ExpedienteFila> l = periodo.stream().filter(e -> p.getId().equals(e.getProcesoId())).collect(Collectors.toList());
            x.setTotal(l.size());
            x.setFinalizados(l.stream().filter(ReporteServicio::finalizado).count());
            x.setActivos(x.getTotal() - x.getFinalizados());
            r.getPorProceso().add(x);
        }
        // hoy: actividades pendientes que ya vencieron, de los expedientes del proceso elegido
        Set<Long> delProceso = c.de(proceso).stream().map(ExpedienteFila::getId).collect(Collectors.toSet());
        r.setVencidas(c.actsDe.entrySet().stream().filter(x -> delProceso.contains(x.getKey())).flatMap(x -> x.getValue().stream())
                .filter(a -> !a.estaCumplida() && a.getFechaLimite().isBefore(hoy)).count());
        List<TramiteFila> sinVincular = sissol.porVincular(u, "");
        r.setSissolSinVincular(sinVincular.size());
        r.setReparacion(reparacion(c));
        List<DetalleFila> d = filasDetalle(c, u, proceso, Textos.vacio(proceso) ? sinVincular : Collections.emptyList());
        r.setDetalleExpedientes(d.stream().filter(x -> x.getCodigo() != null).count());
        r.setDetalleSissol(d.size() - r.getDetalleExpedientes());
        r.setConPendientes(d.stream().filter(x -> x.getPendientes() != null && x.getPendientes() > 0).count());
        r.setConVencidas(d.stream().filter(x -> x.getVencidas() != null && x.getVencidas() > 0).count());
        return r;
    }

    /** Fiscalía a favor de la EEASA: monto fijado, valor recuperado (pagos registrados) y saldo de cada expediente. */
    private Reparacion reparacion(Ctx c) {
        Reparacion r = new Reparacion();
        for (ExpedienteFila e : c.filas) {
            if (!FISCALIA.equals(e.getProcesoId())) {
                continue;
            }
            BigDecimal f = c.fijado(e);
            BigDecimal p = c.pagado(e);
            if (f.signum() == 0 && !c.pagosDe.containsKey(e.getId())) {
                continue;
            }
            RepFila x = new RepFila();
            x.setCodigo(e.getCodigo());
            x.setAsunto(e.getAsunto());
            x.setFijado(f);
            x.setPagado(p);
            x.setSaldo(f.subtract(p).max(BigDecimal.ZERO));
            r.getFilas().add(x);
            r.setFijado(r.getFijado().add(f));
            r.setRecuperado(r.getRecuperado().add(p));
            r.setSaldo(r.getSaldo().add(x.getSaldo()));
        }
        r.getFilas().sort(Comparator.comparing(RepFila::getFijado).reversed());
        return r;
    }

    // ------------------------------------------------------------------ pagos entre fechas

    @Transactional(readOnly = true)
    public Pagos pagos(UsuarioSesion u, LocalDate desde, LocalDate hasta, int pagina, int tamano) {
        Ctx c = new Ctx(u);
        List<PagoFila> l = pagosEntre(c, desde, hasta);
        Pagos r = new Pagos();
        r.setPagos(l.size());
        r.setProcesos(l.stream().map(PagoFila::getCodigo).distinct().count());
        r.setTotal(l.stream().map(PagoFila::getMonto).filter(Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add));
        if (!l.isEmpty()) {
            r.setUltimoFecha(l.get(0).getFecha());
            r.setUltimoCodigo(l.get(0).getCodigo());
        }
        Pagina<PagoFila> pg = Pagina.deLista(l, pagina, tamano);
        Map<Long, DocumentoDto.ArchivoDto> meta = archivos.metadatos(c.pagosDe.values().stream().flatMap(List::stream)
                .filter(p -> pg.getContenido().stream().anyMatch(x -> x.getId().equals(p.getId())))
                .flatMap(p -> p.getArchivos().stream()).collect(Collectors.toSet()));
        Map<Long, ReparacionPago> porId = c.pagosDe.values().stream().flatMap(List::stream).collect(Collectors.toMap(ReparacionPago::getId, Function.identity()));
        for (PagoFila x : pg.getContenido()) {
            for (Long a : porId.get(x.getId()).getArchivos()) {
                if (meta.containsKey(a)) {
                    x.getArchivos().add(meta.get(a));
                }
            }
        }
        r.setPagina(pg);
        return r;
    }

    /** Pagos de reparación integral entre dos fechas, el más reciente primero. */
    private List<PagoFila> pagosEntre(Ctx c, LocalDate desde, LocalDate hasta) {
        Map<Long, ExpedienteFila> porId = c.filas.stream().collect(Collectors.toMap(ExpedienteFila::getId, Function.identity()));
        List<PagoFila> l = new ArrayList<>();
        c.pagosDe.forEach((id, ps) -> {
            ExpedienteFila e = porId.get(id);
            for (ReparacionPago p : ps) {
                if (e == null || !entre(p.getFecha(), desde, hasta)) {
                    continue;
                }
                PagoFila x = new PagoFila();
                x.setId(p.getId());
                x.setFecha(p.getFecha());
                x.setCodigo(e.getCodigo());
                x.setCausa(e.getNumCausa());
                x.setAsunto(e.getAsunto());
                x.setProcesoId(e.getProcesoId());
                x.setMonto(p.getMonto());
                x.setDescripcion(p.getDescripcion());
                x.setUsuarioId(p.getUsuarioId());
                l.add(x);
            }
        });
        l.sort(Comparator.comparing(PagoFila::getFecha).reversed().thenComparing(PagoFila::getId, Comparator.reverseOrder()));
        return l;
    }

    // ------------------------------------------------------------------ detalle de expedientes y trámites

    @Transactional(readOnly = true)
    public Detalle detalle(UsuarioSesion u, String proceso, int pagina, int tamano) {
        Ctx c = new Ctx(u);
        List<DetalleFila> l = filasDetalle(c, u, proceso, Textos.vacio(proceso) ? sissol.porVincular(u, "") : Collections.emptyList());
        Detalle d = new Detalle();
        d.setExpedientes(l.stream().filter(x -> x.getCodigo() != null).count());
        d.setSissol(l.size() - d.getExpedientes());
        d.setPagina(Pagina.deLista(l, pagina, tamano));
        return d;
    }

    private List<DetalleFila> filasDetalle(Ctx c, UsuarioSesion u, String proceso, List<TramiteFila> sinVincular) {
        LocalDate hoy = LocalDate.now();
        List<DetalleFila> out = new ArrayList<>();
        List<ExpedienteFila> l = new ArrayList<>(c.de(proceso));
        Map<String, Integer> orden = new HashMap<>();
        catalogo.procesosActivos().forEach(p -> orden.put(p.getId(), p.getOrden() == null ? 99 : p.getOrden()));
        l.sort(Comparator.comparing((ExpedienteFila e) -> orden.getOrDefault(e.getProcesoId(), 99))
                .thenComparing(ExpedienteFila::getFechaApertura, Comparator.nullsLast(Comparator.reverseOrder())));
        for (ExpedienteFila e : l) {
            DetalleFila x = new DetalleFila();
            x.setTipo("Expediente");
            x.setCodigo(e.getCodigo());
            x.setProcesoId(e.getProcesoId());
            x.setResponsableId(e.getResponsableId());
            x.setSissol(String.join(", ", e.getTramites()));
            x.setOficio(String.join(", ", e.getOficios()));
            x.setCausa(n(e.getNumCausa()));
            List<String> r = c.ruta(e);
            x.setProceso(r.size() > 0 ? r.get(0) : "");
            x.setGrupo(r.size() > 1 ? r.get(1) : "");
            x.setSubproceso(r.size() > 2 ? r.get(2) : "");
            x.setCategoria(r.size() > 3 ? r.get(3) : "");
            x.setAsunto(e.getAsunto());
            int ns = e.getTramites().size();
            String origen = (ns > 0 ? "sissol (" + Fechas.pl(ns, "trámite", "trámites") + ")" : "")
                    + (ns > 0 && e.getNumExternos() > 0 ? " y " : "") + (e.getNumExternos() > 0 ? "Documento externo (" + e.getNumExternos() + ")" : "");
            x.setOrigen(origen.isEmpty() ? "Registro manual" : origen);
            x.setResponsable(c.nombre(e.getResponsableId()));
            x.setEstado(e.getEstado());
            x.setPrioridad(n(e.getPrioridad()));
            x.setApertura(e.getFechaApertura());
            LocalDate fin = finalizado(e) && e.getFechaCierre() != null ? e.getFechaCierre() : hoy;
            x.setDias(e.getFechaApertura() == null ? 0 : Math.max(0, ChronoUnit.DAYS.between(e.getFechaApertura(), fin)));
            List<Actividad> pend = c.actsDe.getOrDefault(e.getId(), Collections.emptyList()).stream().filter(a -> !a.estaCumplida())
                    .sorted(Comparator.comparing(Actividad::getFechaLimite).thenComparing(a -> a.getHora() == null ? "99" : a.getHora())).collect(Collectors.toList());
            x.setPendientes(pend.size());
            x.setVencidas((int) pend.stream().filter(a -> a.getFechaLimite().isBefore(hoy)).count());
            if (!pend.isEmpty()) {
                Actividad a = pend.get(0);
                x.setProxima(a.getDescripcion());
                x.setProximaTipo(a.getTipo());
                x.setProximaFecha(a.getFechaLimite());
                x.setProximaHora(a.getHora());
            }
            x.setUltima(e.getUltimaActuacion());
            x.setUltimaFecha(e.getUltimaFecha());
            x.setResultado(n(e.getResultado()));
            BigDecimal f = c.fijado(e);
            BigDecimal p = c.pagado(e);
            Expediente ex = c.exp.get(e.getId());
            BigDecimal rec = p.signum() > 0 ? p : ex != null && ex.getValorRecuperado() != null ? ex.getValorRecuperado() : BigDecimal.ZERO;
            x.setReparacion(f.signum() > 0 ? f : null);
            x.setRecuperado(rec.signum() > 0 ? rec : null);
            x.setSaldo(f.signum() > 0 ? f.subtract(p).max(BigDecimal.ZERO) : null);
            x.setPagos(c.pagosDe.getOrDefault(e.getId(), Collections.emptyList()).stream()
                    .sorted(Comparator.comparing(ReparacionPago::getFecha)).map(pg -> Fechas.fd(pg.getFecha()) + " · " + Textos.usd(pg.getMonto()))
                    .collect(Collectors.joining("; ")));
            out.add(x);
        }
        Map<String, String> porSissol = usuarios.findAll().stream().filter(x -> !Textos.vacio(x.getUsuarioSissol()))
                .collect(Collectors.toMap(x -> x.getUsuarioSissol().toUpperCase(), Usuario::getNombre, (a, b) -> a));
        sinVincular.stream().sorted(Comparator.comparing(TramiteFila::getFechaIngreso, Comparator.nullsLast(Comparator.naturalOrder()))).forEach(t -> {
            DetalleFila x = new DetalleFila();
            x.setTipo("Trámite sissol sin vincular");
            x.setEmtrId(t.getEmtrId());
            x.setSissol(t.getNumeroTramite());
            x.setOficio(n(t.getNumeroOficio()));
            x.setAsunto(t.getAsunto());
            x.setSolicitante(n(t.getSolicitante()));
            x.setOrigen("sissol");
            String actual = t.getAnteriorActual() == null ? "" : t.getAnteriorActual().substring(t.getAnteriorActual().lastIndexOf('/') + 1).trim();
            x.setResponsable(porSissol.getOrDefault(actual.toUpperCase(), actual));
            x.setEstado("Sin vincular");
            LocalDate ing = t.getFechaIngreso() == null ? null : t.getFechaIngreso().toLocalDate();
            x.setApertura(ing);
            x.setDias(ing == null ? 0 : Math.max(0, ChronoUnit.DAYS.between(ing, hoy)));
            out.add(x);
        });
        return out;
    }

    // ------------------------------------------------------------------ Excel y CSV

    private static final String[] COLUMNAS = {"Tipo de registro", "Código", "# sissol", "ID de oficio", "Nº de causa", "Proceso jurídico", "Grupo",
        "Subproceso", "Categoría específica", "Asunto", "Origen", "Responsable", "Estado", "Prioridad", "Fecha de apertura / ingreso",
        "Días de gestión", "Actividades pendientes", "Actividades vencidas", "Próxima actividad", "Fecha de la próxima actividad",
        "Última actuación", "Fecha de la última actuación", "Resultado", "Reparación integral fijada (USD)", "Valor recuperado (USD)",
        "Saldo pendiente (USD)", "Pagos de reparación integral (fecha · valor)"};
    private static final Integer[] ANCHOS = {18, 16, 16, 26, 22, 18, 30, 30, 30, 55, 22, 26, 18, 10, 14, 10, 12, 12, 38, 16, 38, 14, 24, 16, 16, 15, 40};

    /** El reporte completo: hoja «Reporte» (una fila por registro) y hoja «Reparación integral» (pagos entre fechas, con total). */
    @Transactional(readOnly = true)
    public List<Tabla> tablas(UsuarioSesion u, String proceso, LocalDate desde, LocalDate hasta) {
        Ctx c = new Ctx(u);
        String mm = Textos.vacio(proceso) ? "Todos los módulos" : catalogo.proceso(proceso).getNombre();
        String quien = c.nombre(u.getId());
        Tabla t = new Tabla("Reporte jurídico · Asesoría Jurídica EEASA").hoja("Reporte")
                .subtitulo("Módulo: " + mm + " · Generado por " + quien + " · Expedientes del SISPROJ y trámites sissol sin vincular")
                .columnas(COLUMNAS).anchos(ANCHOS).enteros(15, 16, 17).dinero(23, 24, 25).fijas(2);
        for (DetalleFila x : filasDetalle(c, u, proceso, Textos.vacio(proceso) ? sissol.porVincular(u, "") : Collections.emptyList())) {
            boolean exp = x.getCodigo() != null;
            t.fila(x.getTipo(), n(x.getCodigo()), x.getSissol(), x.getOficio(), n(x.getCausa()), n(x.getProceso()), n(x.getGrupo()), n(x.getSubproceso()),
                    n(x.getCategoria()), x.getAsunto(), x.getOrigen(), x.getResponsable(), x.getEstado(), n(x.getPrioridad()), Fechas.fd(x.getApertura()),
                    x.getDias(), exp ? x.getPendientes() : "", exp ? x.getVencidas() : "",
                    x.getProxima() == null ? "" : x.getProxima() + " (" + x.getProximaTipo() + ")",
                    x.getProximaFecha() == null ? "" : Fechas.fd(x.getProximaFecha()) + (Textos.vacio(x.getProximaHora()) ? "" : " " + x.getProximaHora()),
                    n(x.getUltima()), x.getUltimaFecha() == null ? "" : Fechas.fd(x.getUltimaFecha()), n(x.getResultado()),
                    num(x.getReparacion()), num(x.getRecuperado()), num(x.getSaldo()), n(x.getPagos()));
        }
        List<PagoFila> ps = pagosEntre(c, desde, hasta);
        BigDecimal total = ps.stream().map(PagoFila::getMonto).filter(Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
        Reparacion rep = reparacion(c);
        Map<Long, DocumentoDto.ArchivoDto> meta = archivos.metadatos(c.pagosDe.values().stream().flatMap(List::stream)
                .flatMap(p -> p.getArchivos().stream()).collect(Collectors.toSet()));
        Map<Long, ReparacionPago> porId = c.pagosDe.values().stream().flatMap(List::stream).collect(Collectors.toMap(ReparacionPago::getId, Function.identity()));
        Tabla p = new Tabla("Reparación integral · procesos pagados entre fechas").hoja("Reparación integral")
                .subtitulo("Pagos de reparación integral del " + Fechas.fd(desde) + " al " + Fechas.fd(hasta) + " · Recuperado en el período: " + Textos.usd(total)
                        + " · Todos los procesos de Fiscalía a favor de la EEASA · Monto fijado: " + Textos.usd(rep.getFijado())
                        + " · Valor recuperado: " + Textos.usd(rep.getRecuperado()) + " · Saldo pendiente: " + Textos.usd(rep.getSaldo()))
                .columnas("Fecha de pago", "Expediente", "Nº de causa", "Asunto", "Valor pagado (USD)", "Respaldo", "Medio de pago", "Comprobantes", "Registrado por")
                .anchos(14, 16, 24, 55, 16, 22, 24, 45, 26).dinero(4);
        for (PagoFila x : ps) {
            String[] d = partesPago(x.getDescripcion());
            String comp = porId.get(x.getId()).getArchivos().stream().map(meta::get).filter(Objects::nonNull).map(DocumentoDto.ArchivoDto::getNombre)
                    .collect(Collectors.joining(", "));
            p.fila(Fechas.fd(x.getFecha()), x.getCodigo(), n(x.getCausa()), x.getAsunto(), num(x.getMonto()), d[0], d[1], comp, c.nombre(x.getUsuarioId()));
        }
        p.total("", "", "", "Total recuperado en el período (" + Fechas.pl(ps.size(), "pago", "pagos") + ")", num(total), "", "", "", "");
        return Arrays.asList(t, p);
    }

    /** «tipo · medio · observación» del pago, como lo guarda «Registrar pago» («Sin medio» = sin medio). */
    private static String[] partesPago(String s) {
        String[] p = (s == null ? "" : s).split(" · ", 3);
        String tipo = p.length > 0 ? p[0].trim() : "";
        String medio = p.length > 1 && !"Sin medio".equals(p[1].trim()) ? p[1].trim() : "";
        return new String[] {tipo, medio};
    }

    private static String num(BigDecimal b) {
        return b == null ? "" : b.setScale(2, java.math.RoundingMode.HALF_UP).toPlainString();
    }

    private static String n(String s) {
        return s == null ? "" : s;
    }

    // ------------------------------------------------------------------ reporte mensual

    @Data
    public static class Cifras {
        private long sis;
        private long abiertos;
        private long cerrados;
        private long actuaciones;
        private long gestion;
        private BigDecimal recuperado = BigDecimal.ZERO;
    }

    @Data
    public static class Serie {
        private String mes;
        private long abiertos;
        private long sis;
        private long actuaciones;
    }

    @Data
    public static class Barra {
        private String l;
        /** Abiertos en el mes · de meses anteriores. */
        private long a;
        private long b;
    }

    @Data
    public static class Mensual {
        private String mes;
        private boolean enCurso;
        private String proceso;
        private Cifras actual;
        private Cifras anterior;
        private List<Serie> series = new ArrayList<>();
        private List<Barra> porProceso = new ArrayList<>();
        private List<Barra> porResponsable = new ArrayList<>();
        private boolean porGrupo;
        private List<Map<String, Object>> tramites = new ArrayList<>();
        private List<Map<String, Object>> abiertos = new ArrayList<>();
        private List<Map<String, Object>> cerrados = new ArrayList<>();
        private List<Map<String, Object>> plazos = new ArrayList<>();
        private long plazosTotal;
        private long plazosCumplidos;
        private long plazosVencidos;
        private List<Map<String, Object>> pagos = new ArrayList<>();
        private boolean hayFiscalia;
        private BigDecimal saldoFiscalia = BigDecimal.ZERO;
        private long procesosFiscalia;
    }

    /** Lo de un mes, para las cifras y las tablas. */
    private final class DatosMes {
        final List<TramiteFila> sis;
        final List<ExpedienteFila> abiertos;
        final List<ExpedienteFila> cerrados;
        final List<ExpedienteFila> gestion;
        final long actuaciones;
        final List<Actividad> plazos;
        final List<ReparacionPago> pagos;
        final BigDecimal recuperado;

        DatosMes(Ctx c, List<ExpedienteFila> base, List<TramiteFila> tramites, List<Object[]> actu, YearMonth m) {
            LocalDate ini = m.atDay(1);
            LocalDate fin = m.atEndOfMonth();
            Set<String> codigos = base.stream().map(ExpedienteFila::getCodigo).collect(Collectors.toSet());
            Set<Long> ids = base.stream().map(ExpedienteFila::getId).collect(Collectors.toSet());
            boolean todos = base.size() == c.filas.size();
            sis = tramites.stream().filter(t -> t.getFechaIngreso() != null && entre(t.getFechaIngreso().toLocalDate(), ini, fin))
                    .filter(t -> todos || t.getExpedientes().stream().anyMatch(codigos::contains))
                    .sorted(Comparator.comparing(TramiteFila::getFechaIngreso)).collect(Collectors.toList());
            abiertos = base.stream().filter(e -> entre(e.getFechaApertura(), ini, fin)).sorted(Comparator.comparing(ExpedienteFila::getFechaApertura)).collect(Collectors.toList());
            cerrados = base.stream().filter(e -> finalizado(e) && entre(e.getFechaCierre(), ini, fin)).sorted(Comparator.comparing(ExpedienteFila::getFechaCierre)).collect(Collectors.toList());
            gestion = base.stream().filter(e -> e.getFechaApertura() != null && !e.getFechaApertura().isAfter(fin)
                    && !(finalizado(e) && e.getFechaCierre() != null && !e.getFechaCierre().isAfter(fin))).collect(Collectors.toList());
            actuaciones = actu.stream().filter(a -> ids.contains((Long) a[0]) && entre(((LocalDateTime) a[1]).toLocalDate(), ini, fin)).count();
            plazos = c.actsDe.entrySet().stream().filter(x -> ids.contains(x.getKey())).flatMap(x -> x.getValue().stream())
                    .filter(a -> entre(a.getFechaLimite(), ini, fin))
                    .sorted(Comparator.comparing(Actividad::getFechaLimite).thenComparing(a -> a.getHora() == null ? "99" : a.getHora())).collect(Collectors.toList());
            pagos = c.pagosDe.entrySet().stream().filter(x -> ids.contains(x.getKey())).flatMap(x -> x.getValue().stream())
                    .filter(p -> entre(p.getFecha(), ini, fin)).sorted(Comparator.comparing(ReparacionPago::getFecha)).collect(Collectors.toList());
            recuperado = pagos.stream().map(ReparacionPago::getMonto).filter(Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
        }

        Cifras cifras() {
            Cifras x = new Cifras();
            x.setSis(sis.size());
            x.setAbiertos(abiertos.size());
            x.setCerrados(cerrados.size());
            x.setActuaciones(actuaciones);
            x.setGestion(gestion.size());
            x.setRecuperado(recuperado);
            return x;
        }
    }

    /** Datos del reporte mensual (mes «2026-11»): cifras frente al mes anterior, seis meses, en gestión al cierre y tablas cortas. */
    @Transactional(readOnly = true)
    public Mensual mensual(UsuarioSesion u, YearMonth m, String proceso) {
        Ctx c = new Ctx(u);
        List<ExpedienteFila> base = c.de(proceso);
        List<TramiteFila> tramites = sissol.visibles(u);
        List<Object[]> actu = historial.actuaciones(HistorialServicio.ACTUACIONES);
        DatosMes d = new DatosMes(c, base, tramites, actu, m);
        Mensual r = new Mensual();
        r.setMes(m.toString());
        r.setEnCurso(m.equals(YearMonth.now()));
        r.setProceso(Textos.vacio(proceso) ? "Todos los procesos jurídicos" : catalogo.proceso(proceso).getNombre());
        r.setActual(d.cifras());
        r.setAnterior(new DatosMes(c, base, tramites, actu, m.minusMonths(1)).cifras());
        for (int i = 5; i >= 0; i--) {
            YearMonth k = m.minusMonths(i);
            DatosMes x = i == 0 ? d : new DatosMes(c, base, tramites, actu, k);
            Serie s = new Serie();
            s.setMes(k.toString());
            s.setAbiertos(x.abiertos.size());
            s.setSis(x.sis.size());
            s.setActuaciones(x.actuaciones);
            r.getSeries().add(s);
        }
        LocalDate ini = m.atDay(1);
        r.setPorGrupo(!Textos.vacio(proceso));
        r.setPorProceso(barras(d.gestion, ini, e -> {
            List<String> ruta = c.ruta(e);
            if (Textos.vacio(proceso)) {
                return catalogo.proceso(e.getProcesoId()).getNombre();
            }
            return ruta.size() > 1 ? ruta.get(1).replaceFirst("^[0-9.]+\\s*", "") : "Sin grupo";
        }));
        r.setPorResponsable(barras(d.gestion, ini, e -> c.nombre(e.getResponsableId())));
        d.sis.stream().limit(MAX_MENSUAL).forEach(t -> r.getTramites().add(mapa("numero", t.getNumeroTramite(), "fecha", t.getFechaIngreso().toLocalDate(),
                "solicitante", n(t.getSolicitante()), "asunto", n(t.getAsunto()), "vinculacion", t.getVinculacion(),
                "expediente", t.getExpedientes().isEmpty() ? null : t.getExpedientes().get(0))));
        d.abiertos.stream().limit(MAX_MENSUAL).forEach(e -> r.getAbiertos().add(mapa("codigo", e.getCodigo(), "fecha", e.getFechaApertura(), "procesoId", e.getProcesoId(),
                "asunto", e.getAsunto(), "origen", origenCorto(e), "responsable", c.nombre(e.getResponsableId()))));
        d.cerrados.stream().limit(MAX_MENSUAL).forEach(e -> {
            Expediente ex = c.exp.get(e.getId());
            r.getCerrados().add(mapa("codigo", e.getCodigo(), "fecha", e.getFechaCierre(), "asunto", e.getAsunto(), "estado", e.getEstado(),
                    "resultado", n(e.getResultado()), "recuperado", ex == null ? null : ex.getValorRecuperado()));
        });
        Map<Long, String> codigoDe = base.stream().collect(Collectors.toMap(ExpedienteFila::getId, ExpedienteFila::getCodigo));
        LocalDate hoy = LocalDate.now();
        r.setPlazosTotal(d.plazos.size());
        r.setPlazosCumplidos(d.plazos.stream().filter(Actividad::estaCumplida).count());
        r.setPlazosVencidos(d.plazos.stream().filter(a -> !a.estaCumplida() && a.getFechaLimite().isBefore(hoy)).count());
        d.plazos.stream().limit(MAX_MENSUAL).forEach(a -> r.getPlazos().add(mapa("fecha", a.getFechaLimite(), "hora", a.getHora(), "descripcion", a.getDescripcion(),
                "tipo", a.getTipo(), "codigo", codigoDe.get(a.getExpedienteId()), "responsable", c.nombre(a.getResponsableId()),
                "cumplida", a.estaCumplida(), "fechaCumplida", a.getFechaCumplida(), "vencida", !a.estaCumplida() && a.getFechaLimite().isBefore(hoy))));
        Map<Long, ExpedienteFila> porId = base.stream().collect(Collectors.toMap(ExpedienteFila::getId, Function.identity()));
        d.pagos.forEach(p -> {
            ExpedienteFila e = porId.get(p.getExpedienteId());
            String[] pp = partesPago(p.getDescripcion());
            r.getPagos().add(mapa("fecha", p.getFecha(), "codigo", e.getCodigo(), "asunto", e.getAsunto(),
                    "respaldo", String.join(" · ", Arrays.stream(pp).filter(x -> !x.isEmpty()).toArray(String[]::new)), "monto", p.getMonto()));
        });
        r.setHayFiscalia(base.stream().anyMatch(e -> FISCALIA.equals(e.getProcesoId())));
        Reparacion rep = reparacion(c);
        r.setSaldoFiscalia(rep.getSaldo());
        r.setProcesosFiscalia(rep.getFilas().size());
        return r;
    }

    private static List<Barra> barras(List<ExpedienteFila> l, LocalDate ini, Function<ExpedienteFila, String> clave) {
        Map<String, Barra> m = new LinkedHashMap<>();
        for (ExpedienteFila e : l) {
            Barra b = m.computeIfAbsent(clave.apply(e), k -> {
                Barra x = new Barra();
                x.setL(k);
                return x;
            });
            if (!e.getFechaApertura().isBefore(ini)) {
                b.setA(b.getA() + 1);
            } else {
                b.setB(b.getB() + 1);
            }
        }
        return m.values().stream().sorted(Comparator.comparingLong((Barra b) -> b.getA() + b.getB()).reversed()).collect(Collectors.toList());
    }

    private static String origenCorto(ExpedienteFila e) {
        String s = (e.getTramites().isEmpty() ? "" : "Trámite sissol") + (!e.getTramites().isEmpty() && e.getNumExternos() > 0 ? " y " : "")
                + (e.getNumExternos() > 0 ? "Documento externo" : "");
        return s.isEmpty() ? "Registro manual" : s;
    }

    private static Map<String, Object> mapa(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            m.put((String) kv[i], kv[i + 1]);
        }
        return m;
    }
}
