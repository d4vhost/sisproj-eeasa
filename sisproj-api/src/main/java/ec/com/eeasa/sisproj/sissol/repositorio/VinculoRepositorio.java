package ec.com.eeasa.sisproj.sissol.repositorio;

import ec.com.eeasa.sisproj.sissol.modelo.VinculoSissol;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VinculoRepositorio extends JpaRepository<VinculoSissol, Long> {

    List<VinculoSissol> findByExpedienteIdOrderByFechaAsc(Long expedienteId);

    List<VinculoSissol> findByEmtrId(Long emtrId);

    Optional<VinculoSissol> findByExpedienteIdAndEmtrId(Long expedienteId, Long emtrId);

    boolean existsByEmtrId(Long emtrId);
}
