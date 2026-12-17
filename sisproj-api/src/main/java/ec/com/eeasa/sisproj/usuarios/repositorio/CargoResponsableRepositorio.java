package ec.com.eeasa.sisproj.usuarios.repositorio;

import ec.com.eeasa.sisproj.usuarios.modelo.CargoResponsable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface CargoResponsableRepositorio extends JpaRepository<CargoResponsable, Long> {

    @Query("select c from CargoResponsable c left join fetch c.usuario order by c.orden")
    List<CargoResponsable> todos();
}
