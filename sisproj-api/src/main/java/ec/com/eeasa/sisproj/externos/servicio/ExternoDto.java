package ec.com.eeasa.sisproj.externos.servicio;

import ec.com.eeasa.sisproj.documentos.servicio.DocumentoDto;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Documento de la Bandeja externa. vinculacion: Sin vincular · Vinculado · No requiere seguimiento. */
@Data
public class ExternoDto {
    private Long id;
    private String codigo;
    private String numOficio;
    private LocalDateTime fechaRecepcion;
    private String remitente;
    private String correoRemitente;
    private String asunto;
    private String estado;
    private String vinculacion;
    private String motivoDescarte;
    private String expediente;
    private String relacion;
    private LocalDateTime fechaVinculo;
    private Long vinculadoPor;
    private Long registradoPor;
    private LocalDateTime fechaRegistro;
    private List<DocumentoDto.ArchivoDto> adjuntos = new ArrayList<>();
}
