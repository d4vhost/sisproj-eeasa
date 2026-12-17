package ec.com.eeasa.sisproj.reportes.modelo;

import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

import javax.persistence.Column;
import javax.persistence.Entity;
import javax.persistence.Id;
import javax.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Envío programado del reporte jurídico de una persona (Reportes › «Programar envío»). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_REPORTE_ENVIO")
public class ReporteEnvio {

    @Id
    @Column(name = "USUARIO_ID")
    private Long usuarioId;

    /** Correos institucionales, separados por coma. */
    @Column(name = "DESTINATARIOS")
    private String destinatarios;

    @Column(name = "FORMATO")
    private String formato;

    @Column(name = "FRECUENCIA")
    private String frecuencia;

    @Column(name = "HORA")
    private String hora;

    @Column(name = "PROCESO_ID")
    private String procesoId;

    @Column(name = "PROXIMO_ENVIO")
    private LocalDate proximoEnvio;

    @Column(name = "ULTIMO_ENVIO")
    private LocalDateTime ultimoEnvio;

    @Column(name = "FECHA_REGISTRO")
    private LocalDateTime fechaRegistro;

    public interface Repositorio extends JpaRepository<ReporteEnvio, Long> {
    }
}
