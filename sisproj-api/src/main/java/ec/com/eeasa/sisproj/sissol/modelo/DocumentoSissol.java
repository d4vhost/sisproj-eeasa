package ec.com.eeasa.sisproj.sissol.modelo;

import lombok.Data;

import java.time.LocalDateTime;

/** Fila de VW_JUR_TRAMITE_DOCUMENTO (metadatos del adjunto; el contenido se lee aparte y solo bajo pedido). */
@Data
public class DocumentoSissol {
    private Long emtrId;
    private Long etmtId;
    private Integer etmtNumero;
    private Long etadId;
    private String nombre;
    private String codificacion;
    private Long bytes;
    private String subidoPorUsuario;
    private String subidoPorNombre;
    private LocalDateTime fechaRegistro;
}
