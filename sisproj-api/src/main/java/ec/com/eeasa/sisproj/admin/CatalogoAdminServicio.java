package ec.com.eeasa.sisproj.admin;

import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.*;
import ec.com.eeasa.sisproj.catalogo.repositorio.CategoriaRepositorio;
import ec.com.eeasa.sisproj.catalogo.repositorio.GrupoRepositorio;
import ec.com.eeasa.sisproj.catalogo.repositorio.ProcesoRepositorio;
import ec.com.eeasa.sisproj.catalogo.repositorio.SubprocesoRepositorio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.persistence.EntityManager;
import javax.persistence.PersistenceContext;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Administración › Configuración de módulos y Subprocesos y categorías: activar o desactivar procesos, grupos y subprocesos, etapas
 * de cada proceso, responsable del módulo, y alta, cambio de nombre y baja de grupos, subprocesos y categorías específicas.
 * Lo desactivado sigue consultable (los expedientes conservan su clasificación) pero no se usa en expedientes nuevos; lo que está en
 * uso no se elimina.
 */
@Service
@RequiredArgsConstructor
public class CatalogoAdminServicio {

    private static final List<String> FINALES = Arrays.asList(Expediente.RESUELTO, Expediente.ARCHIVADO);

    private final ProcesoRepositorio procesos;
    private final GrupoRepositorio grupos;
    private final SubprocesoRepositorio subprocesos;
    private final CategoriaRepositorio categorias;
    private final UsuarioRepositorio usuarios;
    private final FormulariosAdminServicio formularios;
    private final AuditoriaServicio auditoria;

    @PersistenceContext
    private EntityManager em;

    /** Cuántos expedientes usan cada parte del catálogo (para los contadores y para impedir eliminar lo que está en uso). */
    @Data
    public static class Uso {
        private Map<String, Long> procesos = new LinkedHashMap<>();
        private Map<String, Long> procesosActivos = new LinkedHashMap<>();
        private Map<Long, Long> grupos = new LinkedHashMap<>();
        private Map<Long, Long> subprocesos = new LinkedHashMap<>();
        private Map<Long, Long> categorias = new LinkedHashMap<>();
    }

    @Transactional(readOnly = true)
    public Uso uso() {
        Uso u = new Uso();
        contar("e.procesoId", null).forEach((k, v) -> u.getProcesos().put((String) k, v));
        contar("e.procesoId", "e.estado not in :fin").forEach((k, v) -> u.getProcesosActivos().put((String) k, v));
        contar("e.grupoId", null).forEach((k, v) -> u.getGrupos().put((Long) k, v));
        contar("e.subprocesoId", null).forEach((k, v) -> u.getSubprocesos().put((Long) k, v));
        contar("e.categoriaId", null).forEach((k, v) -> u.getCategorias().put((Long) k, v));
        return u;
    }

    private Map<Object, Long> contar(String campo, String filtro) {
        String q = "select " + campo + ", count(e) from Expediente e where " + campo + " is not null" + (filtro == null ? "" : " and " + filtro)
                + " group by " + campo;
        javax.persistence.Query query = em.createQuery(q);
        if (filtro != null) {
            query.setParameter("fin", FINALES);
        }
        Map<Object, Long> r = new LinkedHashMap<>();
        for (Object o : query.getResultList()) {
            Object[] f = (Object[]) o;
            r.put(f[0], ((Number) f[1]).longValue());
        }
        return r;
    }

    private long usos(String campo, Object valor) {
        return em.createQuery("select count(e) from Expediente e where e." + campo + " = :v", Long.class).setParameter("v", valor).getSingleResult();
    }

    // ------------------------------------------------------------------ módulos (procesos)

    @Transactional
    public void procesoActivo(String id, boolean on) {
        Proceso p = proceso(id);
        p.setActivo(on);
        auditoria.registrar("Configuración", "Módulo " + p.getNombre(), on ? "Módulo activado" : "Módulo desactivado", "Exitoso");
    }

    @Transactional
    public void etapas(String id, List<String> nombres) {
        Proceso p = proceso(id);
        List<String> l = nombres == null ? Collections.emptyList()
                : nombres.stream().map(x -> x == null ? "" : x.trim().replaceAll("\\s+", " ")).filter(x -> !x.isEmpty()).collect(Collectors.toList());
        if (l.size() < 2) {
            throw NegocioException.invalido("Indique al menos dos etapas.");
        }
        if (l.stream().anyMatch(x -> x.length() > 80)) {
            throw NegocioException.invalido("Cada etapa admite hasta 80 caracteres.");
        }
        if (new HashSet<>(l.stream().map(Textos::normalizar).collect(Collectors.toList())).size() < l.size()) {
            throw NegocioException.invalido("Hay etapas repetidas.");
        }
        p.getEtapas().clear();
        em.flush();
        for (int i = 0; i < l.size(); i++) {
            ProcesoEtapa e = new ProcesoEtapa();
            e.setOrden(i + 1);
            e.setNombre(l.get(i));
            p.getEtapas().add(e);
        }
        auditoria.registrar("Configuración", "Módulo " + p.getNombre(), "Etapas del proceso: " + String.join(" › ", l), "Exitoso");
    }

    @Transactional
    public void responsable(String id, Long usuarioId) {
        Proceso p = proceso(id);
        Usuario u = null;
        if (usuarioId != null) {
            u = usuarios.findById(usuarioId).filter(x -> Boolean.TRUE.equals(x.getActivo()))
                    .orElseThrow(() -> NegocioException.invalido("Elija una persona activa."));
        }
        p.setResponsableId(u == null ? null : u.getId());
        auditoria.registrar("Configuración", "Módulo " + p.getNombre(), "Responsable del módulo: " + (u == null ? "sin responsable" : u.getCorto()), "Exitoso");
    }

    // ------------------------------------------------------------------ grupos

    @Transactional
    public Long crearGrupo(String procesoId, String nombre) {
        Proceso p = proceso(procesoId);
        String n = nombre(nombre, 150);
        if (p.getGrupos().stream().anyMatch(g -> Textos.normalizar(g.getNombre()).equals(Textos.normalizar(n)))) {
            throw NegocioException.conflicto("Ya existe un grupo con ese nombre en el módulo.");
        }
        int sig = p.getGrupos().stream().mapToInt(g -> entero(g.getCodigo())).max().orElse(0) + 1;
        Grupo g = new Grupo();
        g.setProceso(p);
        g.setCodigo(String.valueOf(sig));
        g.setNombre(n);
        g.setOrden(p.getGrupos().stream().mapToInt(x -> x.getOrden() == null ? 0 : x.getOrden()).max().orElse(0) + 1);
        g.setActivo(true);
        p.getGrupos().add(g);
        grupos.save(g);
        formularios.crearParaGrupo(g); // su formulario propio parte del formulario base del proceso
        auditoria.registrar("Configuración", "Módulo " + p.getNombre(), "Grupo agregado: " + g.getCodigo() + ". " + n, "Exitoso");
        return g.getId();
    }

    @Transactional
    public void grupoActivo(Long id, boolean on) {
        Grupo g = grupos.findById(id).orElseThrow(() -> NegocioException.noEncontrado("El grupo no existe"));
        g.setActivo(on);
        auditoria.registrar("Configuración", "Grupo " + g.getCodigo() + ". " + g.getNombre(), on ? "Grupo activado" : "Grupo desactivado", "Exitoso");
    }

    // ------------------------------------------------------------------ subprocesos y categorías

    @Transactional
    public Long crearSubproceso(Long grupoId, String nombre) {
        Grupo g = grupos.findById(grupoId).orElseThrow(() -> NegocioException.noEncontrado("El grupo no existe"));
        String n = nombre(nombre, 200);
        if (g.getSubprocesos().stream().anyMatch(s -> Textos.normalizar(s.getNombre()).equals(Textos.normalizar(n)))) {
            throw NegocioException.conflicto("Ya existe un subproceso con ese nombre en el grupo.");
        }
        int sig = g.getSubprocesos().stream().mapToInt(s -> entero(s.getCodigo().substring(s.getCodigo().lastIndexOf('.') + 1))).max().orElse(0) + 1;
        Subproceso s = new Subproceso();
        s.setGrupo(g);
        s.setCodigo(g.getCodigo() + "." + sig);
        s.setNombre(n);
        s.setOrden(g.getSubprocesos().stream().mapToInt(x -> x.getOrden() == null ? 0 : x.getOrden()).max().orElse(0) + 1);
        s.setActivo(true);
        g.getSubprocesos().add(s);
        subprocesos.save(s);
        auditoria.registrar("Configuración", "Subproceso " + s.getCodigo(), "Subproceso creado: " + n, "Exitoso");
        return s.getId();
    }

    @Transactional
    public void renombrarSubproceso(Long id, String nombre) {
        Subproceso s = subproceso(id);
        String n = nombre(nombre, 200);
        if (s.getGrupo().getSubprocesos().stream().anyMatch(x -> !x.getId().equals(id) && Textos.normalizar(x.getNombre()).equals(Textos.normalizar(n)))) {
            throw NegocioException.conflicto("Ya existe un subproceso con ese nombre en el grupo.");
        }
        String antes = s.getNombre();
        s.setNombre(n);
        auditoria.registrar("Configuración", "Subproceso " + s.getCodigo(), "Nombre: «" + antes + "» → «" + n + "»", "Exitoso");
    }

    @Transactional
    public void subprocesoActivo(Long id, boolean on) {
        Subproceso s = subproceso(id);
        s.setActivo(on);
        auditoria.registrar("Configuración", "Subproceso " + s.getCodigo(), (on ? "Subproceso activado: " : "Subproceso desactivado: ") + s.getNombre(), "Exitoso");
    }

    @Transactional
    public void eliminarSubproceso(Long id) {
        Subproceso s = subproceso(id);
        long n = usos("subprocesoId", id);
        if (n > 0) {
            throw NegocioException.conflicto("«" + s.getNombre() + "» está en uso por " + n + (n == 1 ? " expediente" : " expedientes") + ": desactívelo en lugar de eliminarlo.");
        }
        Grupo g = s.getGrupo();
        g.getSubprocesos().remove(s);
        auditoria.registrar("Configuración", "Subproceso " + s.getCodigo(), "Subproceso eliminado: " + s.getNombre() + " (con " + s.getCategorias().size() + " categorías específicas)", "Exitoso");
    }

    @Transactional
    public Long crearCategoria(Long subprocesoId, String nombre) {
        Subproceso s = subproceso(subprocesoId);
        String n = nombre(nombre, 200);
        if (s.getCategorias().stream().anyMatch(c -> Textos.normalizar(c.getNombre()).equals(Textos.normalizar(n)))) {
            throw NegocioException.conflicto("Ya existe esa categoría en el subproceso.");
        }
        Categoria c = new Categoria();
        c.setSubproceso(s);
        c.setNombre(n);
        c.setOrden(s.getCategorias().stream().mapToInt(x -> x.getOrden() == null ? 0 : x.getOrden()).max().orElse(0) + 1);
        c.setActivo(true);
        s.getCategorias().add(c);
        categorias.save(c);
        auditoria.registrar("Configuración", "Subproceso " + s.getCodigo(), "Categoría agregada: " + n, "Exitoso");
        return c.getId();
    }

    @Transactional
    public void eliminarCategoria(Long id) {
        Categoria c = categorias.findById(id).orElseThrow(() -> NegocioException.noEncontrado("La categoría no existe"));
        long n = usos("categoriaId", id);
        if (n > 0) {
            throw NegocioException.conflicto("«" + c.getNombre() + "» está en uso por " + n + (n == 1 ? " expediente" : " expedientes") + "; no se puede quitar.");
        }
        Subproceso s = c.getSubproceso();
        s.getCategorias().remove(c);
        auditoria.registrar("Configuración", "Subproceso " + s.getCodigo(), "Categoría quitada: " + c.getNombre(), "Exitoso");
    }

    // ------------------------------------------------------------------ utilidades

    private Proceso proceso(String id) {
        return procesos.findById(id == null ? "" : id).orElseThrow(() -> NegocioException.noEncontrado("El módulo no existe"));
    }

    private Subproceso subproceso(Long id) {
        return subprocesos.findById(id).orElseThrow(() -> NegocioException.noEncontrado("El subproceso no existe"));
    }

    private static String nombre(String v, int max) {
        String n = v == null ? "" : v.trim().replaceAll("\\s+", " ");
        if (n.isEmpty()) {
            throw NegocioException.invalido("Indique un nombre.");
        }
        if (n.length() > max) {
            throw NegocioException.invalido("El nombre admite hasta " + max + " caracteres.");
        }
        return n;
    }

    private static int entero(String s) {
        try {
            return Integer.parseInt(s.trim());
        } catch (RuntimeException e) {
            return 0;
        }
    }
}
