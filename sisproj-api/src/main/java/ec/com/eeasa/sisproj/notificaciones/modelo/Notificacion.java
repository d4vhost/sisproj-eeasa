package ec.com.eeasa.sisproj.notificaciones.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;

/**
 * Aviso para una cuenta. TIPO: sis (Bandeja sissol) · ext (Bandeja externa) · venc · rec (recordatorio) · asig · doc · sys.
 * REF_TIPO / REF_ID: a qué lleva el aviso (exp = expediente por código, sis = trámite, ext = documento externo, act = actividad).
 */
@Getter
@Setter
@Entity
@Table(name = "SPJ_NOTIFICACION")
public class Notificacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "USUARIO_ID", nullable = false)
    private Long usuarioId;

    @Column(name = "FECHA_HORA", nullable = false)
    private LocalDateTime fechaHora;

    private String tipo;

    private String titulo;

    private String detalle;

    @Column(name = "REF_TIPO")
    private String refTipo;

    @Column(name = "REF_ID")
    private String refId;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean leida = false;

    /** A qué se refiere, en texto (Notificaciones › «Referencia»): código del expediente o trámite, y debajo qué es. No se guarda. */
    @Transient
    private String refTexto;

    @Transient
    private String refSub;
}
