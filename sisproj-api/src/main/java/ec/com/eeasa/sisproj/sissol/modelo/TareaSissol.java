package ec.com.eeasa.sisproj.sissol.modelo;

import lombok.Data;

import java.time.LocalDateTime;

/** Fila de VW_JUR_TRAMITE_TAREA (seguimiento del trámite en sissol). */
@Data
public class TareaSissol {
    private Long emtrId;
    private Long etmtId;
    private Long etmtIdAnterior;
    private Integer numero;
    private String titulo;
    private String estadoTarea;
    private String pendiente;
    private String recibida;
    private String remitenteUsuario;
    private String remitenteNombre;
    private String destinatarioUsuario;
    private String destinatarioNombre;
    private String responsableUsuario;
    private String responsableNombre;
    private String responsableCargo;
    private String seccionNombre;
    private Integer numAdjuntos;
    private Integer numSumillas;
    private LocalDateTime fechaEnvio;
    private LocalDateTime fechaRecepcion;
    private LocalDateTime fechaFinalizacion;
    private LocalDateTime fechaVencimiento;
    private String tiempoAtencion;
}
