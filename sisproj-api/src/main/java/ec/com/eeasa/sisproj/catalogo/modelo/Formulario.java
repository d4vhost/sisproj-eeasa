package ec.com.eeasa.sisproj.catalogo.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;

/**
 * Formulario dinámico de un proceso (y opcionalmente de un grupo). DEFINICION es JSON:
 * {@code {"secciones":[{"titulo":"…","campos":[{"clave","etiqueta","tipo","ancho","requerido","lista","otro","opciones","ayuda"…}]}]}}.
 */
@Getter
@Setter
@Entity
@Table(name = "SPJ_FORMULARIO")
public class Formulario {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "PROCESO_ID")
    private String procesoId;

    @Column(name = "GRUPO_ID")
    private Long grupoId;

    private String nombre;

    private Integer version = 1;

    private String estado = "PUBLICADO";

    @Lob
    private String definicion;

    @Column(name = "FECHA_MODIFICACION")
    private LocalDateTime fechaModificacion;

    /** Quién publicó la versión (nombre corto). */
    @Column(name = "PUBLICADO_POR")
    private String publicadoPor;

    /** Qué cambió en la versión («Se agregó «Rubros reclamados».»). */
    private String resumen;
}
