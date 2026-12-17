package ec.com.eeasa.sisproj.documentos.repositorio;

import ec.com.eeasa.sisproj.documentos.modelo.Archivo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ArchivoRepositorio extends JpaRepository<Archivo, Long> {

    /** Metadatos sin el contenido: [id, nombre, tipoMime, bytes, fecha, subidoPor]. */
    @Query("select a.id, a.nombre, a.tipoMime, a.bytes, a.fecha, a.subidoPor from Archivo a where a.id in :ids")
    List<Object[]> metadatos(@Param("ids") Collection<Long> ids);

    @Query("select a from Archivo a where a.bytes = 0")
    List<Archivo> sinContenido();
}
