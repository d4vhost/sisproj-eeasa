package ec.com.eeasa.sisproj.expedientes.repositorio;

import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ExpedienteRepositorio extends JpaRepository<Expediente, Long>, JpaSpecificationExecutor<Expediente> {

    Optional<Expediente> findByCodigo(String codigo);

    List<Expediente> findByIdIn(Collection<Long> ids);

    List<Expediente> findByNumCausaIgnoreCase(String numCausa);

    /** [expedienteId, rol, nombre, identificación] de todas las partes (para la búsqueda). */
    @Query("select e.id, p.rol, p.nombre, p.identificacion from Expediente e join e.partes p")
    List<Object[]> partes();

    @Query("select e.id, e.codigo from Expediente e where e.id in :ids")
    List<Object[]> codigos(@Param("ids") Collection<Long> ids);

    /** [código, nº de causa, nº de oficio, estado] de los expedientes con alguna referencia (para sugerir vínculos). */
    @Query("select e.codigo, e.numCausa, e.numOficio, e.estado from Expediente e where e.numCausa is not null or e.numOficio is not null order by e.fechaApertura desc")
    List<Object[]> referencias();
}
