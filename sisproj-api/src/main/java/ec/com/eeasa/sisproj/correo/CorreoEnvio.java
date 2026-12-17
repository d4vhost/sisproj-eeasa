package ec.com.eeasa.sisproj.correo;

import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import javax.persistence.*;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Registro de un correo: ESTADO PENDIENTE (reservado, enviándose) · ENVIADO · NO_ENVIADO (sin servidor de correo configurado) ·
 * ERROR; o la marca de una tanda diaria de alertas (TANDA ejecutada · OMITIDA por día no laborable). CLAVE única evita repetir.
 */
@Getter
@Setter
@Entity
@Table(name = "SPJ_CORREO_ENVIO")
public class CorreoEnvio {

    public static final String PENDIENTE = "PENDIENTE", ENVIADO = "ENVIADO", NO_ENVIADO = "NO_ENVIADO", ERROR = "ERROR", TANDA = "TANDA", OMITIDA = "OMITIDA";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String tipo;

    private String clave;

    private String para;

    private String cc;

    private String asunto;

    private String estado;

    private String detalle;

    @Column(insertable = false, updatable = false)
    private LocalDateTime fecha;

    public interface Repositorio extends JpaRepository<CorreoEnvio, Long> {

        boolean existsByClave(String clave);

        /** Marcas de tandas ejecutadas de una hora («tanda:07:30:»), la más reciente primero. */
        @Query("select c.clave from CorreoEnvio c where c.tipo = 'tanda' and c.estado = 'TANDA' and c.clave like :prefijo order by c.clave desc")
        List<String> tandas(@Param("prefijo") String prefijo);

        List<CorreoEnvio> findTop50ByTipoNotOrderByIdDesc(String tipo);
    }
}
