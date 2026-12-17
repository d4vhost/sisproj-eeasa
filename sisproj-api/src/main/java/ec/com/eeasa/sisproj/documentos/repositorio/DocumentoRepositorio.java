package ec.com.eeasa.sisproj.documentos.repositorio;

import ec.com.eeasa.sisproj.documentos.modelo.Documento;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DocumentoRepositorio extends JpaRepository<Documento, Long> {

    List<Documento> findByExpedienteIdOrderByFechaDescIdDesc(Long expedienteId);

    List<Documento> findByExpedienteIdAndOrigenNotOrderByFechaDescIdDesc(Long expedienteId, String origen);

    List<Documento> findByDocumentoExternoId(Long documentoExternoId);

    boolean existsByArchivoIdAndExpedienteId(Long archivoId, Long expedienteId);
}
