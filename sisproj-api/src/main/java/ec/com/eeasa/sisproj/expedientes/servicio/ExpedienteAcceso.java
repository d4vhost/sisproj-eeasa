package ec.com.eeasa.sisproj.expedientes.servicio;

import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reglas de acceso a los expedientes:
 * <ul>
 *   <li>Ver: el responsable, sus colaboradores, la coordinación del área y el Administrador.</li>
 *   <li>Editar: los mismos. Un expediente archivado ya no se edita.</li>
 * </ul>
 */
@Component
@RequiredArgsConstructor
public class ExpedienteAcceso {

    private final ExpedienteRepositorio expedientes;
    private final UsuarioRepositorio usuarios;

    @Transactional(readOnly = true)
    public boolean veTodo(UsuarioSesion u) {
        return u.esAdministrador() || esCoordinador(u);
    }

    @Transactional(readOnly = true)
    public boolean esCoordinador(UsuarioSesion u) {
        return usuarios.findById(u.getId()).map(x -> Boolean.TRUE.equals(x.getCoordinador())).orElse(false);
    }

    public boolean puedeVer(UsuarioSesion u, Expediente e) {
        return veTodo(u) || u.getId().equals(e.getResponsableId()) || e.getColaboradores().contains(u.getId());
    }

    public boolean puedeEditar(UsuarioSesion u, Expediente e) {
        return puedeVer(u, e);
    }

    @Transactional(readOnly = true)
    public Expediente paraVer(UsuarioSesion u, String codigo) {
        Expediente e = expedientes.findByCodigo(codigo).orElseThrow(() -> NegocioException.noEncontrado("El expediente " + codigo + " no existe"));
        if (!puedeVer(u, e)) {
            throw NegocioException.prohibido("El expediente " + codigo + " está asignado a otra persona");
        }
        return e;
    }

    @Transactional(readOnly = true)
    public Expediente paraEditar(UsuarioSesion u, String codigo) {
        Expediente e = paraVer(u, codigo);
        if (e.estaCerrado()) {
            throw NegocioException.conflicto("El expediente " + codigo + " está archivado; ya no se modifica");
        }
        return e;
    }
}
