package ec.com.eeasa.sisproj.auditoria;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;

/** Registro de auditoría: quién hizo qué, cuándo, desde qué IP y con qué resultado. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_AUDITORIA")
public class Auditoria {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "FECHA_HORA", nullable = false)
    private LocalDateTime fechaHora;

    private String usuario;

    private String accion;

    private String referencia;

    private String detalle;

    private String ip;

    private String resultado;
}
