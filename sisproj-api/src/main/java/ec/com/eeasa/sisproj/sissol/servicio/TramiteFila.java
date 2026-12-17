package ec.com.eeasa.sisproj.sissol.servicio;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Trámite de sissol tal como lo muestran las bandejas: datos de sissol + su situación en el SISPROJ. */
@Data
public class TramiteFila {

    public static final String SIN_VINCULAR = "Sin vincular";
    public static final String VINCULADO = "Vinculado";
    public static final String DESCARTADO = "No requiere seguimiento";

    private Long emtrId;
    private String numeroTramite;
    private Integer anio;
    private Long numero;
    private String numeroOficio;
    private LocalDateTime fechaIngreso;
    private String solicitante;
    private String tipoSolicitante;
    private String tipoEntrada;
    private String agencia;
    private String asunto;
    private String observacion;
    private String procesoSissol;
    private String tipoDocumento;
    private String estadoCalculado;
    private int numAdjuntos;
    /** Estado de la tarea vigente en sissol y «anterior / actual». */
    private String estadoTarea;
    private String anteriorActual;
    private Long tareaVigente;
    private LocalDateTime fechaAsignacion;
    private LocalDateTime fechaRecepcion;

    // --- situación en el SISPROJ
    private String vinculacion = SIN_VINCULAR;
    private List<String> expedientes = new ArrayList<>();
    private String sugerido;
    private String sugeridoPorque;
    private String motivo;
    private String comentario;
    private String descartadoPor;
    private LocalDateTime fechaDescarte;

    public String getExpediente() {
        return expedientes.isEmpty() ? null : expedientes.get(0);
    }

    public TramiteFila copia() {
        TramiteFila c = new TramiteFila();
        c.emtrId = emtrId; c.numeroTramite = numeroTramite; c.anio = anio; c.numero = numero; c.numeroOficio = numeroOficio;
        c.fechaIngreso = fechaIngreso; c.solicitante = solicitante; c.tipoSolicitante = tipoSolicitante; c.tipoEntrada = tipoEntrada;
        c.agencia = agencia; c.asunto = asunto; c.observacion = observacion; c.procesoSissol = procesoSissol; c.tipoDocumento = tipoDocumento;
        c.estadoCalculado = estadoCalculado; c.numAdjuntos = numAdjuntos; c.estadoTarea = estadoTarea; c.anteriorActual = anteriorActual;
        c.tareaVigente = tareaVigente; c.fechaAsignacion = fechaAsignacion; c.fechaRecepcion = fechaRecepcion;
        return c;
    }
}
