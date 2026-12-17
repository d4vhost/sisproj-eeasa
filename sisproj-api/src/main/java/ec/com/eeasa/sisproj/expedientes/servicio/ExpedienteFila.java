package ec.com.eeasa.sisproj.expedientes.servicio;

import lombok.Data;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Fila del listado de expedientes. */
@Data
public class ExpedienteFila {
    private Long id;
    private String codigo;
    private String procesoId;
    private Long grupoId;
    private Long subprocesoId;
    private Long categoriaId;
    private String seguimiento;
    private String asunto;
    private String numCausa;
    private String estado;
    private String prioridad;
    private Long responsableId;
    private int colaboradores;
    private LocalDate fechaApertura;
    /** SIS · EXT · MAN */
    private String origen;
    private List<String> tramites = new ArrayList<>();
    private List<String> oficios = new ArrayList<>();
    /** Documentos externos vinculados («1 documento externo»). */
    private int numExternos;
    private LocalDate ultimaFecha;
    private String ultimaActuacion;
    private LocalDate proximaFecha;
    private String proximaHora;
    private String proximaActividad;
    private String proximaTipo;
    private LocalDate fechaCierre;
    private String resultado;
    private String ubicacion;
}
