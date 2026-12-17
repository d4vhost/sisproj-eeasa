package ec.com.eeasa.sisproj.expedientes.servicio;

import com.fasterxml.jackson.annotation.JsonInclude;
import ec.com.eeasa.sisproj.actividades.servicio.ActividadDto;
import ec.com.eeasa.sisproj.documentos.servicio.DocumentoDto;
import ec.com.eeasa.sisproj.externos.servicio.ExternoDto;
import ec.com.eeasa.sisproj.sissol.servicio.TramiteFila;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/** Todo el expediente para la ventana del expediente (pestañas Resumen, Datos y partes, Documentos, Actuaciones, Historial, Resolución). */
@Data
public class ExpedienteDetalle {

    private ExpedienteFila resumen;
    private List<String> clasificacion = new ArrayList<>();
    private int etapa;
    private List<String> etapas = new ArrayList<>();
    private String numOficio;
    private String antecedentes;
    @JsonInclude(JsonInclude.Include.ALWAYS)
    private Map<String, Object> datos = new LinkedHashMap<>();
    private List<Long> colaboradores = new ArrayList<>();
    private List<Parte> partes = new ArrayList<>();
    private List<Relacion> relaciones = new ArrayList<>();
    private List<TramiteFila> tramites = new ArrayList<>();
    private List<Vinculo> vinculos = new ArrayList<>();
    private List<ExternoDto> externos = new ArrayList<>();
    private List<DocumentoDto> documentos = new ArrayList<>();
    private List<ActividadDto> actividades = new ArrayList<>();
    /** Actuaciones jurídicas: eventos del historial de tipo actuación, notificación, documento o resolución. */
    private List<EventoDto> actuaciones = new ArrayList<>();
    private List<EventoDto> historial = new ArrayList<>();
    private Cierre cierre = new Cierre();
    private Reparacion reparacion;
    private boolean editable;
    /** Archivado, y el usuario podría editarlo: puede reabrirlo. */
    private boolean puedeReabrir;
    private String creadoPor;
    private LocalDateTime fechaCreacion;
    private Integer version;

    @Data
    public static class Parte {
        private Long id;
        private String rol;
        private String nombre;
        private String identificacion;
        private String patrocinio;
    }

    @Data
    public static class Relacion {
        private Long id;
        private String codigo;
        private String tipo;
        private String nota;
        private String asunto;
        private String estado;
        /** true si la relación la registró el otro expediente. */
        private boolean inversa;
    }

    @Data
    public static class Vinculo {
        private Long emtrId;
        private String numeroTramite;
        private String relacion;
        private LocalDateTime fecha;
        private Long usuarioId;
    }

    @Data
    public static class EventoDto {
        private Long id;
        private LocalDateTime fechaHora;
        private String categoria;
        private String tipo;
        private String titulo;
        private String descripcion;
        private Long usuarioId;
        private String documento;
        private String referencia;
        private String estado;
        private String detalle;
    }

    @Data
    public static class Cierre {
        private String resultado;
        private LocalDate fechaCierre;
        private String observacion;
        private BigDecimal valorRecuperado;
        private String ubicacion;
        private String tipoResolucion;
        private String observacionArchivo;
    }

    @Data
    public static class Reparacion {
        private BigDecimal monto;
        private BigDecimal pagado;
        private BigDecimal saldo;
        private List<Pago> pagos = new ArrayList<>();
    }

    @Data
    public static class Pago {
        private Long id;
        private LocalDate fecha;
        private BigDecimal monto;
        private String descripcion;
        private Long usuarioId;
        private List<DocumentoDto.ArchivoDto> archivos = new ArrayList<>();
    }
}
