package ec.com.eeasa.sisproj.expedientes.servicio;

import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Datos que llegan de la interfaz para crear o cambiar expedientes. */
public final class Solicitudes {

    private Solicitudes() { }

    @Data
    public static class ParteDato {
        private String rol;
        private String nombre;
        private String identificacion;
        private String patrocinio;
    }

    /** Asistente «Crear o vincular expediente». origen: SIS (trámite sissol) · EXT (documento externo nuevo o existente). */
    @Data
    public static class Crear {
        private String origen;
        private Long emtrId;
        private String externoCodigo;
        private NuevoExterno externo;
        private String procesoId;
        private Long grupoId;
        private Long subprocesoId;
        private Long categoriaId;
        private String seguimiento;
        private String numCausa;
        private Map<String, Object> datos = new LinkedHashMap<>();
        private String antecedentes;
        private List<ParteDato> partes = new ArrayList<>();
        private Long responsableId;
        private String prioridad;
        private LocalDate fechaApertura;
        private List<ActividadServicio.Solicitud> plazos = new ArrayList<>();
        /** Tipo de documento de cada archivo adjunto (mismo orden que los archivos). */
        private List<String> tiposArchivo = new ArrayList<>();
    }

    @Data
    public static class NuevoExterno {
        private String numOficio;
        private String remitente;
        private String correoRemitente;
        private LocalDateTime fechaRecepcion;
    }

    /** «Guardar cambios» de la pestaña Datos y partes. Los campos nulos no se cambian. */
    @Data
    public static class Actualizar {
        private Integer version;
        private String asunto;
        private String estado;
        private String prioridad;
        private Long responsableId;
        private List<Long> colaboradores;
        private String numCausa;
        private LocalDate fechaApertura;
        private Long grupoId;
        private Long subprocesoId;
        private Long categoriaId;
        private String seguimiento;
        private Integer etapa;
        private Map<String, Object> datos;
        private String antecedentes;
        private List<ParteDato> partes;
        private BigDecimal montoReparacion;
        /** Motivo del cambio (opcional): queda en el historial. */
        private String motivo;
    }

    @Data
    public static class Actuacion {
        /** act · not · doc · res */
        private String categoria = "act";
        private String tipo;
        private LocalDate fecha;
        private String hora;
        private String titulo;
        private String descripcion;
        private String documento;
        private String estado;
        /** Si la actuación genera un plazo. */
        private ActividadServicio.Solicitud plazo;
    }

    @Data
    public static class Relacion {
        private String expediente;
        private String tipo;
        private String nota;
    }

    @Data
    public static class Vinculo {
        private Long emtrId;
        private String externo;
        private String relacion;
    }

    @Data
    public static class Resolucion {
        private String tipo;
        private LocalDate fecha;
        private String resultado;
        private BigDecimal valorRecuperado;
        private String observacion;
    }

    @Data
    public static class Archivo {
        /** Fecha de archivo (opcional; por defecto, hoy). */
        private LocalDate fecha;
        private String ubicacion;
        private String observacion;
    }

    @Data
    public static class Pago {
        private LocalDate fecha;
        private BigDecimal monto;
        private String tipo;
        private String medio;
        private String observacion;
    }

    @Data
    public static class EstadoActuacion {
        private String estado;
    }

    @Data
    public static class Revision {
        /** PENDIENTE · REVISADO · OBSERVADO */
        private String estado;
        private String observacion;
    }
}
