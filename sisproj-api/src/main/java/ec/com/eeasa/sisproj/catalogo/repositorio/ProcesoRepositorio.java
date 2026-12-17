package ec.com.eeasa.sisproj.catalogo.repositorio;

import ec.com.eeasa.sisproj.catalogo.modelo.Proceso;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProcesoRepositorio extends JpaRepository<Proceso, String> {

    List<Proceso> findAllByOrderByOrden();

    Optional<Proceso> findBySigla(String sigla);
}
