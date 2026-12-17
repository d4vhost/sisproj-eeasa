package ec.com.eeasa.sisproj.actividades.repositorio;

import ec.com.eeasa.sisproj.actividades.modelo.Actividad;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface ActividadRepositorio extends JpaRepository<Actividad, Long> {

    List<Actividad> findByExpedienteIdOrderByFechaLimiteAscHoraAsc(Long expedienteId);

    List<Actividad> findByExpedienteIdIn(Collection<Long> expedienteIds);

    @Query("select a from Actividad a where a.estado = 'PENDIENTE' and a.fechaLimite <= :hasta order by a.fechaLimite, a.hora")
    List<Actividad> pendientesHasta(@Param("hasta") LocalDate hasta);

    @Query("select a from Actividad a where a.fechaLimite between :desde and :hasta order by a.fechaLimite, a.hora")
    List<Actividad> entre(@Param("desde") LocalDate desde, @Param("hasta") LocalDate hasta);
}
