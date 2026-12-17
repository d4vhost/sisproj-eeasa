package ec.com.eeasa.sisproj.sissol.repositorio;

import ec.com.eeasa.sisproj.sissol.modelo.TramiteDescartado;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DescartadoRepositorio extends JpaRepository<TramiteDescartado, Long> {
}
