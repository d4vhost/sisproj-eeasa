package ec.com.eeasa.sisproj.expedientes.repositorio;

import ec.com.eeasa.sisproj.expedientes.modelo.Secuencia;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import javax.persistence.LockModeType;
import java.util.Optional;

public interface SecuenciaRepositorio extends JpaRepository<Secuencia, Secuencia.Clave> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Secuencia s where s.prefijo = :p and s.anio = :a")
    Optional<Secuencia> bloquear(@Param("p") String prefijo, @Param("a") Integer anio);

    /** Sin bloqueo: solo para mostrar el código provisional. */
    Optional<Secuencia> findByPrefijoAndAnio(String prefijo, Integer anio);
}
