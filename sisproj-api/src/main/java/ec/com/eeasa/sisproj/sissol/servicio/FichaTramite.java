package ec.com.eeasa.sisproj.sissol.servicio;

import ec.com.eeasa.sisproj.sissol.modelo.*;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Todo lo de un trámite: ficha, tareas, adjuntos, sumillas, asignaciones y su vinculación jurídica. */
@Data
public class FichaTramite {
    private TramiteFila tramite;
    private Integer tareasNoRecibidas;
    private boolean archivadoSissol;
    private List<TareaSissol> tareas = new ArrayList<>();
    private List<DocumentoSissol> adjuntos = new ArrayList<>();
    private List<SumillaSissol> sumillas = new ArrayList<>();
    private List<AsignacionSissol> asignaciones = new ArrayList<>();
    private List<Vinculo> vinculos = new ArrayList<>();

    @Data
    public static class Vinculo {
        private String expediente;
        private String estadoExpediente;
        private String asunto;
        private String relacion;
        private LocalDateTime fecha;
    }
}
