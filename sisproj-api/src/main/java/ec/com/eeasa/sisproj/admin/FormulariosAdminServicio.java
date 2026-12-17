package ec.com.eeasa.sisproj.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.Formulario;
import ec.com.eeasa.sisproj.catalogo.modelo.Grupo;
import ec.com.eeasa.sisproj.catalogo.repositorio.FormularioRepositorio;
import ec.com.eeasa.sisproj.catalogo.repositorio.GrupoRepositorio;
import ec.com.eeasa.sisproj.catalogo.repositorio.ListaRepositorio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.seguridad.SesionActual;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Administración › Configuración de formularios: los campos propios de cada grupo del catálogo (los datos generales y la
 * clasificación V2 los pone el asistente). Los cambios se guardan como borrador (uno por grupo) y solo se aplican al publicar:
 * la versión publicada es la que usan la creación y la edición de expedientes; las anteriores quedan en el historial y se pueden
 * restaurar como borrador. Los datos ya registrados en expedientes se conservan (se guardan por la clave del campo).
 */
@Service
@RequiredArgsConstructor
public class FormulariosAdminServicio {

    public static final String PUBLICADO = "PUBLICADO";
    public static final String BORRADOR = "BORRADOR";
    public static final String ANTERIOR = "ANTERIOR";

    private static final Set<String> TIPOS = new HashSet<>(Arrays.asList(
            "text", "textarea", "number", "money", "date", "datetime", "select", "multi", "check", "user", "file", "causa", "id", "email", "phone"));
    private static final Set<String> ANCHOS = new HashSet<>(Arrays.asList("c3", "c4", "c6", "c12"));
    /** Los campos configurables no pueden duplicar ni sustituir la jerarquía oficial del catálogo V2. */
    private static final Pattern CHOQUE = Pattern.compile("^\\s*(proceso|macroproceso|grupo|subproceso|categor[ií]a|subcategor[ií]a)(?![\\p{L}\\p{N}])",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern CLAVE = Pattern.compile("[A-Za-z0-9_]{1,40}");
    private static final int MAX_DEFINICION = 300_000;

    private final FormularioRepositorio formularios;
    private final GrupoRepositorio grupos;
    private final ListaRepositorio listas;
    private final UsuarioRepositorio usuarios;
    private final AuditoriaServicio auditoria;
    private final ObjectMapper json;

    /** Por grupo: versión publicada y si tiene cambios sin publicar (para el árbol). */
    @Data
    public static class Estado {
        private Long grupoId;
        private int version;
        private boolean borrador;
    }

    @Data
    public static class Version {
        private int version;
        private String estado;
        private LocalDateTime fecha;
        private String usuario;
        private String resumen;
    }

    /** Lo que necesita el editor: la versión publicada, el borrador (si hay) y el historial. */
    @Data
    public static class Editor {
        private Long grupoId;
        private String procesoId;
        private String nombre;
        private int version;
        private LocalDateTime fecha;
        private String publicadoPor;
        private JsonNode publicada;
        private String nombreBorrador;
        private JsonNode borrador;
        private List<Version> versiones = new ArrayList<>();
    }

    @Transactional(readOnly = true)
    public List<Estado> estados() {
        Map<Long, Estado> r = new LinkedHashMap<>();
        for (Formulario f : formularios.findAllByOrderByProcesoIdAscGrupoIdAsc()) {
            if (f.getGrupoId() == null || ANTERIOR.equals(f.getEstado())) {
                continue;
            }
            Estado e = r.computeIfAbsent(f.getGrupoId(), k -> {
                Estado x = new Estado();
                x.setGrupoId(k);
                return x;
            });
            if (PUBLICADO.equals(f.getEstado())) {
                e.setVersion(f.getVersion());
            } else {
                e.setBorrador(true);
            }
        }
        return new ArrayList<>(r.values());
    }

    @Transactional
    public Editor editor(Long grupoId) {
        Grupo g = grupo(grupoId);
        Formulario pub = publicada(g);
        Formulario bor = borrador(g);
        Editor e = new Editor();
        e.setGrupoId(g.getId());
        e.setProcesoId(pub.getProcesoId());
        e.setNombre(pub.getNombre());
        e.setVersion(pub.getVersion());
        e.setFecha(pub.getFechaModificacion());
        e.setPublicadoPor(pub.getPublicadoPor());
        e.setPublicada(leer(pub));
        if (bor != null) {
            e.setNombreBorrador(bor.getNombre());
            e.setBorrador(leer(bor));
        }
        for (Formulario f : formularios.findByProcesoIdAndGrupoIdOrderByVersionDescIdDesc(g.getProceso().getId(), g.getId())) {
            if (BORRADOR.equals(f.getEstado())) {
                continue;
            }
            Version v = new Version();
            v.setVersion(f.getVersion());
            v.setEstado(f.getEstado());
            v.setFecha(f.getFechaModificacion());
            v.setUsuario(f.getPublicadoPor());
            v.setResumen(f.getResumen());
            e.getVersiones().add(v);
        }
        return e;
    }

    /** Guarda los cambios como borrador (no afecta a los expedientes hasta publicar). */
    @Transactional
    public void guardarBorrador(Long grupoId, String nombre, JsonNode definicion) {
        Grupo g = grupo(grupoId);
        Formulario pub = publicada(g);
        String n = nombre == null ? "" : nombre.trim().replaceAll("\\s+", " ");
        if (n.isEmpty() || n.length() > 200) {
            throw NegocioException.invalido(n.isEmpty() ? "Indique el nombre del formulario." : "El nombre admite hasta 200 caracteres.");
        }
        String d = validar(definicion);
        Formulario b = borrador(g);
        if (b == null) {
            b = new Formulario();
            b.setProcesoId(pub.getProcesoId());
            b.setGrupoId(g.getId());
            b.setEstado(BORRADOR);
        }
        b.setVersion(pub.getVersion() + 1);
        b.setNombre(n);
        b.setDefinicion(d);
        b.setFechaModificacion(LocalDateTime.now());
        formularios.save(b);
    }

    @Transactional
    public void descartar(Long grupoId) {
        Grupo g = grupo(grupoId);
        Formulario b = borrador(g);
        if (b != null) {
            formularios.delete(b);
            auditoria.registrar("Configuración", "Formulario «" + publicada(g).getNombre() + "»", "Cambios sin publicar descartados", "Exitoso");
        }
    }

    /** Publica el borrador como versión nueva; devuelve su número. */
    @Transactional
    public int publicar(Long grupoId) {
        Grupo g = grupo(grupoId);
        Formulario pub = publicada(g);
        Formulario b = borrador(g);
        if (b == null) {
            throw NegocioException.invalido("No hay cambios para publicar.");
        }
        JsonNode d = leer(b);
        List<String> choque = new ArrayList<>();
        for (JsonNode c : campos(d).values()) {
            if (CHOQUE.matcher(c.path("etiqueta").asText("")).find()) {
                choque.add("«" + c.path("etiqueta").asText("") + "»");
            }
            String l = c.path("lista").asText("");
            if (!l.isEmpty() && !listas.existsById(l)) {
                throw NegocioException.invalido("El campo «" + c.path("etiqueta").asText("") + "» usa una lista que ya no existe; elija otro origen de opciones.");
            }
        }
        if (!choque.isEmpty()) {
            throw NegocioException.conflicto("Los campos " + String.join(", ", choque) + " repiten la jerarquía oficial del catálogo V2 (proceso, grupo, "
                    + "subproceso o categoría). Esa clasificación se registra con las listas oficiales; renombre o elimine estos campos antes de publicar.");
        }
        String resumen = resumen(pub, b);
        pub.setEstado(ANTERIOR);
        formularios.saveAndFlush(pub);
        b.setEstado(PUBLICADO);
        b.setVersion(pub.getVersion() + 1);
        b.setFechaModificacion(LocalDateTime.now());
        b.setPublicadoPor(quien());
        b.setResumen(resumen);
        formularios.save(b);
        auditoria.registrar("Configuración", "Formulario «" + b.getNombre() + "»", "Versión " + b.getVersion() + " publicada: " + resumen, "Exitoso");
        return b.getVersion();
    }

    /** Copia una versión del historial al borrador (para revisarla y publicarla de nuevo). */
    @Transactional
    public void restaurar(Long grupoId, int version) {
        Grupo g = grupo(grupoId);
        Formulario v = formularios.findByProcesoIdAndGrupoIdOrderByVersionDescIdDesc(g.getProceso().getId(), g.getId()).stream()
                .filter(f -> !BORRADOR.equals(f.getEstado()) && f.getVersion() == version).findFirst()
                .orElseThrow(() -> NegocioException.noEncontrado("La versión no existe"));
        guardarBorrador(grupoId, v.getNombre(), leer(v));
        auditoria.registrar("Configuración", "Formulario «" + v.getNombre() + "»", "Versión " + version + " restaurada como borrador", "Exitoso");
    }

    /** Formulario propio de un grupo nuevo: copia del formulario base de su proceso. */
    @Transactional
    public void crearParaGrupo(Grupo g) {
        publicada(g);
    }

    // ------------------------------------------------------------------ utilidades

    private Grupo grupo(Long id) {
        return grupos.findById(id).orElseThrow(() -> NegocioException.noEncontrado("El grupo no existe"));
    }

    /** Versión publicada del grupo; si el grupo aún no tiene formulario propio, se crea copiando el del proceso. */
    private Formulario publicada(Grupo g) {
        List<Formulario> l = formularios.findByProcesoIdAndGrupoIdOrderByVersionDescIdDesc(g.getProceso().getId(), g.getId());
        Optional<Formulario> p = l.stream().filter(f -> PUBLICADO.equals(f.getEstado())).findFirst();
        if (p.isPresent()) {
            return p.get();
        }
        Formulario base = formularios.findByProcesoIdAndGrupoIdIsNullAndEstado(g.getProceso().getId(), PUBLICADO).stream().findFirst().orElse(null);
        Formulario f = new Formulario();
        f.setProcesoId(g.getProceso().getId());
        f.setGrupoId(g.getId());
        f.setNombre(g.getCodigo() + ". " + g.getNombre());
        f.setVersion(1);
        f.setEstado(PUBLICADO);
        f.setDefinicion(base == null ? "{\"secciones\":[{\"titulo\":\"Datos específicos del proceso\",\"campos\":[]}]}" : base.getDefinicion());
        f.setFechaModificacion(LocalDateTime.now());
        f.setResumen("Versión inicial.");
        return formularios.save(f);
    }

    private Formulario borrador(Grupo g) {
        return formularios.findByProcesoIdAndGrupoIdOrderByVersionDescIdDesc(g.getProceso().getId(), g.getId()).stream()
                .filter(f -> BORRADOR.equals(f.getEstado())).findFirst().orElse(null);
    }

    private JsonNode leer(Formulario f) {
        try {
            return json.readTree(f.getDefinicion() == null ? "{}" : f.getDefinicion());
        } catch (IOException e) {
            return json.createObjectNode();
        }
    }

    /** Comprueba la forma de la definición (secciones, campos, claves únicas, tipos y anchos conocidos) y la devuelve como texto. */
    private String validar(JsonNode d) {
        if (d == null || !d.path("secciones").isArray()) {
            throw NegocioException.invalido("El formulario no es válido.");
        }
        Set<String> claves = new HashSet<>();
        for (JsonNode s : d.path("secciones")) {
            if (s.path("titulo").asText("").length() > 120 || !s.path("campos").isArray()) {
                throw NegocioException.invalido("Hay una sección que no es válida.");
            }
            for (JsonNode c : s.path("campos")) {
                String et = c.path("etiqueta").asText("").trim();
                if (!CLAVE.matcher(c.path("clave").asText("")).matches() || !claves.add(c.path("clave").asText(""))) {
                    throw NegocioException.invalido("El campo «" + et + "» no tiene una clave válida.");
                }
                if (et.isEmpty() || et.length() > 200) {
                    throw NegocioException.invalido("Cada campo necesita una etiqueta (hasta 200 caracteres).");
                }
                if (!TIPOS.contains(c.path("tipo").asText("text")) || (c.has("ancho") && !ANCHOS.contains(c.path("ancho").asText()))) {
                    throw NegocioException.invalido("El campo «" + et + "» tiene un tipo o un ancho que no se reconoce.");
                }
            }
        }
        String t = d.toString();
        if (t.length() > MAX_DEFINICION) {
            throw NegocioException.invalido("El formulario es demasiado grande.");
        }
        return t;
    }

    private static Map<String, JsonNode> campos(JsonNode d) {
        Map<String, JsonNode> r = new LinkedHashMap<>();
        for (JsonNode s : d.path("secciones")) {
            for (JsonNode c : s.path("campos")) {
                r.put(c.path("clave").asText(""), c);
            }
        }
        return r;
    }

    /** Qué cambió entre la versión publicada y el borrador, en pocas palabras. */
    private String resumen(Formulario antes, Formulario despues) {
        JsonNode da = leer(antes), dd = leer(despues);
        Map<String, JsonNode> a = campos(da), d = campos(dd);
        List<String> l = new ArrayList<>();
        if (!Objects.equals(antes.getNombre(), despues.getNombre())) {
            l.add("Nombre: «" + antes.getNombre() + "» → «" + despues.getNombre() + "».");
        }
        d.forEach((k, c) -> {
            if (!a.containsKey(k)) {
                l.add("Se agregó «" + et(c) + "».");
            }
        });
        a.forEach((k, c) -> {
            if (!d.containsKey(k)) {
                l.add("Se quitó «" + et(c) + "».");
            }
        });
        d.forEach((k, y) -> {
            JsonNode x = a.get(k);
            if (x == null) {
                return;
            }
            if (!et(x).equals(et(y))) {
                l.add("«" + et(x) + "» ahora se llama «" + et(y) + "».");
            }
            if (x.path("requerido").asBoolean(false) != y.path("requerido").asBoolean(false)) {
                l.add("Campo «" + et(y) + "» " + (y.path("requerido").asBoolean(false) ? "obligatorio." : "opcional."));
            }
            if (x.path("activo").asBoolean(true) != y.path("activo").asBoolean(true)) {
                l.add("Campo «" + et(y) + "» " + (y.path("activo").asBoolean(true) ? "activado." : "desactivado."));
            }
        });
        if (l.isEmpty()) {
            l.add(da.equals(dd) ? "Sin cambios en los campos." : "Cambios de diseño (orden, secciones, anchos u opciones).");
        }
        String r = String.join(" ", l.subList(0, Math.min(4, l.size())));
        if (l.size() > 4) {
            r += " Y " + (l.size() - 4) + (l.size() - 4 == 1 ? " cambio más." : " cambios más.");
        }
        return r.length() > 1000 ? r.substring(0, 997) + "…" : r;
    }

    private static String et(JsonNode c) {
        return c.path("etiqueta").asText("");
    }

    private String quien() {
        Long id = SesionActual.get().getId();
        return usuarios.findById(id).map(u -> u.getCorto()).orElse(SesionActual.get().getNombre());
    }
}
