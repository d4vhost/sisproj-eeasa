package ec.com.eeasa.sisproj.catalogo.repositorio;

import ec.com.eeasa.sisproj.catalogo.modelo.Lista;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ListaRepositorio extends JpaRepository<Lista, String> {

    List<Lista> findAllByOrderByOrdenAscNombreAsc();
}
