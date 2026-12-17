package ec.com.eeasa.sisproj.admin;

import ec.com.eeasa.sisproj.auditoria.Auditoria;
import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.Proceso;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Fechas;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.reportes.Tabla;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.usuarios.modelo.Rol;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Administración › Usuarios y permisos: cuentas (registrar, editar, activar o desactivar, contraseña temporal), roles con su matriz de
 * permisos y la auditoría. Mientras no haya correo, la contraseña temporal se muestra una sola vez al administrador, que la entrega;
 * la persona debe cambiarla al ingresar.
 */
@Service
@RequiredArgsConstructor
public class UsuariosAdminServicio {

    private static final String DOMINIO = "@eeasa.com.ec";
    private static final Set<String> FINALES = new HashSet<>(Arrays.asList(Expediente.RESUELTO, Expediente.ARCHIVADO));
    private static final String[] COLORES = {"#2C6DA0", "#9400BF", "#58AA00", "#E50000", "#A86400", "#15428B", "#646464"};
    private static final SecureRandom AZAR = new SecureRandom();

    private final UsuarioRepositorio usuarios;
    private final Rol.Repositorio roles;
    private final ExpedienteRepositorio expedientes;
    private final CatalogoServicio catalogo;
    private final PasswordEncoder claves;
    private final AuditoriaServicio auditoria;
    private final AuditoriaServicio.Repositorio auditorias;

    // ------------------------------------------------------------------ usuarios

    @Data
    public static class UsuarioAdmin {
        private Long id;
        private String usuario;
        private String nombre;
        private String titulo;
        private String nombreCorto;
        private String cargo;
        private String rol;
        private String rolNombre;
        private boolean coordinador;
        private String correo;
        private String usuarioSissol;
        private String color;
        private boolean activo;
        private LocalDateTime ultimoIngreso;
        private List<String> procesos = new ArrayList<>();
        /** Expedientes en gestión de los que es responsable (para avisar al desactivar la cuenta). */
        private long expedientesActivos;
        private boolean claveTemporal;
    }

    @Data
    public static class Solicitud {
        private String nombre;
        private String titulo;
        private String correo;
        private String cargo;
        private String rol;
        private String usuarioSissol;
        private Boolean coordinador;
        private List<String> procesos = new ArrayList<>();
        /** Al registrar: enviar la contraseña temporal al correo institucional («Enviar correo de activación»). */
        private Boolean enviarCorreo;
    }

    /** Resultado de crear la cuenta o restablecer la contraseña: la temporal se muestra una sola vez. */
    @Data
    public static class ClaveTemporal {
        private UsuarioAdmin usuario;
        /** Solo si no se envió por correo: se muestra una vez. */
        private String clave;
        /** Correo al que se envió la contraseña temporal. */
        private String enviadoA;
        /** Por qué no se envió por correo, si se pidió. */
        private String aviso;
    }

    @Transactional(readOnly = true)
    public List<UsuarioAdmin> listar() {
        Map<String, String> nombresRol = roles.findAll().stream().collect(Collectors.toMap(Rol::getCodigo, Rol::getNombre));
        Map<Long, Long> activos = expedientes.findAll().stream().filter(e -> !FINALES.contains(e.getEstado()) && e.getResponsableId() != null)
                .collect(Collectors.groupingBy(Expediente::getResponsableId, Collectors.counting()));
        return usuarios.findAll().stream().sorted(Comparator.comparing((Usuario u) -> !Boolean.TRUE.equals(u.getActivo())).thenComparing(Usuario::getNombre))
                .map(u -> dto(u, nombresRol, activos)).collect(Collectors.toList());
    }

    private UsuarioAdmin dto(Usuario u, Map<String, String> nombresRol, Map<Long, Long> activos) {
        UsuarioAdmin d = new UsuarioAdmin();
        d.setId(u.getId());
        d.setUsuario(u.getUsuario());
        d.setNombre(u.getNombre());
        d.setTitulo(u.getTitulo());
        d.setNombreCorto(u.getCorto());
        d.setCargo(u.getCargo());
        d.setRol(u.getRol());
        d.setRolNombre(nombresRol.getOrDefault(u.getRol(), u.getRol()));
        d.setCoordinador(Boolean.TRUE.equals(u.getCoordinador()));
        d.setCorreo(u.getCorreo());
        d.setUsuarioSissol(u.getUsuarioSissol());
        d.setColor(u.getColor());
        d.setActivo(Boolean.TRUE.equals(u.getActivo()));
        d.setUltimoIngreso(u.getUltimoIngreso());
        Set<String> orden = catalogo.procesosActivos().stream().map(Proceso::getId).collect(Collectors.toCollection(LinkedHashSet::new));
        d.setProcesos(orden.stream().filter(u.getProcesos()::contains).collect(Collectors.toList()));
        d.setExpedientesActivos(activos.getOrDefault(u.getId(), 0L));
        d.setClaveTemporal(Boolean.TRUE.equals(u.getCambiarClave()));
        return d;
    }

    private UsuarioAdmin dto(Usuario u) {
        Map<String, String> nombresRol = roles.findAll().stream().collect(Collectors.toMap(Rol::getCodigo, Rol::getNombre));
        long n = expedientes.findAll().stream().filter(e -> u.getId().equals(e.getResponsableId()) && !FINALES.contains(e.getEstado())).count();
        return dto(u, nombresRol, Collections.singletonMap(u.getId(), n));
    }

    @Transactional
    public ClaveTemporal crear(Solicitud s) {
        String correo = Textos.vacio(s.getCorreo()) ? "" : s.getCorreo().trim().toLowerCase();
        if (!correo.matches("[a-z0-9._-]+" + DOMINIO.replace(".", "\\."))) {
            throw NegocioException.invalido("Use un correo @eeasa.com.ec válido.");
        }
        if (usuarios.findByCorreoIgnoreCase(correo).isPresent()) {
            throw NegocioException.conflicto("Ya existe un usuario con este correo.");
        }
        String login = correo.substring(0, correo.indexOf('@'));
        if (usuarios.findByUsuarioIgnoreCase(login).isPresent()) {
            throw NegocioException.conflicto("Ya existe la cuenta «" + login + "».");
        }
        Usuario u = new Usuario();
        u.setUsuario(login);
        u.setCorreo(correo);
        u.setColor(COLORES[(int) (usuarios.count() % COLORES.length)]);
        aplicar(u, s);
        String clave = temporal();
        u.setClaveHash(claves.encode(clave));
        u.setCambiarClave(true);
        usuarios.save(u);
        auditoria.registrar("Usuarios", login, "Usuario registrado · " + u.getNombre() + " · rol " + nombreRol(u.getRol()) + modulos(u), "Exitoso");
        ClaveTemporal r = new ClaveTemporal();
        r.setUsuario(dto(u));
        r.setClave(clave);
        return r;
    }

    @Transactional
    public UsuarioAdmin editar(Long id, Solicitud s, UsuarioSesion yo) {
        Usuario u = cuenta(id);
        if (u.getId().equals(yo.getId()) && Usuario.ROL_ADMIN.equals(u.getRol()) && !Usuario.ROL_ADMIN.equals(s.getRol())) {
            throw NegocioException.invalido("No puede quitarse a sí mismo el rol Administrador.");
        }
        aplicar(u, s);
        auditoria.registrar("Usuarios", u.getUsuario(), "Datos de la cuenta actualizados · rol " + nombreRol(u.getRol()) + modulos(u), "Exitoso");
        return dto(u);
    }

    /** Nombre, título, cargo, rol, módulos y usuario de la SISSOL (el correo y el usuario no cambian). */
    private void aplicar(Usuario u, Solicitud s) {
        String n = s.getNombre() == null ? "" : s.getNombre().trim().replaceAll("\\s+", " ");
        if (n.isEmpty() || !n.matches("[\\p{L} .'-]+")) {
            throw NegocioException.invalido("Ingrese los nombres completos (solo letras).");
        }
        if (!Textos.vacio(s.getCargo()) && !s.getCargo().trim().matches("[\\p{L} .,'()-]+")) {
            throw NegocioException.invalido("El cargo solo lleva letras.");
        }
        Rol rol = roles.findById(s.getRol() == null ? "" : s.getRol()).orElseThrow(() -> NegocioException.invalido("Elija un rol."));
        Set<String> validos = catalogo.procesosActivos().stream().map(Proceso::getId).collect(Collectors.toSet());
        List<String> procs = s.getProcesos() == null ? Collections.emptyList() : s.getProcesos();
        if (!validos.containsAll(procs)) {
            throw NegocioException.invalido("Módulo no válido.");
        }
        String titulo = Textos.vacio(s.getTitulo()) ? null : s.getTitulo().trim();
        // el nombre corto se rehace solo si cambió el nombre o el título (los de las cuentas existentes se respetan)
        if (u.getNombreCorto() == null || !n.equals(u.getNombre()) || !Objects.equals(titulo, u.getTitulo())) {
            u.setNombreCorto(corto(titulo, n));
        }
        u.setNombre(n);
        u.setTitulo(titulo);
        u.setCargo(Textos.vacio(s.getCargo()) ? null : s.getCargo().trim());
        u.setRol(rol.getCodigo());
        if (s.getCoordinador() != null) {
            u.setCoordinador(s.getCoordinador());
        }
        u.setUsuarioSissol(Textos.vacio(s.getUsuarioSissol()) ? null : s.getUsuarioSissol().trim().toUpperCase());
        u.getProcesos().clear();
        u.getProcesos().addAll(procs);
    }

    /**
     * «Ab. M. Morales»: título, inicial del primer nombre y el primer apellido. Con cuatro términos o más, el primer apellido es el
     * tercero (dos nombres y dos apellidos); con dos o tres, el segundo (un nombre y uno o dos apellidos).
     */
    static String corto(String titulo, String nombre) {
        String[] p = nombre.split(" ");
        String s = p.length < 2 ? nombre : p[0].charAt(0) + ". " + (p.length >= 4 ? p[2] : p[1]);
        return (titulo == null ? "" : titulo + " ") + s;
    }

    @Transactional
    public UsuarioAdmin activar(Long id, boolean activo, UsuarioSesion yo) {
        Usuario u = cuenta(id);
        if (u.getId().equals(yo.getId())) {
            throw NegocioException.invalido("No puede desactivar su propia cuenta.");
        }
        u.setActivo(activo);
        if (activo) {
            u.setIntentosFallidos(0);
            u.setBloqueadoHasta(null);
        }
        auditoria.registrar("Usuarios", u.getUsuario(), activo ? "Cuenta activada" : "Cuenta desactivada", "Exitoso");
        return dto(u);
    }

    @Transactional
    public ClaveTemporal restablecer(Long id) {
        Usuario u = cuenta(id);
        String clave = temporal();
        u.setClaveHash(claves.encode(clave));
        u.setCambiarClave(true);
        u.setIntentosFallidos(0);
        u.setBloqueadoHasta(null);
        auditoria.registrar("Usuarios", u.getUsuario(), "Contraseña restablecida (temporal)", "Exitoso");
        ClaveTemporal r = new ClaveTemporal();
        r.setUsuario(dto(u));
        r.setClave(clave);
        return r;
    }

    private String nombreRol(String codigo) {
        return roles.findById(codigo == null ? "" : codigo).map(Rol::getNombre).orElse(codigo);
    }

    /** « · módulos ADM, JUR» en el orden del catálogo (vacío si no tiene ninguno). */
    private String modulos(Usuario u) {
        List<String> l = catalogo.procesosActivos().stream().map(Proceso::getId).filter(u.getProcesos()::contains).collect(Collectors.toList());
        return l.isEmpty() ? " · sin módulos" : " · módulos " + String.join(", ", l);
    }

    /** «Editar cualquier expediente», «Módulo Fiscalía»… (la clave si no se conoce). */
    private String nombrePermiso(String k) {
        if (k.startsWith("mod.")) {
            Proceso p = catalogo.procesosActivos().stream().filter(x -> x.getId().equals(k.substring(4))).findFirst().orElse(null);
            return p == null ? k : "Módulo " + p.getNombre();
        }
        return Permisos.FIJOS.stream().flatMap(g -> g.getItems().stream()).filter(x -> x.getK().equals(k)).map(Permisos.Permiso::getL).findFirst().orElse(k);
    }

    private Usuario cuenta(Long id) {
        return usuarios.findById(id).orElseThrow(() -> NegocioException.noEncontrado("La cuenta no existe"));
    }

    /** 10 caracteres sin los que se confunden (0/O, 1/l/I), con letras y números. */
    private static String temporal() {
        String l = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ", d = "23456789", t = l + d;
        StringBuilder sb = new StringBuilder();
        sb.append(l.charAt(AZAR.nextInt(l.length()))).append(d.charAt(AZAR.nextInt(d.length())));
        while (sb.length() < 10) {
            sb.append(t.charAt(AZAR.nextInt(t.length())));
        }
        List<Character> c = sb.chars().mapToObj(x -> (char) x).collect(Collectors.toList());
        Collections.shuffle(c, AZAR);
        return c.stream().map(String::valueOf).collect(Collectors.joining());
    }

    @Transactional(readOnly = true)
    public Tabla tablaUsuarios() {
        Tabla t = new Tabla("Usuarios del SISPROJ").columnas("Nombre", "Usuario", "Correo institucional", "Cargo", "Rol", "Módulos", "Último acceso", "Cuenta");
        for (UsuarioAdmin u : listar()) {
            t.fila(u.getNombre(), u.getUsuario(), u.getCorreo(), u.getCargo(), u.getRolNombre(), String.join(", ", u.getProcesos()),
                    u.getUltimoIngreso() == null ? "Nunca" : Fechas.fdt(u.getUltimoIngreso()), u.isActivo() ? "Activa" : "Inactiva");
        }
        return t;
    }

    // ------------------------------------------------------------------ roles y permisos

    @Data
    public static class RolDto {
        private String codigo;
        private String nombre;
        private String descripcion;
        private boolean sistema;
        private boolean bloqueado;
        private List<String> permisos = new ArrayList<>();
        private long usuarios;
    }

    @Data
    public static class Matriz {
        private List<Permisos.Grupo> grupos = new ArrayList<>();
        private List<RolDto> roles = new ArrayList<>();
    }

    @Transactional(readOnly = true)
    public Matriz matriz() {
        List<Proceso> procs = catalogo.procesosActivos();
        Matriz m = new Matriz();
        m.getGrupos().add(new Permisos.Grupo("Acceso a módulos",
                procs.stream().map(p -> new Permisos.Permiso("mod." + p.getId(), "Módulo " + p.getNombre())).collect(Collectors.toList())));
        m.getGrupos().addAll(Permisos.FIJOS);
        List<String> todas = Permisos.claves(procs.stream().map(Proceso::getId).collect(Collectors.toList()));
        Map<String, Long> cuantos = usuarios.findAll().stream().collect(Collectors.groupingBy(Usuario::getRol, Collectors.counting()));
        roles.findAll().stream().sorted(Comparator.comparing((Rol r) -> !Boolean.TRUE.equals(r.getSistema())).thenComparing(r -> !Usuario.ROL_ADMIN.equals(r.getCodigo()))
                .thenComparing(Rol::getNombre)).forEach(r -> {
            RolDto d = new RolDto();
            d.setCodigo(r.getCodigo());
            d.setNombre(r.getNombre());
            d.setDescripcion(r.getDescripcion());
            d.setSistema(Boolean.TRUE.equals(r.getSistema()));
            d.setBloqueado(Usuario.ROL_ADMIN.equals(r.getCodigo()));
            d.setPermisos(d.isBloqueado() ? todas : todas.stream().filter(r.getPermisos()::contains).collect(Collectors.toList()));
            d.setUsuarios(cuantos.getOrDefault(r.getCodigo(), 0L));
            m.getRoles().add(d);
        });
        return m;
    }

    @Transactional
    public void permiso(String rol, String permiso, boolean on) {
        if (Usuario.ROL_ADMIN.equals(rol)) {
            throw NegocioException.invalido("El rol Administrador no puede reducirse.");
        }
        Rol r = roles.findById(rol).orElseThrow(() -> NegocioException.noEncontrado("El rol no existe"));
        if (!Permisos.claves(catalogo.procesosActivos().stream().map(Proceso::getId).collect(Collectors.toList())).contains(permiso)) {
            throw NegocioException.invalido("Permiso no válido.");
        }
        if (on) {
            r.getPermisos().add(permiso);
        } else {
            r.getPermisos().remove(permiso);
        }
        auditoria.registrar("Permisos", "Rol «" + r.getNombre() + "»", "Permiso «" + nombrePermiso(permiso) + "» " + (on ? "habilitado" : "retirado"), "Exitoso");
    }

    @Data
    public static class NuevoRol {
        private String nombre;
        private String descripcion;
        private String copiarDe;
    }

    @Transactional
    public RolDto crearRol(NuevoRol s) {
        String n = s.getNombre() == null ? "" : s.getNombre().trim().replaceAll("\\s+", " ");
        if (n.isEmpty() || n.length() > 80) {
            throw NegocioException.invalido("Indique un nombre único.");
        }
        if (roles.findAll().stream().anyMatch(r -> r.getNombre().equalsIgnoreCase(n))) {
            throw NegocioException.conflicto("Indique un nombre único.");
        }
        String base = Textos.normalizar(n).toUpperCase().replaceAll("[^A-Z0-9]+", "_").replaceAll("^_|_$", "");
        base = base.isEmpty() ? "ROL" : base.length() > 26 ? base.substring(0, 26) : base;
        String codigo = base;
        for (int i = 2; roles.existsById(codigo); i++) {
            codigo = base + "_" + i;
        }
        Rol r = new Rol();
        r.setCodigo(codigo);
        r.setNombre(n);
        r.setDescripcion(Textos.vacio(s.getDescripcion()) ? "Rol personalizado." : s.getDescripcion().trim());
        r.setSistema(false);
        if (!Textos.vacio(s.getCopiarDe())) {
            Rol src = roles.findById(s.getCopiarDe()).orElseThrow(() -> NegocioException.invalido("El rol a copiar no existe."));
            if (Usuario.ROL_ADMIN.equals(src.getCodigo())) {
                r.getPermisos().addAll(Permisos.claves(catalogo.procesosActivos().stream().map(Proceso::getId).collect(Collectors.toList())));
            } else {
                r.getPermisos().addAll(src.getPermisos());
            }
        }
        roles.save(r);
        auditoria.registrar("Permisos", "Rol «" + n + "»", "Rol creado" + (Textos.vacio(s.getCopiarDe()) ? "" : " (permisos copiados de «" + nombreRol(s.getCopiarDe()) + "»)"), "Exitoso");
        return matriz().getRoles().stream().filter(x -> x.getCodigo().equals(r.getCodigo())).findFirst().orElse(null);
    }

    // ------------------------------------------------------------------ auditoría

    @Data
    public static class AuditoriaFila {
        private Long id;
        private LocalDateTime fechaHora;
        private String usuario;
        private String nombre;
        private String accion;
        private String referencia;
        private String detalle;
        private String ip;
        private String resultado;
    }

    @Data
    public static class AuditoriaPagina {
        private Pagina<AuditoriaFila> pagina;
        private List<String> acciones;
    }

    @Transactional(readOnly = true)
    public AuditoriaPagina auditoria(String q, String accion, String resultado, LocalDate desde, int pagina, int tamano) {
        List<AuditoriaFila> l = filasAuditoria(q, accion, resultado, desde);
        AuditoriaPagina r = new AuditoriaPagina();
        r.setPagina(Pagina.deLista(l, pagina, tamano));
        r.setAcciones(auditorias.findAll().stream().map(Auditoria::getAccion).distinct().sorted().collect(Collectors.toList()));
        return r;
    }

    private List<AuditoriaFila> filasAuditoria(String q, String accion, String resultado, LocalDate desde) {
        Map<String, String> nombres = usuarios.findAll().stream().collect(Collectors.toMap(u -> u.getUsuario().toLowerCase(), Usuario::getCorto, (a, b) -> a));
        String qn = Textos.normalizar(q);
        return auditorias.findAll().stream()
                .filter(a -> Textos.vacio(accion) || accion.equals(a.getAccion()))
                .filter(a -> Textos.vacio(resultado) || resultado.equals(a.getResultado()))
                .filter(a -> desde == null || !a.getFechaHora().toLocalDate().isBefore(desde))
                .map(a -> {
                    AuditoriaFila f = new AuditoriaFila();
                    f.setId(a.getId());
                    f.setFechaHora(a.getFechaHora());
                    f.setUsuario(a.getUsuario());
                    f.setNombre(a.getUsuario() == null ? "Sistema" : nombres.getOrDefault(a.getUsuario().toLowerCase(), a.getUsuario()));
                    f.setAccion(a.getAccion());
                    f.setReferencia(a.getReferencia());
                    f.setDetalle(a.getDetalle());
                    f.setIp(a.getIp());
                    f.setResultado(a.getResultado());
                    return f;
                })
                .filter(f -> qn.isEmpty() || Textos.normalizar(String.join(" ", n(f.getUsuario()), n(f.getNombre()), n(f.getReferencia()), n(f.getDetalle()), n(f.getAccion()))).contains(qn))
                .sorted(Comparator.comparing(AuditoriaFila::getFechaHora).reversed().thenComparing(AuditoriaFila::getId, Comparator.reverseOrder()))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Tabla tablaAuditoria(String q, String accion, String resultado, LocalDate desde) {
        Tabla t = new Tabla("Auditoría del sistema").columnas("Fecha y hora", "Usuario", "Acción", "Objeto", "Detalle", "IP", "Resultado");
        for (AuditoriaFila f : filasAuditoria(q, accion, resultado, desde)) {
            t.fila(Fechas.fdt(f.getFechaHora()), f.getNombre(), f.getAccion(), f.getReferencia(), f.getDetalle(), f.getIp(), f.getResultado());
        }
        return t;
    }

    private static String n(String s) {
        return s == null ? "" : s;
    }
}
