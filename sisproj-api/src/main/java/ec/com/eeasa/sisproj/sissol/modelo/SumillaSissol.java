package ec.com.eeasa.sisproj.sissol.modelo;

import lombok.Data;

import java.time.LocalDateTime;

/** Fila de VW_JUR_TRAMITE_SUMILLA. */
@Data
public class SumillaSissol {
    private Long emtrId;
    private Long etmtId;
    private String usuario;
    private String usuarioNombre;
    private String sumilla;
    private String tipoSumilla;
    private LocalDateTime fechaRegistro;
}
