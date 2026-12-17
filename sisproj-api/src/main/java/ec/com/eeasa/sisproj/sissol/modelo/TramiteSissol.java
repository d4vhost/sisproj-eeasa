package ec.com.eeasa.sisproj.sissol.modelo;

import lombok.Data;

import java.time.LocalDateTime;

/** Fila de ROOTSOLICITUD.VW_JUR_TRAMITE (solo lectura). */
@Data
public class TramiteSissol {
    private Long emtrId;
    private Integer anio;
    private Long numero;
    private String numeroTramite;
    private String numeroOficio;
    private LocalDateTime fechaIngreso;
    private String asunto;
    private String observacion;
    private String tipoEntrada;
    private String tipoSolicitante;
    private String nombreSolicitante;
    private String apellidoSolicitante;
    private String procesoSissol;
    private String archivadoSissol;
    private String estadoCalculado;
    private Integer tareasTotal;
    private Integer tareasPendientes;
    private String tipoDocumento;
    private String agenciaNombre;

    public String getSolicitante() {
        String a = nombreSolicitante == null ? "" : nombreSolicitante.trim();
        String b = apellidoSolicitante == null ? "" : apellidoSolicitante.trim();
        return (a + " " + b).trim();
    }
}
