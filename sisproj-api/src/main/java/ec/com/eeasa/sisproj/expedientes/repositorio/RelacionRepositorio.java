package ec.com.eeasa.sisproj.expedientes.repositorio;

import ec.com.eeasa.sisproj.expedientes.modelo.ExpedienteRelacion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RelacionRepositorio extends JpaRepository<ExpedienteRelacion, Long> {

    List<ExpedienteRelacion> findByExpedienteIdOrRelacionadoId(Long expedienteId, Long relacionadoId);

    boolean existsByExpedienteIdAndRelacionadoId(Long expedienteId, Long relacionadoId);
}
