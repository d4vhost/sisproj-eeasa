package ec.com.eeasa.sisproj.notificaciones.servicio;

import ec.com.eeasa.sisproj.actividades.servicio.ActividadDto;
import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.Proceso;
import ec.com.eeasa.sisproj.catalogo.modelo.Subproceso;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.util.Fechas;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.documentos.modelo.Documento;
import ec.com.eeasa.sisproj.documentos.repositorio.DocumentoRepositorio;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteConsulta;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteFila;
import ec.com.eeasa.sisproj.externos.servicio.ExternoDto;
import ec.com.eeasa.sisproj.externos.servicio.ExternoServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import ec.com.eeasa.sisproj.sissol.servicio.TramiteFila;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Contenido de los correos automáticos de cada aviso (rec · hoy · venc · sis · ext · pend · asig · doc), armado con datos de la
 * propia cuenta. Notificaciones › Preferencias lo muestra como vista previa; el envío por correo usará este mismo contenido.
 */
@Service
@RequiredArgsConstructor
public class VistaCorreo {

    public static final String REMITENTE_DEF = "sisproj-noreply@eeasa.com.ec";
    private static final Pattern CORREO = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final UsuarioRepositorio usuarios;
    private final NotificacionServicio notificaciones;
    private final ActividadServicio actividades;
    private final SissolServicio sissol;
    private final ExternoServicio externos;
    private final ExpedienteConsulta consulta;
    private final DocumentoRepositorio documentos;
    private final CatalogoServicio catalogo;

    /** Una fila de la ficha del correo: valor en negrilla o en rojo, texto que sigue y líneas debajo. */
    @Data
    public static class Fila {
        private String k;
        private String v;
        private boolean negrita;
        private boolean rojo;
        private String resto;
        private List<String> lineas = new ArrayList<>();

        static Fila de(String k, String v) {
            Fila f = new Fila();
            f.k = k;
            f.v = v;
            return f;
        }

        Fila b() {
            negrita = true;
            return this;
        }
    }

    @Data
    public static class Opcion {
        private Long id;
        private LocalDate fecha;
        private String descripcion;
    }

    @Data
    public static class Correo {
        private String aviso;
        private String de;
        private List<String> para = new ArrayList<>();
        private String cc;
        private String asunto;
        /** Franja bajo el encabezado («Faltan 3 días para el vencimiento»). */
        private String titulo;
        private boolean urgente;
        private String saludo;
        private String intro;
        private List<Fila> filas = new ArrayList<>();
        private String cierre;
        private String boton;
        /** Pie de la vista previa: cuándo se envía. */
        private String envio;
        /** Sin datos para el ejemplo: el mensaje que se muestra en su lugar. */
        private String vacio;
        /** Avisos de actividades: las pendientes de la cuenta para elegir el ejemplo, y la elegida. */
        private List<Opcion> actividades = new ArrayList<>();
        private Long actividadId;
        private Integer dias;
    }

    public static boolean correoValido(String s) {
        return s != null && CORREO.matcher(s.trim()).matches();
    }

    @Transactional(readOnly = true)
    public Correo previa(UsuarioSesion u, String aviso, Long actividadId, Integer dias) {
        Usuario yo = usuarios.findById(u.getId()).orElseThrow(IllegalStateException::new);
        Correo c = new Correo();
        c.setAviso(aviso);
        c.setDe("SISPROJ · EEASA <" + catalogo.parametro("correo.remitente", REMITENTE_DEF) + ">");
        c.setPara(destinos(yo));
        c.setSaludo("Estimada/o " + (Textos.vacio(yo.getTitulo()) ? "" : yo.getTitulo() + " ")
                + Arrays.stream(yo.getNombre().trim().split("\\s+")).limit(2).collect(Collectors.joining(" ")) + ":");
        c.setEnvio("Mensaje automático · no responder");
        switch (aviso == null ? "rec" : aviso) {
            case "hoy": actividad(c, u, yo, actividadId, 0); break;
            case "venc": actividad(c, u, yo, actividadId, -1); break;
            case "sis": tramite(c, u); break;
            case "ext": externo(c, u); break;
            case "pend": pendientes(c, u); break;
            case "asig": asignacion(c, u, yo); break;
            case "doc": documento(c, u); break;
            default: actividad(c, u, yo, actividadId, dias == null || dias < 1 ? 3 : dias); break;
        }
        return c;
    }

    /** A dónde llegan los correos de la cuenta: institucional, personal o ambos (sin uno válido, al institucional). */
    public List<String> destinos(Usuario yo) {
        NotificacionServicio.PreferenciasDto p = notificaciones.preferencias(yo.getId());
        List<String> l = new ArrayList<>();
        if (p.isCorreoInstitucional() && !Textos.vacio(yo.getCorreo())) {
            l.add(yo.getNombre() + " <" + yo.getCorreo().trim() + ">");
        }
        if (p.isCorreoPersonal() && correoValido(yo.getCorreoPersonal())) {
            l.add(yo.getNombre() + " <" + yo.getCorreoPersonal().trim() + ">");
        }
        if (l.isEmpty() && !Textos.vacio(yo.getCorreo())) {
            l.add(yo.getNombre() + " <" + yo.getCorreo().trim() + ">");
        }
        return l;
    }

    private Optional<Usuario> coordinador() {
        return usuarios.findByActivoOrderByNombre(true).stream().filter(x -> Boolean.TRUE.equals(x.getCoordinador())).findFirst();
    }

    /** n &gt; 0: recordatorio n días antes · 0: vence hoy · −1: vencida sin cumplimiento. */
    private void actividad(Correo c, UsuarioSesion u, Usuario yo, Long actividadId, int n) {
        actividad(c, yo, ordenar(actividades.agenda(u, null, null, "todas")), actividadId, n);
    }

    private static List<ActividadDto> ordenar(List<ActividadDto> l) {
        return l.stream().filter(a -> !"CUMPLIDA".equals(a.getEstado()))
                .sorted(Comparator.comparing(ActividadDto::getFechaLimite).thenComparing(a -> a.getHora() == null ? "99" : a.getHora()))
                .collect(Collectors.toList());
    }

    /**
     * Administración › Configuración de alertas: el correo de una regla para cualquier actividad pendiente (no solo las propias),
     * dirigido a su responsable. n &gt; 0: n días antes · 0: vence hoy · −1: vencida.
     */
    @Transactional(readOnly = true)
    public Correo previaRegla(Long actividadId, int n) {
        List<ActividadDto> l = ordenar(actividades.pendientesTodas());
        Correo c = new Correo();
        c.setAviso(n < 0 ? "venc" : n == 0 ? "hoy" : "rec");
        c.setDe("SISPROJ · EEASA <" + catalogo.parametro("correo.remitente", REMITENTE_DEF) + ">");
        c.setEnvio("Mensaje automático · no responder");
        LocalDate hoy = LocalDate.now();
        Optional<ActividadDto> a = l.stream().filter(x -> x.getId().equals(actividadId)).findFirst();
        if (!a.isPresent()) {
            a = l.stream().filter(x -> x.getFechaLimite().isAfter(hoy)).findFirst();
        }
        if (!a.isPresent() && !l.isEmpty()) {
            a = Optional.of(l.get(0));
        }
        Usuario resp = a.flatMap(x -> x.getResponsableId() == null ? Optional.<Usuario>empty() : usuarios.findById(x.getResponsableId())).orElse(null);
        if (resp != null) {
            c.setPara(destinos(resp));
            c.setSaludo("Estimada/o " + (Textos.vacio(resp.getTitulo()) ? "" : resp.getTitulo() + " ")
                    + Arrays.stream(resp.getNombre().trim().split("\\s+")).limit(2).collect(Collectors.joining(" ")) + ":");
        } else {
            c.setSaludo("Estimada/o:");
        }
        actividad(c, resp, l, a.map(ActividadDto::getId).orElse(null), n);
        return c;
    }

    /**
     * El correo automático de una actividad para su responsable (tarea de las 07:30): n &gt; 0 recordatorio n días antes · 0 vence hoy
     * · −1 vencida (con el Asesor Jurídico en copia si el responsable no lo es).
     */
    @Transactional(readOnly = true)
    public Correo deActividad(ActividadDto a, Usuario resp, int n) {
        Correo c = new Correo();
        c.setAviso(n < 0 ? "venc" : n == 0 ? "hoy" : "rec");
        c.setDe("SISPROJ · EEASA <" + catalogo.parametro("correo.remitente", REMITENTE_DEF) + ">");
        c.setPara(destinos(resp));
        c.setSaludo(saludo(resp));
        actividad(c, resp, java.util.Collections.singletonList(a), a.getId(), n);
        c.getActividades().clear();
        c.setEnvio(null);
        return c;
    }

    /** «Estimada/o Ab. Ana Patricia:». */
    public static String saludo(Usuario u) {
        return "Estimada/o " + (Textos.vacio(u.getTitulo()) ? "" : u.getTitulo() + " ")
                + Arrays.stream(u.getNombre().trim().split("\\s+")).limit(2).collect(Collectors.joining(" ")) + ":";
    }

    /** El Asesor Jurídico (coordinador) activo, si hay. */
    public Optional<Usuario> asesorJuridico() {
        return coordinador();
    }

    private void actividad(Correo c, Usuario yo, List<ActividadDto> l, Long actividadId, int n) {
        for (ActividadDto a : l) {
            Opcion o = new Opcion();
            o.setId(a.getId());
            o.setFecha(a.getFechaLimite());
            o.setDescripcion(a.getDescripcion());
            c.getActividades().add(o);
        }
        if (l.isEmpty()) {
            c.setVacio("Sin actividades pendientes");
            return;
        }
        LocalDate hoy = LocalDate.now();
        ActividadDto a = l.stream().filter(x -> x.getId().equals(actividadId)).findFirst()
                .orElseGet(() -> l.stream().filter(x -> x.getFechaLimite().isAfter(hoy)).findFirst().orElse(l.get(0)));
        c.setActividadId(a.getId());
        c.setDias(n > 0 ? n : null);
        boolean urg = n <= 0;
        c.setUrgente(urg);
        c.setTitulo(n < 0 ? "Actividad vencida sin cumplimiento" : n == 0 ? "La actividad vence hoy" : (n == 1 ? "Falta " : "Faltan ") + Fechas.pl(n, "día", "días") + " para el vencimiento");
        if (n < 0 && (yo == null || !Boolean.TRUE.equals(yo.getCoordinador()))) {
            coordinador().ifPresent(x -> c.setCc(x.getNombre()));
        }
        c.setAsunto((n < 0 ? "[VENCIDA] " : "[Recordatorio] ") + a.getDescripcion() + " · " + a.getExpediente());
        c.setIntro(n < 0 ? "La siguiente actividad superó su fecha límite y aún no registra cumplimiento:"
                : n == 0 ? "La siguiente actividad vence hoy:" : "Le recordamos que tiene la siguiente actividad próxima a vencer:");
        c.getFilas().add(Fila.de("Expediente", a.getExpediente()).b());
        c.getFilas().add(Fila.de("Asunto", corta(a.getAsuntoExpediente(), 70)));
        Fila act = Fila.de("Actividad", a.getDescripcion()).b();
        act.setResto(" (" + a.getTipo() + ")");
        c.getFilas().add(act);
        Fila f = Fila.de("Fecha límite", Fechas.fdl(a.getFechaLimite()) + (Textos.vacio(a.getHora()) ? "" : ", " + a.getHora())).b();
        f.setRojo(urg);
        c.getFilas().add(f);
        if (!Textos.vacio(a.getComputo())) {
            c.getFilas().add(Fila.de("Cómputo", a.getComputo()));
        }
        if (!Textos.vacio(a.getLugar())) {
            c.getFilas().add(Fila.de("Lugar", a.getLugar()));
        }
        c.setCierre("Una vez cumplida, regístrela en el SISPROJ para cancelar los siguientes avisos.");
        c.setBoton("Abrir expediente");
        LocalDate envio = a.getFechaLimite().plusDays(n > 0 ? -n : n < 0 ? 1 : 0);
        c.setEnvio("Se envía el " + Fechas.fdl(envio) + " · " + (n < 0 ? "08:00" : catalogo.parametro("alertas.hora_envio", "07:30")) + " h");
    }

    private void tramite(Correo c, UsuarioSesion u) {
        List<TramiteFila> l = sissol.porVincular(u, "");
        if (l.isEmpty()) {
            c.setVacio("Sin trámites por vincular en la Bandeja sissol");
            return;
        }
        TramiteFila x = l.get(0);
        c.setAsunto("[sissol] Nuevo trámite " + x.getNumeroTramite() + " · " + corta(x.getAsunto(), 60));
        c.setTitulo("Nuevo trámite sissol");
        c.setIntro("Llegó un trámite nuevo a su Bandeja sissol:");
        c.getFilas().add(Fila.de("Trámite", x.getNumeroTramite()).b());
        c.getFilas().add(Fila.de("N. Oficio", Textos.vacio(x.getNumeroOficio()) ? "Sin N. Oficio" : x.getNumeroOficio()));
        c.getFilas().add(Fila.de("Fecha", Fechas.fdt(x.getFechaIngreso())));
        c.getFilas().add(Fila.de("Solicitante – Nombre", Textos.vacio(x.getSolicitante()) ? "—" : x.getSolicitante()));
        c.getFilas().add(Fila.de("Asunto", corta(x.getAsunto(), 110)));
        c.getFilas().add(Fila.de("Adjuntos", Fechas.pl(x.getNumAdjuntos(), "documento", "documentos")));
        c.setCierre("Créelo o vincúlelo a un expediente desde «Crear o vincular expediente».");
        c.setBoton("Abrir la Bandeja sissol");
    }

    private void externo(Correo c, UsuarioSesion u) {
        List<ExternoDto> l = externos.porVincular("");
        if (l.isEmpty()) {
            c.setVacio("Sin documentos por vincular en la Bandeja externa");
            return;
        }
        ExternoDto x = l.stream().filter(d -> u.getId().equals(d.getRegistradoPor())).findFirst().orElse(l.get(0));
        c.setAsunto("[Bandeja externa] " + corta(x.getAsunto(), 70));
        c.setTitulo("Nuevo documento externo");
        c.setIntro("Se registró un documento externo que aún no está vinculado a un expediente:");
        c.getFilas().add(Fila.de("Nº de oficio", Textos.vacio(x.getNumOficio()) ? "—" : x.getNumOficio()).b());
        Fila r = Fila.de("Remitente · Correo", x.getRemitente()).b();
        r.getLineas().add(Textos.vacio(x.getCorreoRemitente()) ? "Sin correo" : x.getCorreoRemitente());
        c.getFilas().add(r);
        c.getFilas().add(Fila.de("Asunto del correo", x.getAsunto()));
        c.getFilas().add(Fila.de("Fecha de recepción", Fechas.fdt(x.getFechaRecepcion())));
        Fila adj = Fila.de("Adjuntos", x.getAdjuntos().isEmpty() ? "—" : x.getAdjuntos().get(0).getNombre());
        x.getAdjuntos().stream().skip(1).forEach(a -> adj.getLineas().add(a.getNombre()));
        c.getFilas().add(adj);
        c.setCierre("Créelo o vincúlelo a un expediente desde «Crear o vincular expediente».");
        c.setBoton("Abrir la Bandeja externa");
    }

    private void pendientes(Correo c, UsuarioSesion u) {
        int dias = diasSinVincular();
        LocalDateTime limite = LocalDate.now().minusDays(dias).atStartOfDay();
        List<LocalDateTime> s = sissol.porVincular(u, "").stream().map(TramiteFila::getFechaIngreso)
                .filter(Objects::nonNull).filter(f -> f.isBefore(limite)).collect(Collectors.toList());
        List<LocalDateTime> e = externos.porVincular("").stream().map(ExternoDto::getFechaRecepcion)
                .filter(Objects::nonNull).filter(f -> f.isBefore(limite)).collect(Collectors.toList());
        c.setAsunto("[Pendientes] " + Fechas.pl(s.size() + e.size(), "registro", "registros") + " sin vincular por más de " + Fechas.pl(dias, "día", "días"));
        c.setTitulo("Pendientes de vincular");
        c.setIntro("Tiene trámites y documentos que llevan más de " + Fechas.pl(dias, "día", "días") + " sin vincular:");
        c.getFilas().add(Fila.de("Bandeja sissol", Fechas.pl(s.size(), "trámite", "trámites")).b());
        c.getFilas().add(Fila.de("Bandeja externa", Fechas.pl(e.size(), "documento", "documentos")).b());
        s.addAll(e);
        s.stream().min(Comparator.naturalOrder()).ifPresent(v ->
                c.getFilas().add(Fila.de("El más antiguo", Fechas.fd(v.toLocalDate()) + " · " + Fechas.rel(v.toLocalDate()))));
        c.setCierre("Créelos o vincúlelos a un expediente, o descártelos si no requieren seguimiento.");
        c.setBoton("Revisar pendientes");
    }

    public int diasSinVincular() {
        try {
            return Math.max(1, Integer.parseInt(catalogo.parametro("alertas.dias_sin_vincular", "3").trim()));
        } catch (NumberFormatException ex) {
            return 3;
        }
    }

    private void asignacion(Correo c, UsuarioSesion u, Usuario yo) {
        List<ExpedienteFila> l = consulta.filas(u, false);
        Optional<ExpedienteFila> o = l.stream().filter(x -> u.getId().equals(x.getResponsableId()))
                .max(Comparator.comparing(ExpedienteFila::getFechaApertura, Comparator.nullsFirst(Comparator.naturalOrder())));
        if (!o.isPresent() && l.isEmpty()) {
            c.setVacio("Sin expedientes para el ejemplo");
            return;
        }
        ExpedienteFila e = o.orElse(l.get(0));
        Proceso p = catalogo.proceso(e.getProcesoId());
        Subproceso sp = e.getSubprocesoId() == null ? null : catalogo.subproceso(e.getSubprocesoId());
        c.setAsunto("[Asignación] " + e.getCodigo() + " · " + corta(e.getAsunto(), 60));
        c.setTitulo("Expediente asignado");
        c.setIntro("Se le asignó el siguiente expediente:");
        c.getFilas().add(Fila.de("Expediente", e.getCodigo()).b());
        c.getFilas().add(Fila.de("Proceso", p == null ? e.getProcesoId() : p.getNombre()));
        c.getFilas().add(Fila.de("Subproceso", sp == null ? "—" : sp.getNombre()));
        c.getFilas().add(Fila.de("Asunto", corta(e.getAsunto(), 110)));
        c.getFilas().add(Fila.de("Número de causa", Textos.vacio(e.getNumCausa()) ? "Pendiente de asignar" : e.getNumCausa()));
        if (!Boolean.TRUE.equals(yo.getCoordinador())) {
            coordinador().ifPresent(x -> c.getFilas().add(Fila.de("Asignado por", x.getNombre() + " · " + (Textos.vacio(x.getCargo()) ? "Asesor Jurídico" : x.getCargo()))));
        }
        c.setCierre("Revise sus datos y programe sus actividades en el SISPROJ.");
        c.setBoton("Abrir expediente");
    }

    private void documento(Correo c, UsuarioSesion u) {
        for (ExpedienteFila e : consulta.filas(u, false)) {
            if (!u.getId().equals(e.getResponsableId())) {
                continue;
            }
            List<Documento> l = documentos.findByExpedienteIdOrderByFechaDescIdDesc(e.getId());
            if (l.isEmpty()) {
                continue;
            }
            Documento d = l.get(0);
            c.setAsunto("[Documento] " + d.getNombre() + " · " + e.getCodigo());
            c.setTitulo("Documento incorporado");
            c.setIntro("Se incorporó un documento a su expediente:");
            c.getFilas().add(Fila.de("Expediente", e.getCodigo()).b());
            c.getFilas().add(Fila.de("Asunto", corta(e.getAsunto(), 110)));
            c.getFilas().add(Fila.de("Documento", d.getNombre()).b());
            c.getFilas().add(Fila.de("Tipo de documento", Textos.vacio(d.getTipoDocumento()) ? "—" : d.getTipoDocumento()));
            c.getFilas().add(Fila.de("Fecha", Fechas.fd(d.getFecha())));
            c.getFilas().add(Fila.de("Origen", origen(d)));
            c.setCierre("Puede revisarlo en la pestaña «Documentos» del expediente.");
            c.setBoton("Ver documento");
            return;
        }
        c.setVacio("Sin documentos en sus expedientes");
    }

    private static String origen(Documento d) {
        if (Documento.SISSOL.equals(d.getOrigen())) {
            return "sissol";
        }
        if (Documento.EXTERNO.equals(d.getOrigen())) {
            return d.getMedio() != null && d.getMedio().toLowerCase().contains("correo") ? "Correo empresarial" : "Documento externo";
        }
        return Textos.vacio(d.getMedio()) ? "Carga manual" : d.getMedio();
    }

    private static String corta(String s, int n) {
        String t = s == null ? "" : s;
        return t.length() > n ? t.substring(0, n - 1) + "…" : t;
    }
}
