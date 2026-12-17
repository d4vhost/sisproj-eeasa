package ec.com.eeasa.sisproj.externos.repositorio;

import ec.com.eeasa.sisproj.externos.modelo.DocumentoExterno;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ExternoRepositorio extends JpaRepository<DocumentoExterno, Long> {

    Optional<DocumentoExterno> findByCodigo(String codigo);

    List<DocumentoExterno> findAllByOrderByFechaRecepcionDesc();

    List<DocumentoExterno> findByExpedienteIdOrderByFechaRecepcionDesc(Long expedienteId);

    List<DocumentoExterno> findByEstadoOrderByFechaRecepcionDesc(String estado);

    long countByEstado(String estado);
}
