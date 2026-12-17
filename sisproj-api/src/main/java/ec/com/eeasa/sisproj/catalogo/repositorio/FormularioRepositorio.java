package ec.com.eeasa.sisproj.catalogo.repositorio;

import ec.com.eeasa.sisproj.catalogo.modelo.Formulario;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FormularioRepositorio extends JpaRepository<Formulario, Long> {

    List<Formulario> findAllByOrderByProcesoIdAscGrupoIdAsc();

    List<Formulario> findByEstadoOrderByProcesoIdAscGrupoIdAsc(String estado);

    /** Todas las versiones (publicada, borrador y anteriores) del formulario de un grupo, de la más nueva a la más antigua. */
    List<Formulario> findByProcesoIdAndGrupoIdOrderByVersionDescIdDesc(String procesoId, Long grupoId);

    /** El formulario base del proceso (sin grupo). */
    List<Formulario> findByProcesoIdAndGrupoIdIsNullAndEstado(String procesoId, String estado);
}
