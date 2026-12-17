package ec.com.eeasa.sisproj.sissol.modelo;

import lombok.Data;

import java.time.LocalDateTime;

/** Fila de VW_JUR_TRAMITE_ASIGNACION. */
@Data
public class AsignacionSissol {
    private Long emtrId;
    private Long etmtId;
    private Integer secuencia;
    private String asignadoUsuario;
    private String asignadoNombre;
    private String subEstadoTexto;
    private LocalDateTime fechaRegistro;
}
