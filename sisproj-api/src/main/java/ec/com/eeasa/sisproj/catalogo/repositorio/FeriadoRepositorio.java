package ec.com.eeasa.sisproj.catalogo.repositorio;

import ec.com.eeasa.sisproj.catalogo.modelo.Feriado;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface FeriadoRepositorio extends JpaRepository<Feriado, LocalDate> {

    List<Feriado> findAllByOrderByFecha();
}
