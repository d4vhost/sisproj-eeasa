package ec.com.eeasa.sisproj.actividades.servicio;

import ec.com.eeasa.sisproj.actividades.modelo.Actividad;
import ec.com.eeasa.sisproj.actividades.modelo.Recordatorio;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

/** Plazo o actividad. situacion: vencida · hoy · proxima (≤ 3 días) · pendiente · cumplida. */
@Data
public class ActividadDto {
    private Long id;
    private Long expedienteId;
    private String expediente;
    private String asuntoExpediente;
    /** Ante quién se cumple (Agenda › Lista): unidad judicial, fiscalía, autoridad o área del expediente. */
    private String ante;
    private String procesoId;
    private String tipo;
    private String descripcion;
    private LocalDate fechaLimite;
    private String hora;
    private String lugar;
    private Long responsableId;
    private String estado;
    private String situacion;
    private long dias;
    private String computo;
    private LocalDate fechaCumplida;
    private String medioCumplimiento;
    private Long comprobanteId;
    private String observacion;
    private List<Integer> recordatorios;
    private String creadoPor;
    private LocalDateTime fechaCreacion;

    public static ActividadDto de(Actividad a, LocalDate hoy) {
        ActividadDto d = new ActividadDto();
        d.id = a.getId();
        d.expedienteId = a.getExpedienteId();
        d.tipo = a.getTipo();
        d.descripcion = a.getDescripcion();
        d.fechaLimite = a.getFechaLimite();
        d.hora = a.getHora();
        d.lugar = a.getLugar();
        d.responsableId = a.getResponsableId();
        d.estado = a.getEstado();
        d.dias = java.time.temporal.ChronoUnit.DAYS.between(hoy, a.getFechaLimite());
        d.situacion = a.estaCumplida() ? "cumplida" : d.dias < 0 ? "vencida" : d.dias == 0 ? "hoy" : d.dias <= 3 ? "proxima" : "pendiente";
        d.computo = a.getComputo();
        d.fechaCumplida = a.getFechaCumplida();
        d.medioCumplimiento = a.getMedioCumplimiento();
        d.comprobanteId = a.getComprobanteId();
        d.observacion = a.getObservacion();
        d.recordatorios = a.getRecordatorios().stream().map(Recordatorio::getDiasAntes).sorted((x, y) -> y - x).collect(Collectors.toList());
        d.creadoPor = a.getCreadoPor();
        d.fechaCreacion = a.getFechaCreacion();
        return d;
    }
}
