package ec.com.eeasa.sisproj.actividades.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import javax.persistence.Column;
import javax.persistence.Convert;
import javax.persistence.Embeddable;

/** Aviso N días antes del vencimiento de una actividad. */
@Getter
@Setter
@Embeddable
@NoArgsConstructor
@AllArgsConstructor
public class Recordatorio {

    @Column(name = "DIAS_ANTES")
    private Integer diasAntes;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean enviado = false;
}
