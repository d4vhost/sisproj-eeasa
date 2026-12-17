package ec.com.eeasa.sisproj.expedientes.repositorio;

import ec.com.eeasa.sisproj.expedientes.modelo.ReparacionPago;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PagoRepositorio extends JpaRepository<ReparacionPago, Long> {

    List<ReparacionPago> findByExpedienteIdOrderByFechaAscIdAsc(Long expedienteId);
}
