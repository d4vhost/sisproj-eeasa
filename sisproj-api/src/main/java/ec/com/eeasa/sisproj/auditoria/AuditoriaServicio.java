package ec.com.eeasa.sisproj.auditoria;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import javax.persistence.criteria.Predicate;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Guarda la auditoría en su propia transacción: queda registrada aunque la operación principal falle. */
@Service
@RequiredArgsConstructor
public class AuditoriaServicio {

    public interface Repositorio extends JpaRepository<Auditoria, Long>, JpaSpecificationExecutor<Auditoria> { }

    private final Repositorio repo;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void registrar(String accion, String referencia, String detalle, String resultado) {
        UsuarioSesion u = SesionActual.getOpcional();
        registrar(u == null ? null : u.getUsuario(), accion, referencia, detalle, resultado);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void registrar(String usuario, String accion, String referencia, String detalle, String resultado) {
        Auditoria a = new Auditoria();
        a.setFechaHora(LocalDateTime.now());
        a.setUsuario(usuario);
        a.setAccion(accion);
        a.setReferencia(referencia);
        a.setDetalle(detalle != null && detalle.length() > 1000 ? detalle.substring(0, 1000) : detalle);
        String ip = SesionActual.ip();
        a.setIp("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip) ? "127.0.0.1" : ip);
        a.setResultado(resultado);
        repo.save(a);
    }

    @Transactional(readOnly = true)
    public Pagina<Auditoria> buscar(String texto, String accion, LocalDate desde, LocalDate hasta, int pagina, int tamano) {
        Specification<Auditoria> spec = (r, q, cb) -> {
            List<Predicate> p = new ArrayList<>();
            if (!Textos.vacio(texto)) {
                String t = "%" + texto.trim().toLowerCase() + "%";
                p.add(cb.or(cb.like(cb.lower(r.get("usuario")), t), cb.like(cb.lower(r.get("referencia")), t), cb.like(cb.lower(r.get("detalle")), t)));
            }
            if (!Textos.vacio(accion)) {
                p.add(cb.equal(r.get("accion"), accion));
            }
            if (desde != null) {
                p.add(cb.greaterThanOrEqualTo(r.get("fechaHora"), desde.atStartOfDay()));
            }
            if (hasta != null) {
                p.add(cb.lessThan(r.get("fechaHora"), hasta.plusDays(1).atStartOfDay()));
            }
            return cb.and(p.toArray(new Predicate[0]));
        };
        return Pagina.de(repo.findAll(spec, PageRequest.of(Math.max(0, pagina - 1), tamano, Sort.by(Sort.Direction.DESC, "fechaHora", "id"))), a -> a);
    }
}
