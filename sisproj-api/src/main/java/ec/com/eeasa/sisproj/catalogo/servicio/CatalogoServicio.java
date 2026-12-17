package ec.com.eeasa.sisproj.catalogo.servicio;

import com.fasterxml.jackson.databind.ObjectMapper;
import ec.com.eeasa.sisproj.catalogo.modelo.*;
import ec.com.eeasa.sisproj.catalogo.repositorio.*;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.usuarios.modelo.CargoResponsable;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.CargoResponsableRepositorio;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/** Catálogo de clasificación, listas, formularios, equipo y feriados (lectura para todas las pantallas). */
@Service
@RequiredArgsConstructor
public class CatalogoServicio {

    private final ProcesoRepositorio procesos;
    private final GrupoRepositorio grupos;
    private final SubprocesoRepositorio subprocesos;
    private final CategoriaRepositorio categorias;
    private final ListaRepositorio listas;
    private final FormularioRepositorio formularios;
    private final ParametroRepositorio parametros;
    private final FeriadoRepositorio feriados;
    private final UsuarioRepositorio usuarios;
    private final CargoResponsableRepositorio cargos;
    private final ObjectMapper json;

    @Transactional(readOnly = true)
    public CatalogoDto completo() {
        CatalogoDto c = new CatalogoDto();
        for (Proceso p : procesos.findAllByOrderByOrden()) {
            c.getProcesos().add(proceso(p));
        }
        for (Lista l : listas.findAllByOrderByOrdenAscNombreAsc()) {
            c.getListas().add(lista(l));
        }
        for (Formulario f : formularios.findByEstadoOrderByProcesoIdAscGrupoIdAsc("PUBLICADO")) { // borradores e historial: solo en Administración
            c.getFormularios().add(formulario(f));
        }
        for (Usuario u : usuarios.findAll()) {
            c.getUsuarios().add(usuario(u));
        }
        c.getUsuarios().sort(Comparator.comparing(CatalogoDto.UsuarioCortoDto::getNombre));
        for (CargoResponsable r : cargos.todos()) {
            CatalogoDto.CargoDto d = new CatalogoDto.CargoDto();
            d.setId(r.getId());
            d.setOrden(r.getOrden());
            d.setCargo(r.getCargo());
            d.setUsuarioId(r.getUsuario() == null ? null : r.getUsuario().getId());
            c.getCargos().add(d);
        }
        for (Feriado f : feriados.findAllByOrderByFecha()) {
            CatalogoDto.FeriadoDto d = new CatalogoDto.FeriadoDto();
            d.setFecha(f.getFecha());
            d.setNombre(f.getNombre());
            c.getFeriados().add(d);
        }
        for (Parametro p : parametros.findAll()) {
            c.getParametros().put(p.getClave(), p.getValor());
        }
        return c;
    }

    public static CatalogoDto.UsuarioCortoDto usuario(Usuario u) {
        CatalogoDto.UsuarioCortoDto d = new CatalogoDto.UsuarioCortoDto();
        d.setId(u.getId());
        d.setUsuario(u.getUsuario());
        d.setNombre(u.getNombre());
        d.setTitulo(u.getTitulo());
        d.setNombreCorto(u.getCorto());
        d.setCargo(u.getCargo());
        d.setColor(u.getColor());
        d.setRol(u.getRol());
        d.setCoordinador(Boolean.TRUE.equals(u.getCoordinador()));
        d.setActivo(Boolean.TRUE.equals(u.getActivo()));
        return d;
    }

    public CatalogoDto.ProcesoDto proceso(Proceso p) {
        CatalogoDto.ProcesoDto d = new CatalogoDto.ProcesoDto();
        d.setId(p.getId());
        d.setNumero(p.getNumero());
        d.setNombre(p.getNombre());
        d.setSigla(p.getSigla());
        d.setIcono(p.getIcono());
        d.setColor(p.getColor());
        d.setDescripcion(p.getDescripcion());
        d.setActivo(Boolean.TRUE.equals(p.getActivo()));
        d.setResponsableId(p.getResponsableId());
        d.setEtapas(p.getEtapas().stream().map(ProcesoEtapa::getNombre).collect(Collectors.toList()));
        for (Grupo g : p.getGrupos()) {
            CatalogoDto.GrupoDto gd = new CatalogoDto.GrupoDto();
            gd.setId(g.getId());
            gd.setCodigo(g.getCodigo());
            gd.setNombre(g.getNombre());
            gd.setActivo(Boolean.TRUE.equals(g.getActivo()));
            for (Subproceso s : g.getSubprocesos()) {
                CatalogoDto.SubprocesoDto sd = new CatalogoDto.SubprocesoDto();
                sd.setId(s.getId());
                sd.setCodigo(s.getCodigo());
                sd.setNombre(s.getNombre());
                sd.setSeguimientoTipo(s.getSeguimientoTipo());
                sd.setActivo(Boolean.TRUE.equals(s.getActivo()));
                sd.setSeguimientos(s.getSeguimientos().stream().map(SubprocesoSeguimiento::getNombre).collect(Collectors.toList()));
                for (Categoria k : s.getCategorias()) {
                    CatalogoDto.CategoriaDto kd = new CatalogoDto.CategoriaDto();
                    kd.setId(k.getId());
                    kd.setNombre(k.getNombre());
                    kd.setActivo(Boolean.TRUE.equals(k.getActivo()));
                    sd.getCategorias().add(kd);
                }
                gd.getSubprocesos().add(sd);
            }
            d.getGrupos().add(gd);
        }
        return d;
    }

    public CatalogoDto.ListaDto lista(Lista l) {
        CatalogoDto.ListaDto d = new CatalogoDto.ListaDto();
        d.setId(l.getId());
        d.setNombre(l.getNombre());
        d.setGrupo(l.getGrupo());
        d.setUso(l.getUso());
        d.setCampo(l.getCampo());
        d.setPalabras(l.getPalabras());
        d.setEtiquetaExtra(l.getEtiquetaExtra());
        d.setPermiteOtro(Boolean.TRUE.equals(l.getPermiteOtro()));
        d.setSistema(Boolean.TRUE.equals(l.getSistema()));
        for (ListaItem i : l.getItems()) {
            CatalogoDto.ItemDto id = new CatalogoDto.ItemDto();
            id.setId(i.getId());
            id.setValor(i.getValor());
            id.setExtra(i.getExtra());
            id.setActivo(Boolean.TRUE.equals(i.getActivo()));
            d.getItems().add(id);
        }
        return d;
    }

    public CatalogoDto.FormularioDto formulario(Formulario f) {
        CatalogoDto.FormularioDto d = new CatalogoDto.FormularioDto();
        d.setId(f.getId());
        d.setProcesoId(f.getProcesoId());
        d.setGrupoId(f.getGrupoId());
        d.setNombre(f.getNombre());
        d.setVersion(f.getVersion() == null ? 1 : f.getVersion());
        d.setEstado(f.getEstado());
        try {
            d.setDefinicion(json.readTree(f.getDefinicion() == null ? "{}" : f.getDefinicion()));
        } catch (IOException e) {
            throw new IllegalStateException("Formulario " + f.getId() + " con definición inválida", e);
        }
        return d;
    }

    // ------------------------------------------------------------------ utilidades para otros módulos

    @Transactional(readOnly = true)
    public Proceso proceso(String id) {
        return procesos.findById(id).orElseThrow(() -> NegocioException.invalido("El proceso «" + id + "» no existe"));
    }

    @Transactional(readOnly = true)
    public Grupo grupo(Long id) {
        return grupos.findById(id).orElseThrow(() -> NegocioException.invalido("El grupo no existe"));
    }

    @Transactional(readOnly = true)
    public Subproceso subproceso(Long id) {
        return id == null ? null : subprocesos.findById(id).orElseThrow(() -> NegocioException.invalido("El subproceso no existe"));
    }

    @Transactional(readOnly = true)
    public Categoria categoria(Long id) {
        return id == null ? null : categorias.findById(id).orElseThrow(() -> NegocioException.invalido("La categoría no existe"));
    }

    /** Clasificación legible: «02 · Jurisdiccional › 1. Procesos… › 1.1. Conflictos… › Demandas…». */
    @Transactional(readOnly = true)
    public List<String> ruta(String procesoId, Long grupoId, Long subprocesoId, Long categoriaId) {
        List<String> r = new ArrayList<>();
        Proceso p = proceso(procesoId);
        r.add(p.getNumero() + " · " + p.getNombre());
        if (grupoId != null) {
            Grupo g = grupo(grupoId);
            r.add(g.getCodigo() + ". " + g.getNombre());
        }
        Subproceso s = subproceso(subprocesoId);
        if (s != null) {
            r.add(s.getCodigo() + ". " + s.getNombre());
        }
        Categoria k = categoria(categoriaId);
        if (k != null) {
            r.add(k.getNombre());
        }
        return r;
    }

    /** Procesos jurídicos activos, en su orden (Reportes). */
    @Transactional(readOnly = true)
    public List<Proceso> procesosActivos() {
        return procesos.findAllByOrderByOrden().stream().filter(p -> !Boolean.FALSE.equals(p.getActivo())).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Set<LocalDate> fechasFeriado() {
        return feriados.findAll().stream().map(Feriado::getFecha).collect(Collectors.toSet());
    }

    @Transactional(readOnly = true)
    public String parametro(String clave, String defecto) {
        return parametros.findById(clave).map(Parametro::getValor).filter(v -> !v.trim().isEmpty()).orElse(defecto);
    }
}
