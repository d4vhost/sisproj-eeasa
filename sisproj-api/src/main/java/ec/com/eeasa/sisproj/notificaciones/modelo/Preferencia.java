package ec.com.eeasa.sisproj.notificaciones.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.util.HashMap;
import java.util.Map;

/** Preferencias de avisos de una cuenta: a qué correos llegan, qué avisos van por correo y los días de aviso por defecto. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_PREFERENCIA")
public class Preferencia {

    @Id
    @Column(name = "USUARIO_ID")
    private Long usuarioId;

    @Convert(converter = SiNoConvertidor.class)
    @Column(name = "CORREO_INSTITUCIONAL")
    private Boolean correoInstitucional = true;

    @Convert(converter = SiNoConvertidor.class)
    @Column(name = "CORREO_PERSONAL")
    private Boolean correoPersonal = false;

    /** Días antes del vencimiento que se marcan solos al programar una actividad, separados por coma («3,1»). */
    @Column(name = "DIAS_RECORDATORIO")
    private String diasRecordatorio;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "SPJ_PREFERENCIA_AVISO", joinColumns = @JoinColumn(name = "USUARIO_ID"))
    @MapKeyColumn(name = "AVISO")
    @Column(name = "POR_CORREO")
    @Convert(converter = SiNoConvertidor.class, attributeName = "value")
    private Map<String, Boolean> avisos = new HashMap<>();
}
