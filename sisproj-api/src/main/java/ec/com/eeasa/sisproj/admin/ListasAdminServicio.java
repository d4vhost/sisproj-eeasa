package ec.com.eeasa.sisproj.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.Formulario;
import ec.com.eeasa.sisproj.catalogo.modelo.Lista;
import ec.com.eeasa.sisproj.catalogo.modelo.ListaItem;
import ec.com.eeasa.sisproj.catalogo.repositorio.FormularioRepositorio;
import ec.com.eeasa.sisproj.catalogo.repositorio.ListaRepositorio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.*;

/**
 * Administración › Listas de selección: las opciones que se eligen en lugar de escribir (autoridades, unidades judiciales, partes
 * frecuentes, tipos de plazo…). Se agregan, editan, activan, ordenan y quitan opciones; se crean listas propias para los campos de
 * «Configuración de formularios». Quitar una opción no cambia los expedientes que ya la usan (guardan el texto). Una lista del
 * sistema no se elimina, y una lista propia no se elimina mientras algún formulario la use.
 */
@Service
@RequiredArgsConstructor
public class ListasAdminServicio {

    private static final String GRUPO_PROPIAS = "Listas propias";

    private final ListaRepositorio listas;
    private final FormularioRepositorio formularios;
    private final AuditoriaServicio auditoria;
    private final ObjectMapper json;

    /** Dónde usan los formularios cada lista: id de lista → «Formulario › Campo». */
    @Transactional(readOnly = true)
    public Map<String, List<String>> usoEnFormularios() {
        Map<String, List<String>> r = new LinkedHashMap<>();
        for (Formulario f : formularios.findAllByOrderByProcesoIdAscGrupoIdAsc()) {
            if ("ANTERIOR".equals(f.getEstado())) {
                continue;
            }
            JsonNode d;
            try {
                d = json.readTree(f.getDefinicion() == null ? "{}" : f.getDefinicion());
            } catch (IOException e) {
                continue;
            }
            for (JsonNode sec : d.path("secciones")) {
                for (JsonNode c : sec.path("campos")) {
                    String l = c.path("lista").asText("");
                    if (!l.isEmpty()) {
                        String u = f.getNombre() + " › " + c.path("etiqueta").asText("");
                        List<String> lu = r.computeIfAbsent(l, k -> new ArrayList<>());
                        if (!lu.contains(u)) {
                            lu.add(u);
                        }
                    }
                }
            }
        }
        return r;
    }

    @Transactional
    public String crear(String nombre) {
        String n = texto(nombre, 120, "Indique un nombre.");
        nombreLibre(n, null);
        Lista l = new Lista();
        String id;
        do {
            id = "l" + Long.toString(System.currentTimeMillis(), 36);
        } while (listas.existsById(id));
        l.setId(id);
        l.setNombre(n);
        l.setGrupo(GRUPO_PROPIAS);
        l.setUso("Campos de «Configuración de formularios» que usen esta lista");
        l.setPermiteOtro(true);
        l.setSistema(false);
        l.setOrden(listas.findAll().stream().mapToInt(x -> x.getOrden() == null ? 0 : x.getOrden()).max().orElse(0) + 1);
        listas.save(l);
        registrar(l, "Lista creada");
        return id;
    }

    @Transactional
    public void renombrar(String id, String nombre) {
        Lista l = lista(id);
        String n = texto(nombre, 120, "Indique un nombre.");
        nombreLibre(n, id);
        String antes = l.getNombre();
        if (antes.equals(n)) {
            return;
        }
        l.setNombre(n);
        registrar(l, "Nombre: «" + antes + "» → «" + n + "»");
    }

    @Transactional
    public void eliminar(String id) {
        Lista l = lista(id);
        if (Boolean.TRUE.equals(l.getSistema())) {
            throw NegocioException.invalido("Las listas del sistema no se eliminan; puede desactivar sus opciones.");
        }
        List<String> u = usoEnFormularios().get(id);
        if (u != null && !u.isEmpty()) {
            throw NegocioException.conflicto("La lista «" + l.getNombre() + "» está en uso en: " + String.join(" · ", u)
                    + ". Cambie primero el origen de opciones de esos campos en «Configuración de formularios».");
        }
        listas.delete(l);
        auditoria.registrar("Configuración", "Lista «" + l.getNombre() + "»", "Lista eliminada (con " + l.getItems().size() + (l.getItems().size() == 1 ? " opción)" : " opciones)"), "Exitoso");
    }

    @Transactional
    public void permiteOtro(String id, boolean on) {
        Lista l = lista(id);
        l.setPermiteOtro(on);
        registrar(l, on ? "Permite «Otro»" : "No permite «Otro»");
    }

    @Transactional
    public Long agregar(String id, String valor, String extra) {
        Lista l = lista(id);
        String v = texto(valor, 250, "Escriba la opción.");
        if (l.getItems().stream().anyMatch(i -> Textos.normalizar(i.getValor()).equals(Textos.normalizar(v)))) {
            throw NegocioException.conflicto("Esa opción ya está en la lista.");
        }
        ListaItem it = nuevo(l, v);
        it.setExtra(l.getEtiquetaExtra() == null ? null : opcional(extra));
        listas.flush(); // la lista ya está gestionada: el flush persiste la opción nueva y le asigna su id
        registrar(l, "Opción agregada: " + v);
        return it.getId();
    }

    /** Agrega varias opciones (una por elemento), sin repetir las que ya están. Devuelve cuántas agregó. */
    @Transactional
    public int agregarVarias(String id, List<String> valores) {
        Lista l = lista(id);
        Set<String> hay = new HashSet<>();
        l.getItems().forEach(i -> hay.add(Textos.normalizar(i.getValor())));
        int n = 0;
        for (String x : valores == null ? Collections.<String>emptyList() : valores) {
            String v = x == null ? "" : x.trim().replaceAll("\\s+", " ");
            if (v.isEmpty() || v.length() > 250 || !hay.add(Textos.normalizar(v))) {
                continue;
            }
            nuevo(l, v);
            n++;
        }
        if (n > 0) {
            registrar(l, n + (n == 1 ? " opción agregada" : " opciones agregadas"));
        }
        return n;
    }

    /** Cambia el texto de la opción y, si la lista lo tiene, su dato extra (nulo = no cambiar). */
    @Transactional
    public void editar(String id, Long itemId, String valor, String extra) {
        Lista l = lista(id);
        ListaItem it = item(l, itemId);
        if (valor != null) {
            String v = texto(valor, 250, "La opción no puede quedar vacía.");
            if (!v.equals(it.getValor())) {
                if (l.getItems().stream().anyMatch(i -> !i.getId().equals(itemId) && Textos.normalizar(i.getValor()).equals(Textos.normalizar(v)))) {
                    throw NegocioException.conflicto("Esa opción ya está en la lista.");
                }
                it.setValor(v);
                registrar(l, "Opción editada: " + v);
            }
        }
        if (extra != null && l.getEtiquetaExtra() != null) {
            String x = opcional(extra);
            if (!Objects.equals(x, it.getExtra())) {
                it.setExtra(x);
                registrar(l, l.getEtiquetaExtra() + " de «" + it.getValor() + "»: " + (x == null ? "—" : x));
            }
        }
    }

    @Transactional
    public void activo(String id, Long itemId, boolean on) {
        Lista l = lista(id);
        ListaItem it = item(l, itemId);
        it.setActivo(on);
        registrar(l, (on ? "Opción activada: " : "Opción desactivada: ") + it.getValor());
    }

    /** Sube (-1) o baja (+1) una opción un lugar. */
    @Transactional
    public void mover(String id, Long itemId, int direccion) {
        Lista l = lista(id);
        List<ListaItem> its = l.getItems();
        int i = its.indexOf(item(l, itemId));
        int j = i + (direccion < 0 ? -1 : 1);
        if (j < 0 || j >= its.size()) {
            return;
        }
        Collections.swap(its, i, j);
        numerar(l);
    }

    @Transactional
    public void quitar(String id, Long itemId) {
        Lista l = lista(id);
        ListaItem it = item(l, itemId);
        l.getItems().remove(it);
        numerar(l);
        registrar(l, "Opción quitada: " + it.getValor());
    }

    // ------------------------------------------------------------------ utilidades

    private Lista lista(String id) {
        return listas.findById(id == null ? "" : id).orElseThrow(() -> NegocioException.noEncontrado("La lista no existe"));
    }

    private static ListaItem item(Lista l, Long itemId) {
        return l.getItems().stream().filter(i -> i.getId().equals(itemId)).findFirst()
                .orElseThrow(() -> NegocioException.noEncontrado("La opción no existe"));
    }

    private static ListaItem nuevo(Lista l, String v) {
        ListaItem it = new ListaItem();
        it.setValor(v);
        it.setActivo(true);
        it.setOrden(l.getItems().stream().mapToInt(x -> x.getOrden() == null ? 0 : x.getOrden()).max().orElse(0) + 1);
        l.getItems().add(it);
        return it;
    }

    private static void numerar(Lista l) {
        int n = 1;
        for (ListaItem i : l.getItems()) {
            i.setOrden(n++);
        }
    }

    private void nombreLibre(String n, String excepto) {
        boolean hay = listas.findAll().stream()
                .anyMatch(x -> !x.getId().equals(excepto) && Textos.normalizar(x.getNombre()).equals(Textos.normalizar(n)));
        if (hay) {
            throw NegocioException.conflicto("Ya existe una lista con ese nombre.");
        }
    }

    private void registrar(Lista l, String detalle) {
        auditoria.registrar("Configuración", "Lista «" + l.getNombre() + "»", detalle, "Exitoso");
    }

    private static String texto(String v, int max, String vacio) {
        String n = v == null ? "" : v.trim().replaceAll("\\s+", " ");
        if (n.isEmpty()) {
            throw NegocioException.invalido(vacio);
        }
        if (n.length() > max) {
            throw NegocioException.invalido("El texto admite hasta " + max + " caracteres.");
        }
        return n;
    }

    private static String opcional(String v) {
        String n = v == null ? "" : v.trim();
        if (n.length() > 250) {
            throw NegocioException.invalido("El dato admite hasta 250 caracteres.");
        }
        return n.isEmpty() ? null : n;
    }
}
