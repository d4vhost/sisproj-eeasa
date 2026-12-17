package ec.com.eeasa.sisproj.reportes;

import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.util.Fechas;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.correo.CorreoEnvio;
import ec.com.eeasa.sisproj.correo.CorreoServicio;
import ec.com.eeasa.sisproj.notificaciones.servicio.VistaCorreo;
import ec.com.eeasa.sisproj.reportes.modelo.ReporteEnvio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Envío de los reportes programados (Reportes › «Programar envío»): el día y la hora de SPJ_REPORTE_ENVIO.PROXIMO_ENVIO / HORA,
 * el reporte del período que acaba de terminar (la semana, el mes o el trimestre anterior) va adjunto a los encargados de la lista
 * «Encargados que reciben reportes». xlsx: el reporte completo (hojas «Reporte» y «Reparación integral»); csv: la hoja «Reporte»;
 * pdf: el resumen mensual (cifras del mes frente al anterior, expedientes por proceso y por responsable, plazos y reparación).
 * Los datos son los que ve la cuenta que lo programó. Luego avanza el próximo envío.
 */
@Slf4j
@Service
public class ReporteProgramadoServicio {

    private static final ZoneId ZONA = ZoneId.of("America/Guayaquil");
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    private final ReporteEnvio.Repositorio repo;
    private final ReporteServicio reportes;
    private final Exportador exportador;
    private final UsuarioRepositorio usuarios;
    private final CorreoServicio correo;
    private final CatalogoServicio catalogo;
    private final AuditoriaServicio auditoria;
    private final TransactionTemplate tx;
    private final boolean automatico;

    public ReporteProgramadoServicio(ReporteEnvio.Repositorio repo, ReporteServicio reportes, Exportador exportador, UsuarioRepositorio usuarios,
                                     CorreoServicio correo, CatalogoServicio catalogo, AuditoriaServicio auditoria, PlatformTransactionManager tm,
                                     @Value("${sisproj.alertas.automatico:true}") boolean automatico) {
        this.repo = repo;
        this.reportes = reportes;
        this.exportador = exportador;
        this.usuarios = usuarios;
        this.correo = correo;
        this.catalogo = catalogo;
        this.auditoria = auditoria;
        this.tx = new TransactionTemplate(tm);
        this.automatico = automatico;
    }

    @Data
    public static class Envio {
        private String programadoPor;
        private String periodo;
        private String formato;
        private String estado;
        private LocalDate proximoEnvio;
    }

    @Scheduled(cron = "${sisproj.alertas.cron:0 * * * * *}", zone = "America/Guayaquil")
    public void cadaMinuto() {
        if (!automatico) {
            return;
        }
        try {
            enviarPendientes(LocalDateTime.now(ZONA));
        } catch (RuntimeException ex) {
            log.error("Reportes programados: {}", ex.getMessage(), ex);
        }
    }

    /** Envía los reportes cuyo día y hora ya llegaron (también desde Configuración de alertas › ejecutar). */
    public List<Envio> enviarPendientes(LocalDateTime ahora) {
        LocalDate hoy = ahora.toLocalDate();
        String hm = ahora.toLocalTime().format(HM);
        List<Envio> r = new ArrayList<>();
        for (ReporteEnvio e : repo.findAll()) {
            LocalDate dia = e.getProximoEnvio();
            if (dia.isAfter(hoy) || (dia.equals(hoy) && e.getHora().compareTo(hm) > 0)) {
                continue;
            }
            Envio x = enviar(e, dia, hoy);
            if (x != null) {
                r.add(x);
            }
        }
        return r;
    }

    private Envio enviar(ReporteEnvio e, LocalDate dia, LocalDate hoy) {
        List<String> dest = Arrays.asList(e.getDestinatarios().split(","));
        LocalDate hasta = dia.minusDays(1);
        LocalDate desde = "Semanal".equals(e.getFrecuencia()) ? hasta.minusDays(6)
                : "Trimestral".equals(e.getFrecuencia()) ? hasta.minusMonths(2).withDayOfMonth(1) : hasta.withDayOfMonth(1);
        String periodo = Fechas.fd(desde) + " al " + Fechas.fd(hasta);
        String modulo = Textos.vacio(e.getProcesoId()) ? "Todos los módulos" : catalogo.proceso(e.getProcesoId()).getNombre();
        String asunto = "[Reporte] Reporte jurídico " + e.getFrecuencia().toLowerCase() + " · " + periodo;
        Long id = correo.reservar("reporte", "reporte:" + e.getUsuarioId() + ":" + dia, dest, asunto);
        if (id == null) {
            return null; // ya salió (u otro servidor lo está enviando)
        }
        Envio x = new Envio();
        x.setPeriodo(periodo);
        x.setFormato(e.getFormato());
        Usuario u = usuarios.findById(e.getUsuarioId()).orElse(null);
        x.setProgramadoPor(u == null ? "—" : u.getNombreCorto());
        String estado;
        if (u == null || !Boolean.TRUE.equals(u.getActivo())) {
            estado = CorreoEnvio.ERROR;
            correo.marcar(Collections.singletonList(id), estado, "La cuenta que programó el envío está inactiva");
        } else {
            try {
                UsuarioSesion us = UsuarioSesion.de(u);
                CorreoServicio.Adjunto adj = adjunto(us, e, desde, hasta);
                VistaCorreo.Correo c = new VistaCorreo.Correo();
                c.setAsunto(asunto);
                c.setTitulo("Reporte jurídico programado");
                c.setSaludo("Estimada/o:");
                c.setIntro("Adjuntamos el reporte jurídico de la Asesoría Jurídica de la EEASA:");
                c.getFilas().add(fila("Período", periodo, true));
                c.getFilas().add(fila("Módulo", modulo, false));
                c.getFilas().add(fila("Frecuencia", e.getFrecuencia(), false));
                c.getFilas().add(fila("Archivo adjunto", adj.getNombre(), false));
                c.getFilas().add(fila("Programado por", u.getNombre() + (Textos.vacio(u.getCargo()) ? "" : " · " + u.getCargo()), false));
                c.setCierre("Este envío lo programó " + u.getNombreCorto() + " en Reportes › «Programar envío», donde también puede dejar de enviarse.");
                c.setBoton("Abrir Reportes");
                estado = correo.enviar(id, "reporte", dest, null, c, correo.enlace("reportes"), Collections.singletonList(adj));
            } catch (IOException | RuntimeException ex) {
                estado = CorreoEnvio.ERROR;
                correo.marcar(Collections.singletonList(id), estado, "No se pudo generar el reporte: " + ex.getMessage());
                log.error("Reporte programado de {}: {}", e.getUsuarioId(), ex.getMessage(), ex);
            }
        }
        // próximo envío: el siguiente período que aún no llega (si el servidor estuvo detenido, no se envían atrasados)
        LocalDate prox = siguiente(e.getFrecuencia(), dia);
        while (!prox.isAfter(hoy)) {
            prox = siguiente(e.getFrecuencia(), prox);
        }
        LocalDate p = prox;
        tx.executeWithoutResult(st -> repo.findById(e.getUsuarioId()).ifPresent(z -> {
            z.setUltimoEnvio(LocalDateTime.now(ZONA));
            z.setProximoEnvio(p);
        }));
        x.setEstado(estado);
        x.setProximoEnvio(p);
        auditoria.registrar(u == null ? null : u.getUsuario(), "Envío de reporte programado", "Reporte jurídico",
                dest.size() + " destinatarios · " + e.getFormato() + " · " + periodo + " · " + estado.toLowerCase().replace('_', ' '),
                CorreoEnvio.ERROR.equals(estado) ? "Fallido" : "Exitoso");
        return x;
    }

    private CorreoServicio.Adjunto adjunto(UsuarioSesion us, ReporteEnvio e, LocalDate desde, LocalDate hasta) throws IOException {
        String base = "reporte_juridico_" + hasta;
        switch (e.getFormato()) {
            case "csv":
                return new CorreoServicio.Adjunto(base + ".csv", "text/csv", exportador.csv(reportes.tablas(us, e.getProcesoId(), desde, hasta).get(0)));
            case "pdf":
                YearMonth m = YearMonth.from(hasta);
                return new CorreoServicio.Adjunto("reporte_mensual_" + m + ".pdf", "application/pdf",
                        exportador.pdf(tablasMensual(reportes.mensual(us, m, e.getProcesoId()))));
            default:
                return new CorreoServicio.Adjunto(base + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        exportador.xlsx(reportes.tablas(us, e.getProcesoId(), desde, hasta)));
        }
    }

    /** El resumen mensual en tablas (el PDF que arma el servidor; el de la pantalla Reportes lo arma el navegador). */
    static List<Tabla> tablasMensual(ReporteServicio.Mensual m) {
        List<Tabla> l = new ArrayList<>();
        ReporteServicio.Cifras a = m.getActual();
        ReporteServicio.Cifras b = m.getAnterior();
        Tabla t = new Tabla("Reporte mensual · " + m.getMes() + (m.isEnCurso() ? " (en curso)" : "")).subtitulo(m.getProceso())
                .columnas("Indicador", "Este mes", "Mes anterior");
        t.fila("Trámites sissol recibidos", String.valueOf(a.getSis()), String.valueOf(b.getSis()));
        t.fila("Expedientes abiertos", String.valueOf(a.getAbiertos()), String.valueOf(b.getAbiertos()));
        t.fila("Expedientes cerrados", String.valueOf(a.getCerrados()), String.valueOf(b.getCerrados()));
        t.fila("Actuaciones registradas", String.valueOf(a.getActuaciones()), String.valueOf(b.getActuaciones()));
        t.fila("Expedientes en gestión", String.valueOf(a.getGestion()), String.valueOf(b.getGestion()));
        t.fila("Valor recuperado (reparación integral)", Textos.usd(a.getRecuperado()), Textos.usd(b.getRecuperado()));
        l.add(t);
        l.add(barras(m.isPorGrupo() ? "Expedientes en gestión por grupo" : "Expedientes en gestión por proceso jurídico", m.getPorProceso()));
        l.add(barras("Expedientes en gestión por responsable", m.getPorResponsable()));
        Tabla p = new Tabla("Plazos del mes").columnas("Plazos", "Cumplidos", "Vencidos sin cumplir");
        p.fila(String.valueOf(m.getPlazosTotal()), String.valueOf(m.getPlazosCumplidos()), String.valueOf(m.getPlazosVencidos()));
        l.add(p);
        if (m.isHayFiscalia()) {
            Tabla r = new Tabla("Reparación integral · Fiscalía").columnas("Procesos con reparación", "Saldo pendiente");
            r.fila(String.valueOf(m.getProcesosFiscalia()), Textos.usd(m.getSaldoFiscalia()));
            l.add(r);
        }
        return l;
    }

    private static Tabla barras(String titulo, List<ReporteServicio.Barra> l) {
        Tabla t = new Tabla(titulo).columnas("", "Abiertos en el mes", "De meses anteriores", "Total");
        for (ReporteServicio.Barra x : l) {
            t.fila(x.getL(), String.valueOf(x.getA()), String.valueOf(x.getB()), String.valueOf(x.getA() + x.getB()));
        }
        return t;
    }

    private static VistaCorreo.Fila fila(String k, String v, boolean negrita) {
        VistaCorreo.Fila f = new VistaCorreo.Fila();
        f.setK(k);
        f.setV(v);
        f.setNegrita(negrita);
        return f;
    }

    /** Semanal: +7 días; mensual: día 1 del mes siguiente; trimestral: día 1 del trimestre siguiente. */
    static LocalDate siguiente(String frecuencia, LocalDate d) {
        if ("Semanal".equals(frecuencia)) {
            return d.plusDays(7);
        }
        return d.plusMonths("Trimestral".equals(frecuencia) ? 3 : 1).withDayOfMonth(1);
    }
}
