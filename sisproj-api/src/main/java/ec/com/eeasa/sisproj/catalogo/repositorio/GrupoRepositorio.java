package ec.com.eeasa.sisproj.catalogo.repositorio;

import ec.com.eeasa.sisproj.catalogo.modelo.Grupo;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GrupoRepositorio extends JpaRepository<Grupo, Long> {
}
