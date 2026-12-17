package ec.com.eeasa.sisproj.catalogo.repositorio;

import ec.com.eeasa.sisproj.catalogo.modelo.Categoria;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoriaRepositorio extends JpaRepository<Categoria, Long> {
}
