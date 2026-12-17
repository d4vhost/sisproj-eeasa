package ec.com.eeasa.sisproj.actividades.servicio;

import ec.com.eeasa.sisproj.actividades.modelo.Actividad;
import ec.com.eeasa.sisproj.actividades.modelo.Recordatorio;
import ec.com.eeasa.sisproj.actividades.repositorio.ActividadRepositorio;
import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.documentos.modelo.Archivo;
import ec.com.eeasa.sisproj.documentos.servicio.ArchivoServicio;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteAcceso;
import ec.com.eeasa.sisproj.historial.HistorialServicio;
import ec.com.eeasa.sisproj.notificaciones.servicio.NotificacionServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/** Plazos y actividades de los expedientes, agenda personal y «Requiere atención». */
@Service
@RequiredArgsConstructor
public class ActividadServicio {

    private static final DateTimeFormatter FD = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final ActividadRepositorio actividades;
    private final ExpedienteRepositorio expedientes;
    private final ExpedienteAcceso acceso;
    private final HistorialServicio historial;
    private final NotificacionServicio notificaciones;
    private final UsuarioRepositorio usuarios;
    private final ArchivoServicio archivos;
    private final AuditoriaServicio auditoria;

    @Data
    public static class Solicitud {
        private String tipo;
        private String descripcion;
        private LocalDate fechaLimite;
        private String hora;
        private String lugar;
        private String computo;
        private Long responsableId;
        /** null = los días de aviso por defecto de las preferencias del responsable. */
        private List<Integer> recordatorios;
    }

    @Data
    public static class Cumplimiento {
        private LocalDate fecha;
        private String medio;
        private String observacion;
    }

    // ------------------------------------------------------------------ consultas

    @Transactional(readOnly = true)
    public List<ActividadDto> deExpediente(Long expedienteId, String codigo) {
        LocalDate hoy = LocalDate.now();
        return actividades.findByExpedienteIdOrderByFechaLimiteAscHoraAsc(expedienteId).stream()
                .map(a -> conExpediente(ActividadDto.de(a, hoy), codigo, null, null)).collect(Collectors.toList());
    }

    /** Agenda: las actividades de las que la persona es responsable (estado: todas · pendientes · proximas · vencidas · cumplidas). */
    @Transactional(readOnly = true)
    public List<ActividadDto> agenda(UsuarioSesion u, LocalDate desde, LocalDate hasta, String estado) {
        LocalDate hoy = LocalDate.now();
        LocalDate d = desde == null ? hoy.minusYears(1) : desde;
        LocalDate h = hasta == null ? hoy.plusYears(1) : hasta;
        List<ActividadDto> l = actividades.entre(d, h).stream().filter(a -> u.getId().equals(a.getResponsableId()))
                .map(a -> ActividadDto.de(a, hoy)).filter(a -> filtroEstado(a, estado)).collect(Collectors.toList());
        return completar(l);
    }

    /** Todas las actividades sin cumplir del último año y el próximo (vista previa del correo en Configuración de alertas). */
    @Transactional(readOnly = true)
    public List<ActividadDto> pendientesTodas() {
        LocalDate hoy = LocalDate.now();
        List<ActividadDto> l = actividades.entre(hoy.minusYears(1), hoy.plusYears(1)).stream()
                .map(a -> ActividadDto.de(a, hoy)).filter(a -> !"CUMPLIDA".equals(a.getEstado())).collect(Collectors.toList());
        return completar(l);
    }

    /** Las actividades dadas, con los datos de su expediente (código, asunto), para los avisos por correo de las 07:30. */
    @Transactional(readOnly = true)
    public List<ActividadDto> paraAvisos(List<Actividad> l) {
        LocalDate hoy = LocalDate.now();
        return completar(l.stream().map(a -> ActividadDto.de(a, hoy)).collect(Collectors.toList()));
    }

    /** Pendientes › «Requiere atención»: vencidas, de hoy y de los próximos 7 días, de los expedientes de la persona. */
    @Transactional(readOnly = true)
    public Pagina<ActividadDto> atencion(UsuarioSesion u, int pagina, int tamano) {
        LocalDate hoy = LocalDate.now();
        Set<Long> mios = expedientesVisibles(u);
        List<ActividadDto> l = actividades.pendientesHasta(hoy.plusDays(7)).stream().filter(a -> mios.contains(a.getExpedienteId()))
                .map(a -> ActividadDto.de(a, hoy)).collect(Collectors.toList());
        return Pagina.deLista(completar(l), pagina, tamano);
    }

    /** Actividades propias pendientes que vencen hoy o ya vencieron (número del menú Agenda). */
    @Transactional(readOnly = true)
    public long contarVencidas(UsuarioSesion u) {
        return actividades.pendientesHasta(LocalDate.now()).stream().filter(a -> u.getId().equals(a.getResponsableId())).count();
    }

    @Transactional(readOnly = true)
    public long contarAtencion(UsuarioSesion u) {
        Set<Long> mios = expedientesVisibles(u);
        return actividades.pendientesHasta(LocalDate.now().plusDays(7)).stream().filter(a -> mios.contains(a.getExpedienteId())).count();
    }

    @Transactional(readOnly = true)
    public ActividadDto detalle(UsuarioSesion u, Long id) {
        Actividad a = porId(id);
        Expediente e = expedientes.findById(a.getExpedienteId()).orElseThrow(() -> NegocioException.noEncontrado("El expediente no existe"));
        if (!acceso.puedeVer(u, e) && !u.getId().equals(a.getResponsableId())) {
            throw NegocioException.prohibido("La actividad pertenece a un expediente de otra persona");
        }
        return conExpediente(ActividadDto.de(a, LocalDate.now()), e.getCodigo(), e.getAsunto(), e.getProcesoId());
    }

    // ------------------------------------------------------------------ cambios

    @Transactional
    public ActividadDto programar(UsuarioSesion u, String codigo, Solicitud s) {
        Expediente e = acceso.paraEditar(u, codigo);
        validar(s);
        Actividad a = new Actividad();
        a.setExpedienteId(e.getId());
        aplicar(a, s);
        a.setResponsableId(s.getResponsableId() != null ? s.getResponsableId() : e.getResponsableId());
        a.setEstado(Actividad.PENDIENTE);
        a.setComputo(Textos.vacio(s.getComputo()) ? "Fecha expresa" : s.getComputo().trim());
        a.setCreadoPor(u.getUsuario());
        List<Integer> rec = s.getRecordatorios() != null ? s.getRecordatorios() : notificaciones.preferencias(a.getResponsableId()).getDiasRecordatorio();
        recordatorios(a, rec);
        actividades.save(a);
        historial.registrar(e.getId(), "aud", "Actividad programada", a.getDescripcion(),
                a.getTipo() + " · vence el " + a.getFechaLimite().format(FD) + (a.getHora() != null ? " " + a.getHora() : "") + ".", u.getId());
        if (!u.getId().equals(a.getResponsableId())) {
            notificaciones.crear(a.getResponsableId(), "asig", "Nueva actividad asignada", a.getDescripcion() + " · " + e.getCodigo() + " · vence el "
                    + a.getFechaLimite().format(FD) + ".", "act", String.valueOf(a.getId()));
        }
        tocar(e, u);
        return conExpediente(ActividadDto.de(a, LocalDate.now()), e.getCodigo(), e.getAsunto(), e.getProcesoId());
    }

    @Transactional
    public ActividadDto editar(UsuarioSesion u, Long id, Solicitud s) {
        Actividad a = porId(id);
        Expediente e = editable(u, a);
        validar(s);
        LocalDate antes = a.getFechaLimite();
        aplicar(a, s);
        if (s.getComputo() != null) {
            a.setComputo(s.getComputo());
        }
        if (s.getRecordatorios() != null) {
            recordatorios(a, s.getRecordatorios());
        }
        if (!antes.equals(a.getFechaLimite())) {
            a.getRecordatorios().forEach(r -> r.setEnviado(false));
            historial.registrar(e.getId(), "aud", "Actividad reprogramada", a.getDescripcion(),
                    "Fecha límite: del " + antes.format(FD) + " al " + a.getFechaLimite().format(FD) + ".", u.getId());
        }
        tocar(e, u);
        return conExpediente(ActividadDto.de(a, LocalDate.now()), e.getCodigo(), e.getAsunto(), e.getProcesoId());
    }

    @Transactional
    public void cambiarResponsable(UsuarioSesion u, Long id, Long responsableId) {
        Actividad a = porId(id);
        Expediente e = editable(u, a);
        Usuario r = usuarios.findById(responsableId).filter(x -> Boolean.TRUE.equals(x.getActivo()))
                .orElseThrow(() -> NegocioException.invalido("El responsable no existe o está inactivo"));
        a.setResponsableId(r.getId());
        historial.registrar(e.getId(), "aud", "Responsable de actividad cambiado", a.getDescripcion(), "Nuevo responsable: " + r.getCorto() + ".", u.getId());
        if (!u.getId().equals(r.getId())) {
            notificaciones.crear(r.getId(), "asig", "Actividad asignada", a.getDescripcion() + " · " + e.getCodigo() + ".", "act", String.valueOf(a.getId()));
        }
    }

    @Transactional
    public ActividadDto cumplir(UsuarioSesion u, Long id, Cumplimiento c, MultipartFile comprobante) {
        Actividad a = porId(id);
        Expediente e = editable(u, a);
        a.setEstado(Actividad.CUMPLIDA);
        a.setFechaCumplida(c.getFecha() == null ? LocalDate.now() : c.getFecha());
        a.setMedioCumplimiento(Textos.recortar(c.getMedio()));
        a.setObservacion(Textos.recortar(c.getObservacion()));
        if (comprobante != null && !comprobante.isEmpty()) {
            Archivo ar = archivos.guardar(comprobante, u.getUsuario());
            a.setComprobanteId(ar.getId());
        }
        historial.registrar(e.getId(), "act", "Actividad cumplida", a.getDescripcion(),
                "Cumplida el " + a.getFechaCumplida().format(FD) + (a.getMedioCumplimiento() != null ? " · " + a.getMedioCumplimiento() : "")
                        + (a.getObservacion() != null ? ". " + a.getObservacion() : "."), u.getId(), null, null, "Completado", null);
        tocar(e, u);
        auditoria.registrar("Cumplir actividad", e.getCodigo(), a.getDescripcion(), "Exitoso");
        return conExpediente(ActividadDto.de(a, LocalDate.now()), e.getCodigo(), e.getAsunto(), e.getProcesoId());
    }

    /** Deshace el cumplimiento (vuelve a pendiente). */
    @Transactional
    public void reabrir(UsuarioSesion u, Long id) {
        Actividad a = porId(id);
        Expediente e = editable(u, a);
        a.setEstado(Actividad.PENDIENTE);
        a.setFechaCumplida(null);
        a.setMedioCumplimiento(null);
        historial.registrar(e.getId(), "aud", "Actividad marcada como no cumplida", a.getDescripcion(), "Vuelve a estar pendiente.", u.getId());
    }

    @Transactional
    public void eliminar(UsuarioSesion u, Long id) {
        Actividad a = porId(id);
        Expediente e = editable(u, a);
        historial.registrar(e.getId(), "aud", "Actividad eliminada", a.getDescripcion(), "Fecha límite que tenía: " + a.getFechaLimite().format(FD) + ".", u.getId());
        actividades.delete(a);
        auditoria.registrar("Eliminar actividad", e.getCodigo(), a.getDescripcion(), "Exitoso");
    }

    // ------------------------------------------------------------------ ayudas

    private Actividad porId(Long id) {
        return actividades.findById(id).orElseThrow(() -> NegocioException.noEncontrado("La actividad no existe"));
    }

    private Expediente editable(UsuarioSesion u, Actividad a) {
        Expediente e = expedientes.findById(a.getExpedienteId()).orElseThrow(() -> NegocioException.noEncontrado("El expediente no existe"));
        if (!acceso.puedeEditar(u, e) && !u.getId().equals(a.getResponsableId())) {
            throw NegocioException.prohibido("Solo el responsable, sus colaboradores o la coordinación pueden cambiar esta actividad");
        }
        if (e.estaCerrado()) {
            throw NegocioException.conflicto("El expediente está archivado");
        }
        return e;
    }

    private static void validar(Solicitud s) {
        if (Textos.vacio(s.getDescripcion())) {
            throw NegocioException.invalido("Ingrese la descripción de la actividad");
        }
        if (s.getFechaLimite() == null) {
            throw NegocioException.invalido("Ingrese la fecha límite");
        }
        if (s.getHora() != null && !s.getHora().isEmpty() && !s.getHora().matches("([01]\\d|2[0-3]):[0-5]\\d")) {
            throw NegocioException.invalido("Hora no válida");
        }
    }

    private static void aplicar(Actividad a, Solicitud s) {
        a.setTipo(Textos.vacio(s.getTipo()) ? "Entrega de escrito" : s.getTipo().trim());
        a.setDescripcion(s.getDescripcion().trim());
        a.setFechaLimite(s.getFechaLimite());
        a.setHora(Textos.recortar(s.getHora()));
        a.setLugar(Textos.recortar(s.getLugar()));
    }

    private static void recordatorios(Actividad a, List<Integer> dias) {
        a.getRecordatorios().clear();
        new TreeSet<>(dias == null ? Collections.<Integer>emptyList() : dias).descendingSet().stream().filter(d -> d != null && d > 0 && d <= 60)
                .forEach(d -> a.getRecordatorios().add(new Recordatorio(d, false)));
    }

    private void tocar(Expediente e, UsuarioSesion u) {
        e.setModificadoPor(u.getUsuario());
        e.setFechaModificacion(java.time.LocalDateTime.now());
    }

    private static boolean filtroEstado(ActividadDto a, String estado) {
        if (Textos.vacio(estado) || "todas".equals(estado)) {
            return true;
        }
        switch (estado) {
            case "pendientes": return "pendiente".equals(a.getSituacion()) || "hoy".equals(a.getSituacion());
            case "proximas": return "proxima".equals(a.getSituacion()) || "hoy".equals(a.getSituacion());
            case "vencidas": return "vencida".equals(a.getSituacion());
            case "cumplidas": return "cumplida".equals(a.getSituacion());
            default: return true;
        }
    }

    /**
     * Expedientes abiertos de la persona (a cargo o como colaboradora); el administrador, todos. Como el prototipo: «cada usuario
     * ve solo lo suyo» en Pendientes, aunque coordine (la coordinadora abre los demás desde la búsqueda o un enlace).
     */
    private Set<Long> expedientesVisibles(UsuarioSesion u) {
        boolean todo = u.esAdministrador();
        return expedientes.findAll().stream().filter(e -> !e.estaCerrado()
                && (todo || u.getId().equals(e.getResponsableId()) || e.getColaboradores().contains(u.getId()))).map(Expediente::getId).collect(Collectors.toSet());
    }

    private List<ActividadDto> completar(List<ActividadDto> l) {
        Set<Long> ids = l.stream().map(ActividadDto::getExpedienteId).collect(Collectors.toSet());
        Map<Long, Expediente> m = expedientes.findAllById(ids).stream().collect(Collectors.toMap(Expediente::getId, x -> x));
        for (ActividadDto a : l) {
            Expediente e = m.get(a.getExpedienteId());
            if (e != null) {
                conExpediente(a, e.getCodigo(), e.getAsunto(), e.getProcesoId());
                a.setAnte(ante(e));
            }
        }
        l.sort(Comparator.comparing(ActividadDto::getFechaLimite).thenComparing(a -> a.getHora() == null ? "99" : a.getHora()));
        return l;
    }

    /** Ante quién se cumple: la unidad judicial, la fiscalía, la autoridad administrativa o el área requirente del expediente. */
    private static String ante(Expediente e) {
        for (String k : new String[] {"unidad", "fiscalia", "autoridad", "area"}) {
            Object v = e.getDatos().get(k);
            if (v != null && !Textos.vacio(v.toString())) {
                return v.toString();
            }
        }
        return null;
    }

    private static ActividadDto conExpediente(ActividadDto a, String codigo, String asunto, String proceso) {
        a.setExpediente(codigo);
        if (asunto != null) {
            a.setAsuntoExpediente(asunto);
        }
        if (proceso != null) {
            a.setProcesoId(proceso);
        }
        return a;
    }
}
