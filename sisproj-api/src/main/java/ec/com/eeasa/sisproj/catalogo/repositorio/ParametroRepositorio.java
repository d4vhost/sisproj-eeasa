package ec.com.eeasa.sisproj.catalogo.repositorio;

import ec.com.eeasa.sisproj.catalogo.modelo.Parametro;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ParametroRepositorio extends JpaRepository<Parametro, String> {
}
