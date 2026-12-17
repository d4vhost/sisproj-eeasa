package ec.com.eeasa.sisproj.notificaciones.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

import javax.persistence.*;
import java.util.List;

/**
 * Regla de recordatorio por correo (Administración › Configuración de alertas). MOMENTO: antes · el mismo día · después (DIAS días
 * respecto de la fecha límite). Las del sistema («Vence hoy», «Vencida sin cumplimiento») no se eliminan; CLAVE es el parámetro
 * alertas.regla_* que refleja si están activas.
 */
@Getter
@Setter
@Entity
@Table(name = "SPJ_REGLA_ALERTA")
public class ReglaAlerta {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String nombre;

    @Column(name = "APLICA_A")
    private String aplicaA;

    private Integer dias = 0;

    private String momento;

    private String destinatarios;

    private String hora = "07:30";

    @Convert(converter = SiNoConvertidor.class)
    private Boolean activa = true;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean sistema = false;

    private String clave;

    private Integer orden = 0;

    public interface Repositorio extends JpaRepository<ReglaAlerta, Long> {
        List<ReglaAlerta> findAllByOrderByOrdenAscIdAsc();
    }
}
