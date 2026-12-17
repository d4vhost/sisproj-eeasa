package ec.com.eeasa.sisproj.expedientes.servicio;

import ec.com.eeasa.sisproj.actividades.servicio.ActividadServicio;
import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.*;
import ec.com.eeasa.sisproj.catalogo.servicio.CatalogoServicio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.documentos.modelo.Archivo;
import ec.com.eeasa.sisproj.documentos.modelo.Documento;
import ec.com.eeasa.sisproj.documentos.repositorio.DocumentoRepositorio;
import ec.com.eeasa.sisproj.documentos.servicio.ArchivoServicio;
import ec.com.eeasa.sisproj.documentos.servicio.DocumentoDto;
import ec.com.eeasa.sisproj.expedientes.modelo.*;
import ec.com.eeasa.sisproj.expedientes.repositorio.*;
import ec.com.eeasa.sisproj.externos.modelo.DocumentoExterno;
import ec.com.eeasa.sisproj.externos.servicio.ExternoServicio;
import ec.com.eeasa.sisproj.historial.Historial;
import ec.com.eeasa.sisproj.historial.HistorialServicio;
import ec.com.eeasa.sisproj.notificaciones.servicio.NotificacionServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.modelo.TramiteSissol;
import ec.com.eeasa.sisproj.sissol.modelo.VinculoSissol;
import ec.com.eeasa.sisproj.sissol.repositorio.DescartadoRepositorio;
import ec.com.eeasa.sisproj.sissol.repositorio.VinculoRepositorio;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/** Crear, cambiar, vincular, resolver y archivar expedientes. Todo cambio queda en el historial y en la auditoría. */
@Service
@RequiredArgsConstructor
public class ExpedienteServicio {

    public static final String CLAVE_UBICACION = "_ubicacion";
    public static final String CLAVE_TIPO_RESOLUCION = "_tipoResolucion";
    /** Observación del archivo (aparte de la de la resolución, que no se pisa). */
    public static final String CLAVE_OBS_ARCHIVO = "_obsArchivo";
    public static final List<String> ESTADOS = Arrays.asList("En trámite", "Pendiente", "En espera de resolución", "Suspendido", "Resuelto", "Archivado");
    public static final List<String> PRIORIDADES = Arrays.asList("Urgente", "Alta", "Media", "Baja");
    private static final DateTimeFormatter FD = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String EEASA = "Empresa Eléctrica Ambato Regional Centro Norte S.A.";
    private static final String EEASA_RUC = "1890001212001";

    private final ExpedienteRepositorio expedientes;
    private final ExpedienteAcceso acceso;
    private final CodigoServicio codigos;
    private final CatalogoServicio catalogo;
    private final RelacionRepositorio relaciones;
    private final PagoRepositorio pagos;
    private final VinculoRepositorio vinculos;
    private final DescartadoRepositorio descartados;
    private final SissolServicio sissol;
    private final ExternoServicio externos;
    private final DocumentoRepositorio documentos;
    private final ArchivoServicio archivos;
    private final ActividadServicio actividades;
    private final HistorialServicio historial;
    private final NotificacionServicio notificaciones;
    private final UsuarioRepositorio usuarios;
    private final AuditoriaServicio auditoria;

    // ================================================================== crear

    @Transactional
    public String crear(UsuarioSesion u, Solicitudes.Crear s, List<MultipartFile> adjuntos) {
        Proceso p = catalogo.proceso(s.getProcesoId());
        Grupo g = s.getGrupoId() == null ? null : catalogo.grupo(s.getGrupoId());
        if (g == null || !g.getProceso().getId().equals(p.getId())) {
            throw NegocioException.invalido("Seleccione el grupo del proceso");
        }
        Subproceso sp = catalogo.subproceso(s.getSubprocesoId());
        if (sp == null || !sp.getGrupo().getId().equals(g.getId())) {
            throw NegocioException.invalido("Seleccione el subproceso");
        }
        Categoria cat = catalogo.categoria(s.getCategoriaId());
        if (cat != null && !cat.getSubproceso().getId().equals(sp.getId())) {
            throw NegocioException.invalido("La categoría no corresponde al subproceso");
        }
        // lo desactivado en Administración sigue consultable, pero no se usa en expedientes nuevos
        if (Boolean.FALSE.equals(p.getActivo())) {
            throw NegocioException.invalido("El módulo «" + p.getNombre() + "» está desactivado");
        }
        if (Boolean.FALSE.equals(g.getActivo()) || Boolean.FALSE.equals(sp.getActivo()) || (cat != null && Boolean.FALSE.equals(cat.getActivo()))) {
            throw NegocioException.invalido("La clasificación elegida está desactivada; elija otra");
        }
        Usuario resp = responsable(s.getResponsableId());
        TramiteSissol tramite = null;
        DocumentoExterno externo = null;
        String origen = "SIS".equals(s.getOrigen()) ? "SIS" : "EXT";
        if ("SIS".equals(origen)) {
            if (s.getEmtrId() == null) {
                throw NegocioException.invalido("Seleccione el trámite sissol");
            }
            tramite = sissol.tramite(u, s.getEmtrId());
            if (vinculos.existsByEmtrId(s.getEmtrId())) {
                throw NegocioException.conflicto("El trámite " + tramite.getNumeroTramite() + " ya está vinculado a un expediente");
            }
        } else if (!Textos.vacio(s.getExternoCodigo())) {
            externo = externos.porCodigo(s.getExternoCodigo());
            if (!DocumentoExterno.SIN_VINCULAR.equals(externo.getEstado())) {
                throw NegocioException.conflicto("El documento " + externo.getCodigo() + " ya no está sin vincular");
            }
        } else if (s.getExterno() == null) {
            throw NegocioException.invalido("Ingrese los datos del documento externo");
        }

        Expediente e = new Expediente();
        e.setCodigo(codigos.siguiente(p.getSigla()));
        e.setProcesoId(p.getId());
        e.setGrupoId(g.getId());
        e.setSubprocesoId(sp.getId());
        e.setCategoriaId(cat == null ? null : cat.getId());
        e.setSeguimiento(Textos.recortar(s.getSeguimiento()));
        e.setEtapa(etapaDe(sp, s.getSeguimiento()));
        e.setDatos(limpiar(s.getDatos()));
        String causa = Textos.recortar(s.getNumCausa());
        if (causa == null && e.getDatos().get("causa") != null) {
            causa = String.valueOf(e.getDatos().get("causa"));
        }
        e.setNumCausa(causa);
        e.setAntecedentes(Textos.recortar(s.getAntecedentes()));
        e.setEstado("En trámite");
        e.setPrioridad(PRIORIDADES.contains(s.getPrioridad()) ? s.getPrioridad() : "Media");
        e.setResponsableId(resp.getId());
        e.setFechaApertura(s.getFechaApertura() == null ? LocalDate.now() : s.getFechaApertura());
        e.setOrigen(origen);
        e.setCreadoPor(u.getUsuario());
        e.getPartes().add(parte(1, "EEASA", EEASA, EEASA_RUC, resp.getCorto()));
        int i = 2;
        for (Solicitudes.ParteDato pd : s.getPartes()) {
            if (!Textos.vacio(pd.getNombre())) {
                validarParte(pd);
                e.getPartes().add(parte(i++, pd.getRol(), pd.getNombre(), pd.getIdentificacion(), pd.getPatrocinio()));
            }
        }
        // asunto: el del trámite sissol, el del documento externo o uno armado con la clasificación y la contraparte
        String asunto;
        if (tramite != null) {
            asunto = tramite.getAsunto();
            e.setNumOficio(tramite.getNumeroOficio());
        } else if (externo != null) {
            asunto = externo.getAsunto();
            e.setNumOficio(externo.getNumOficio());
        } else {
            String contraparte = s.getPartes().stream().map(Solicitudes.ParteDato::getNombre)
                    .filter(n -> !Textos.vacio(n) && !n.matches("(?i).*(EEASA|Empresa Eléctrica Ambato).*")).findFirst().orElse(null);
            asunto = (cat != null ? cat.getNombre() : sp.getNombre()) + (contraparte != null ? " · " + contraparte : causa != null ? " · Causa " + causa : "");
            e.setNumOficio(s.getExterno().getNumOficio());
        }
        e.setAsunto(Textos.vacio(asunto) ? sp.getNombre() : (asunto.length() > 500 ? asunto.substring(0, 500) : asunto));
        expedientes.save(e);

        List<String> ruta = catalogo.ruta(e.getProcesoId(), e.getGrupoId(), e.getSubprocesoId(), e.getCategoriaId());
        Map<String, Object> det = new LinkedHashMap<>();
        det.put("Proceso", ruta.get(0));
        det.put("Grupo", ruta.size() > 1 ? ruta.get(1) : "");
        det.put("Subproceso / categoría", String.join(" / ", ruta.subList(Math.min(2, ruta.size()), ruta.size())));

        if (tramite != null) {
            historial.registrar(e.getId(), "sis", "Trámite recibido desde sissol", tramite.getAsunto(),
                    "Ingreso del trámite " + tramite.getNumeroTramite() + " remitido por " + tramite.getSolicitante() + ".", null,
                    null, tramite.getNumeroTramite(), "Registrado", null);
            vincular(u, e, tramite, "Documento de ingreso");
            det.put("Origen", "Trámite sissol " + tramite.getNumeroTramite());
        }
        historial.registrar(e.getId(), "exp", "Expediente jurídico creado", "Apertura del expediente " + e.getCodigo(),
                "Clasificado en " + String.join(" › ", ruta) + (e.getSeguimiento() != null ? " · " + e.getSeguimiento() : "") + ". Responsable: " + resp.getCorto() + ".",
                u.getId(), null, null, "Completado", det);

        List<MultipartFile> resto = adjuntos == null ? Collections.<MultipartFile>emptyList() : adjuntos;
        if (!"SIS".equals(origen)) {
            if (externo == null) {
                ExternoServicio.Registro r = new ExternoServicio.Registro();
                r.setNumOficio(s.getExterno().getNumOficio());
                r.setRemitente(s.getExterno().getRemitente());
                r.setCorreoRemitente(s.getExterno().getCorreoRemitente());
                r.setFechaRecepcion(s.getExterno().getFechaRecepcion());
                r.setAsunto(e.getAsunto());
                externo = externos.registrar(u, r, resto);
                resto = Collections.emptyList();
                historial.registrar(e.getId(), "doc", "Documento externo recibido", e.getAsunto(),
                        "De " + externo.getRemitente() + (externo.getCorreoRemitente() != null ? " (" + externo.getCorreoRemitente() + ")" : "") + ".",
                        u.getId(), null, externo.getNumOficio(), "Registrado", null);
            }
            vincularExterno(u, e, externo, "Documento de ingreso");
        }
        int k = 0;
        for (MultipartFile f : resto) {
            String tipo = k < s.getTiposArchivo().size() ? s.getTiposArchivo().get(k) : "Documento de respaldo";
            k++;
            cargar(u, e, f, tipo, "Apertura", null);
        }
        for (ActividadServicio.Solicitud pl : s.getPlazos()) {
            if (pl.getFechaLimite() != null) {
                if (pl.getResponsableId() == null) {
                    pl.setResponsableId(resp.getId());
                }
                actividades.programar(u, e.getCodigo(), pl);
            }
        }
        if (!resp.getId().equals(u.getId())) {
            notificaciones.crear(resp.getId(), "asig", "Se le asignó un expediente", e.getCodigo() + " · " + e.getAsunto(), "exp", e.getCodigo());
        }
        sissol.olvidarCache();
        auditoria.registrar("Crear expediente", e.getCodigo(), e.getAsunto(), "Exitoso");
        return e.getCodigo();
    }

    // ================================================================== datos y partes

    @Transactional
    public void actualizar(UsuarioSesion u, String codigo, Solicitudes.Actualizar s) {
        Expediente e = acceso.paraEditar(u, codigo);
        if (s.getVersion() != null && !s.getVersion().equals(e.getVersion())) {
            throw new OptimisticLockingFailureException("versión");
        }
        Map<String, Object> cambios = new LinkedHashMap<>();
        if (!Textos.vacio(s.getAsunto()) && !s.getAsunto().trim().equals(e.getAsunto())) {
            cambios.put("Asunto", s.getAsunto().trim());
            e.setAsunto(s.getAsunto().trim());
        }
        if (s.getEstado() != null && !s.getEstado().equals(e.getEstado())) {
            if (!ESTADOS.contains(s.getEstado()) || Expediente.ARCHIVADO.equals(s.getEstado())) {
                throw NegocioException.invalido("Estado no válido (para archivar use «Resolución y archivo»)");
            }
            cambios.put("Estado", e.getEstado() + " → " + s.getEstado());
            e.setEstado(s.getEstado());
        }
        if (s.getPrioridad() != null && !s.getPrioridad().equals(e.getPrioridad())) {
            if (!PRIORIDADES.contains(s.getPrioridad())) {
                throw NegocioException.invalido("Prioridad no válida");
            }
            cambios.put("Prioridad", e.getPrioridad() + " → " + s.getPrioridad());
            e.setPrioridad(s.getPrioridad());
        }
        if (s.getResponsableId() != null && !s.getResponsableId().equals(e.getResponsableId())) {
            Usuario r = responsable(s.getResponsableId());
            cambios.put("Responsable", r.getCorto());
            e.setResponsableId(r.getId());
            if (!r.getId().equals(u.getId())) {
                notificaciones.crear(r.getId(), "asig", "Se le asignó un expediente", e.getCodigo() + " · " + e.getAsunto(), "exp", e.getCodigo());
            }
        }
        if (s.getColaboradores() != null && !new HashSet<>(s.getColaboradores()).equals(e.getColaboradores())) {
            Set<Long> nuevos = new LinkedHashSet<>(s.getColaboradores());
            nuevos.remove(e.getResponsableId());
            for (Long id : nuevos) {
                Usuario c = responsable(id);
                if (!e.getColaboradores().contains(id) && !id.equals(u.getId())) {
                    notificaciones.crear(c.getId(), "asig", "Colabora en un expediente", e.getCodigo() + " · " + e.getAsunto(), "exp", e.getCodigo());
                }
            }
            e.getColaboradores().clear();
            e.getColaboradores().addAll(nuevos);
            cambios.put("Colaboradores", nuevos.size());
        }
        if (s.getNumCausa() != null && !Objects.equals(Textos.recortar(s.getNumCausa()), e.getNumCausa())) {
            cambios.put("Nº de causa", s.getNumCausa());
            e.setNumCausa(Textos.recortar(s.getNumCausa()));
        }
        if (s.getFechaApertura() != null && !s.getFechaApertura().equals(e.getFechaApertura())) {
            cambios.put("Fecha de apertura", s.getFechaApertura().format(FD));
            e.setFechaApertura(s.getFechaApertura());
        }
        boolean clasif = false;
        if (s.getGrupoId() != null && !s.getGrupoId().equals(e.getGrupoId())) {
            Grupo g = catalogo.grupo(s.getGrupoId());
            if (!g.getProceso().getId().equals(e.getProcesoId())) {
                throw NegocioException.invalido("El grupo no pertenece al proceso del expediente");
            }
            e.setGrupoId(g.getId());
            clasif = true;
        }
        if (s.getSubprocesoId() != null && !s.getSubprocesoId().equals(e.getSubprocesoId())) {
            Subproceso sp = catalogo.subproceso(s.getSubprocesoId());
            if (!sp.getGrupo().getId().equals(e.getGrupoId())) {
                throw NegocioException.invalido("El subproceso no pertenece al grupo");
            }
            e.setSubprocesoId(sp.getId());
            if (s.getCategoriaId() == null) {
                e.setCategoriaId(null);
            }
            clasif = true;
        }
        if (s.getCategoriaId() != null && !s.getCategoriaId().equals(e.getCategoriaId())) {
            Categoria c = catalogo.categoria(s.getCategoriaId());
            if (!c.getSubproceso().getId().equals(e.getSubprocesoId())) {
                throw NegocioException.invalido("La categoría no pertenece al subproceso");
            }
            e.setCategoriaId(c.getId());
            clasif = true;
        }
        if (s.getSeguimiento() != null && !Objects.equals(Textos.recortar(s.getSeguimiento()), e.getSeguimiento())) {
            e.setSeguimiento(Textos.recortar(s.getSeguimiento()));
            cambios.put("Seguimiento", s.getSeguimiento());
        }
        if (clasif) {
            cambios.put("Clasificación", String.join(" › ", catalogo.ruta(e.getProcesoId(), e.getGrupoId(), e.getSubprocesoId(), e.getCategoriaId())));
        }
        if (s.getEtapa() != null && !s.getEtapa().equals(e.getEtapa())) {
            e.setEtapa(s.getEtapa());
            cambios.put("Etapa", s.getEtapa());
        }
        if (s.getDatos() != null) {
            Map<String, Object> nuevos = limpiar(s.getDatos());
            for (String k : Arrays.asList(CLAVE_UBICACION, CLAVE_TIPO_RESOLUCION, CLAVE_OBS_ARCHIVO)) {
                if (e.getDatos().containsKey(k)) {
                    nuevos.put(k, e.getDatos().get(k));
                }
            }
            if (!nuevos.equals(e.getDatos())) {
                cambios.put("Datos específicos", "actualizados");
                e.setDatos(nuevos);
            }
        }
        if (s.getAntecedentes() != null && !Objects.equals(Textos.recortar(s.getAntecedentes()), e.getAntecedentes())) {
            e.setAntecedentes(Textos.recortar(s.getAntecedentes()));
            cambios.put("Antecedentes", "actualizados");
        }
        if (s.getMontoReparacion() != null && (e.getMontoReparacion() == null || s.getMontoReparacion().compareTo(e.getMontoReparacion()) != 0)) {
            e.setMontoReparacion(s.getMontoReparacion());
            cambios.put("Monto de reparación integral", Textos.usd(s.getMontoReparacion()));
        }
        if (s.getPartes() != null) {
            List<String> a = new ArrayList<>();
            e.getPartes().forEach(x -> a.add(x.getRol() + "|" + x.getNombre() + "|" + x.getIdentificacion() + "|" + x.getPatrocinio()));
            List<String> b = new ArrayList<>();
            s.getPartes().stream().filter(x -> !Textos.vacio(x.getNombre())).forEach(x -> b.add(x.getRol() + "|" + x.getNombre().trim() + "|"
                    + Textos.recortar(x.getIdentificacion()) + "|" + Textos.recortar(x.getPatrocinio())));
            if (!a.equals(b)) {
                e.getPartes().clear();
                int i = 1;
                for (Solicitudes.ParteDato pd : s.getPartes()) {
                    if (!Textos.vacio(pd.getNombre())) {
                        validarParte(pd);
                        e.getPartes().add(parte(i++, pd.getRol(), pd.getNombre(), pd.getIdentificacion(), pd.getPatrocinio()));
                    }
                }
                cambios.put("Partes", e.getPartes().size());
            }
        }
        if (cambios.isEmpty()) {
            return;
        }
        tocar(e, u);
        historial.registrar(e.getId(), "exp", "Datos del expediente actualizados", "Actualización de " + String.join(", ", cambios.keySet()).toLowerCase(),
                Textos.vacio(s.getMotivo()) ? null : "Motivo: " + s.getMotivo().trim(), u.getId(), null, null, "Completado", cambios);
        auditoria.registrar("Editar expediente", e.getCodigo(), String.join(", ", cambios.keySet()), "Exitoso");
    }

    // ================================================================== relaciones

    @Transactional
    public void relacionar(UsuarioSesion u, String codigo, Solicitudes.Relacion r) {
        Expediente e = acceso.paraEditar(u, codigo);
        Expediente o = expedientes.findByCodigo(r.getExpediente())
                .orElseThrow(() -> NegocioException.noEncontrado("El expediente " + r.getExpediente() + " no existe"));
        if (o.getId().equals(e.getId())) {
            throw NegocioException.invalido("Un expediente no puede relacionarse consigo mismo");
        }
        if (relaciones.existsByExpedienteIdAndRelacionadoId(e.getId(), o.getId()) || relaciones.existsByExpedienteIdAndRelacionadoId(o.getId(), e.getId())) {
            throw NegocioException.conflicto("Los expedientes ya están relacionados");
        }
        ExpedienteRelacion x = new ExpedienteRelacion();
        x.setExpedienteId(e.getId());
        x.setRelacionadoId(o.getId());
        x.setTipo(Textos.vacio(r.getTipo()) ? "Relacionado" : r.getTipo().trim());
        x.setNota(Textos.recortar(r.getNota()));
        relaciones.save(x);
        historial.registrar(e.getId(), "exp", "Expediente relacionado", o.getCodigo() + " · " + x.getTipo(), o.getAsunto(), u.getId());
        historial.registrar(o.getId(), "exp", "Expediente relacionado", e.getCodigo() + " · " + x.getTipo(), e.getAsunto(), u.getId());
    }

    @Transactional
    public void quitarRelacion(UsuarioSesion u, String codigo, Long relacionId) {
        Expediente e = acceso.paraEditar(u, codigo);
        ExpedienteRelacion r = relaciones.findById(relacionId).filter(x -> x.getExpedienteId().equals(e.getId()) || x.getRelacionadoId().equals(e.getId()))
                .orElseThrow(() -> NegocioException.noEncontrado("La relación no existe"));
        relaciones.delete(r);
        historial.registrar(e.getId(), "exp", "Relación quitada", "Se quitó la relación con otro expediente", null, u.getId());
    }

    // ================================================================== vínculos sissol y externos

    @Transactional
    public void vincularTramite(UsuarioSesion u, String codigo, Long emtrId, String relacion) {
        Expediente e = acceso.paraEditar(u, codigo);
        TramiteSissol t = sissol.tramite(u, emtrId);
        if (vinculos.findByExpedienteIdAndEmtrId(e.getId(), emtrId).isPresent()) {
            throw NegocioException.conflicto("El trámite ya está vinculado a este expediente");
        }
        vincular(u, e, t, Textos.vacio(relacion) ? "Documento de respaldo" : relacion);
        historial.registrar(e.getId(), "sis", "Trámite sissol vinculado", t.getAsunto(), "Trámite " + t.getNumeroTramite() + " vinculado al expediente.",
                u.getId(), null, t.getNumeroTramite(), "Vinculado", null);
        tocar(e, u);
        auditoria.registrar("Vincular trámite", e.getCodigo(), t.getNumeroTramite(), "Exitoso");
    }

    @Transactional
    public void desvincularTramite(UsuarioSesion u, String codigo, Long emtrId) {
        Expediente e = acceso.paraEditar(u, codigo);
        VinculoSissol v = vinculos.findByExpedienteIdAndEmtrId(e.getId(), emtrId)
                .orElseThrow(() -> NegocioException.noEncontrado("El trámite no está vinculado a este expediente"));
        vinculos.delete(v);
        historial.registrar(e.getId(), "sis", "Trámite sissol desvinculado", "Trámite " + v.getNumeroTramite(), "Vuelve a la Bandeja sissol como «Sin vincular».",
                u.getId(), null, v.getNumeroTramite(), "Desvinculado", null);
        sissol.olvidarCache();
        tocar(e, u);
        auditoria.registrar("Desvincular trámite", e.getCodigo(), v.getNumeroTramite(), "Exitoso");
    }

    @Transactional
    public void vincularExterno(UsuarioSesion u, String codigo, String externoCodigo, String relacion) {
        Expediente e = acceso.paraEditar(u, codigo);
        DocumentoExterno d = externos.porCodigo(externoCodigo);
        vincularExterno(u, e, d, Textos.vacio(relacion) ? "Documento de respaldo" : relacion);
        historial.registrar(e.getId(), "ext", "Documento externo vinculado", d.getAsunto(), "Oficio " + d.getNumOficio() + " de " + d.getRemitente() + ".",
                u.getId(), null, d.getNumOficio(), "Vinculado", null);
        tocar(e, u);
        auditoria.registrar("Vincular documento externo", e.getCodigo(), d.getCodigo(), "Exitoso");
    }

    @Transactional
    public void desvincularExterno(UsuarioSesion u, String codigo, String externoCodigo) {
        Expediente e = acceso.paraEditar(u, codigo);
        DocumentoExterno d = externos.porCodigo(externoCodigo);
        if (!e.getId().equals(d.getExpedienteId())) {
            throw NegocioException.invalido("El documento no está vinculado a este expediente");
        }
        d.setEstado(DocumentoExterno.SIN_VINCULAR);
        d.setExpedienteId(null);
        d.setRelacion(null);
        d.setFechaVinculo(null);
        d.setVinculadoPor(null);
        documentos.findByDocumentoExternoId(d.getId()).stream().filter(x -> e.getId().equals(x.getExpedienteId())).forEach(documentos::delete);
        historial.registrar(e.getId(), "ext", "Documento externo desvinculado", "Oficio " + d.getNumOficio(), "Vuelve a la Bandeja externa como «Sin vincular».",
                u.getId(), null, d.getNumOficio(), "Desvinculado", null);
        tocar(e, u);
        auditoria.registrar("Desvincular documento externo", e.getCodigo(), d.getCodigo(), "Exitoso");
    }

    private void vincular(UsuarioSesion u, Expediente e, TramiteSissol t, String relacion) {
        VinculoSissol v = new VinculoSissol();
        v.setExpedienteId(e.getId());
        v.setEmtrId(t.getEmtrId());
        v.setNumeroTramite(t.getNumeroTramite());
        v.setRelacion(relacion);
        v.setUsuarioId(u.getId());
        v.setFecha(LocalDateTime.now());
        vinculos.save(v);
        descartados.findById(t.getEmtrId()).ifPresent(descartados::delete);
        sissol.olvidarCache();
    }

    private void vincularExterno(UsuarioSesion u, Expediente e, DocumentoExterno d, String relacion) {
        externos.marcarVinculado(u, d.getCodigo(), e, relacion);
        Map<Long, DocumentoDto.ArchivoDto> meta = archivos.metadatos(d.getAdjuntos());
        for (Long a : d.getAdjuntos()) {
            DocumentoDto.ArchivoDto m = meta.get(a);
            Documento doc = new Documento();
            doc.setExpedienteId(e.getId());
            doc.setOrigen(Documento.EXTERNO);
            doc.setMedio(d.getCorreoRemitente() != null ? "Correo empresarial" : "Ventanilla");
            doc.setNombre(m == null ? "Documento" : m.getNombre());
            doc.setTipoDocumento("Oficio");
            doc.setActuacion(relacion);
            doc.setFecha(d.getFechaRecepcion().toLocalDate());
            doc.setArchivoId(a);
            doc.setDocumentoExternoId(d.getId());
            doc.setBytes(m == null ? null : m.getBytes());
            doc.setSubidoPor(d.getRemitente());
            doc.setResponsableId(e.getResponsableId());
            documentos.save(doc);
        }
    }

    // ================================================================== actuaciones y documentos

    @Transactional
    public void registrarActuacion(UsuarioSesion u, String codigo, Solicitudes.Actuacion a) {
        Expediente e = acceso.paraEditar(u, codigo);
        if (Textos.vacio(a.getTitulo())) {
            throw NegocioException.invalido("Indique un título");
        }
        String cat = Arrays.asList("act", "not", "doc", "res").contains(a.getCategoria()) ? a.getCategoria() : "act";
        LocalDate f = a.getFecha() == null ? LocalDate.now() : a.getFecha();
        LocalTime h = Textos.vacio(a.getHora()) ? LocalTime.of(9, 0) : LocalTime.parse(a.getHora());
        Historial ev = historial.registrar(e.getId(), cat, Textos.vacio(a.getTipo()) ? "Actuación jurídica" : a.getTipo(),
                a.getTitulo().trim(), Textos.vacio(a.getDescripcion()) ? "Registrado por el abogado responsable." : a.getDescripcion().trim(),
                u.getId(), Textos.recortar(a.getDocumento()), null, Textos.vacio(a.getEstado()) ? "Completado" : a.getEstado(), null);
        ev.setFechaHora(LocalDateTime.of(f, h));
        if (a.getPlazo() != null && a.getPlazo().getFechaLimite() != null) {
            if (Textos.vacio(a.getPlazo().getDescripcion())) {
                a.getPlazo().setDescripcion(a.getTitulo().trim());
            }
            actividades.programar(u, codigo, a.getPlazo());
        }
        tocar(e, u);
        auditoria.registrar("Registrar actuación", e.getCodigo(), a.getTitulo(), "Exitoso");
    }

    @Transactional
    public Documento cargarDocumento(UsuarioSesion u, String codigo, MultipartFile f, String tipo, String actuacion, String observacion) {
        return cargarDocumento(u, codigo, f, tipo, actuacion, observacion, null, null);
    }

    /** «Registrar documento»: con la fecha de recepción y la persona responsable del documento (por defecto, hoy y quien lo carga). */
    @Transactional
    public Documento cargarDocumento(UsuarioSesion u, String codigo, MultipartFile f, String tipo, String actuacion, String observacion,
                                     LocalDate fecha, Long responsableId) {
        Expediente e = acceso.paraEditar(u, codigo);
        Documento d = cargar(u, e, f, Textos.vacio(tipo) ? "Documento de respaldo" : tipo, actuacion, observacion);
        if (fecha != null) {
            d.setFecha(fecha);
        }
        if (responsableId != null) {
            d.setResponsableId(responsable(responsableId).getId());
        }
        historial.registrar(e.getId(), "doc", "Documento registrado", d.getNombre(), d.getTipoDocumento() + (actuacion != null ? " · " + actuacion : "") + ".",
                u.getId(), d.getNombre(), null, "Registrado", null);
        // «Documento incorporado a su expediente»: al responsable, cuando lo carga otra persona
        if (e.getResponsableId() != null && !e.getResponsableId().equals(u.getId())) {
            notificaciones.crear(e.getResponsableId(), "doc", "Documento incorporado a su expediente",
                    d.getNombre() + " · " + e.getCodigo() + " · lo registró " + u.getNombre() + ".", "exp", e.getCodigo());
        }
        tocar(e, u);
        return d;
    }

    @Transactional
    public void revisarDocumento(UsuarioSesion u, String codigo, Long documentoId, Solicitudes.Revision r) {
        Expediente e = acceso.paraEditar(u, codigo);
        Documento d = documentos.findById(documentoId).filter(x -> e.getId().equals(x.getExpedienteId()))
                .orElseThrow(() -> NegocioException.noEncontrado("El documento no pertenece a este expediente"));
        if (!Arrays.asList("PENDIENTE", "REVISADO", "OBSERVADO").contains(r.getEstado())) {
            throw NegocioException.invalido("Estado de revisión no válido");
        }
        d.setEstadoRevision(r.getEstado());
        d.setObservacion(Textos.recortar(r.getObservacion()));
        if (!"PENDIENTE".equals(r.getEstado())) {
            boolean rev = "REVISADO".equals(r.getEstado());
            historial.registrar(e.getId(), "doc", "Documento revisado", d.getNombre(),
                    rev ? "Documento revisado." : "Observado: " + (d.getObservacion() == null ? "sin detalle" : d.getObservacion()),
                    u.getId(), d.getNombre(), null, rev ? "Revisado" : "Observado", null);
        }
    }

    /** Quita del expediente un documento cargado a mano (el archivo se conserva para la auditoría). */
    @Transactional
    public void quitarDocumento(UsuarioSesion u, String codigo, Long documentoId) {
        Expediente e = acceso.paraEditar(u, codigo);
        Documento d = documentos.findById(documentoId).filter(x -> e.getId().equals(x.getExpedienteId()))
                .orElseThrow(() -> NegocioException.noEncontrado("El documento no pertenece a este expediente"));
        if (!Documento.CARGA.equals(d.getOrigen())) {
            throw NegocioException.invalido("Este documento llegó con un trámite o un documento externo: desvincule el trámite o el documento externo");
        }
        documentos.delete(d);
        historial.registrar(e.getId(), "doc", "Documento desvinculado", d.getNombre(),
                (d.getTipoDocumento() == null ? "Documento" : d.getTipoDocumento()) + " quitado del expediente.", u.getId(), null, null, "Registrado", null);
        tocar(e, u);
        auditoria.registrar("Quitar documento", e.getCodigo(), d.getNombre(), "Exitoso");
    }

    /** Estado de una actuación jurídica (lista «Estados de una actuación»). */
    @Transactional
    public void estadoActuacion(UsuarioSesion u, String codigo, Long eventoId, String estado) {
        Expediente e = acceso.paraEditar(u, codigo);
        if (Textos.vacio(estado)) {
            throw NegocioException.invalido("Seleccione el estado");
        }
        Historial h = historial.evento(e.getId(), eventoId);
        if (!HistorialServicio.ACTUACIONES.contains(h.getCategoria())) {
            throw NegocioException.invalido("Solo se cambia el estado de una actuación jurídica");
        }
        if (estado.trim().equals(h.getEstado())) {
            return;
        }
        String antes = h.getEstado();
        h.setEstado(estado.trim());
        tocar(e, u);
        auditoria.registrar("Cambiar estado de actuación", e.getCodigo(), h.getTitulo() + ": " + antes + " → " + estado.trim(), "Exitoso");
    }

    /** El archivo pedido es del expediente (documento cargado, adjunto externo vinculado o soporte de pago o de actividad). */
    @Transactional(readOnly = true)
    public void exigirArchivo(UsuarioSesion u, String codigo, Long archivoId) {
        Expediente e = acceso.paraVer(u, codigo);
        boolean ok = documentos.existsByArchivoIdAndExpedienteId(archivoId, e.getId())
                || pagos.findByExpedienteIdOrderByFechaAscIdAsc(e.getId()).stream().anyMatch(p -> p.getArchivos().contains(archivoId))
                || actividades.deExpediente(e.getId(), e.getCodigo()).stream().anyMatch(a -> archivoId.equals(a.getComprobanteId()));
        if (!ok) {
            throw NegocioException.noEncontrado("El archivo no pertenece a este expediente");
        }
    }

    private Documento cargar(UsuarioSesion u, Expediente e, MultipartFile f, String tipo, String actuacion, String observacion) {
        Archivo a = archivos.guardar(f, u.getUsuario());
        Documento d = new Documento();
        d.setExpedienteId(e.getId());
        d.setOrigen(Documento.CARGA);
        d.setMedio("Carga manual");
        d.setNombre(a.getNombre());
        d.setTipoDocumento(tipo);
        d.setActuacion(Textos.recortar(actuacion));
        d.setFecha(LocalDate.now());
        d.setArchivoId(a.getId());
        d.setBytes(a.getBytes());
        d.setSubidoPor(usuarios.findById(u.getId()).map(Usuario::getCorto).orElse(u.getUsuario()));
        d.setResponsableId(u.getId());
        d.setObservacion(Textos.recortar(observacion));
        return documentos.save(d);
    }

    // ================================================================== resolución, archivo y reparación

    @Transactional
    public void resolver(UsuarioSesion u, String codigo, Solicitudes.Resolucion r) {
        Expediente e = acceso.paraEditar(u, codigo);
        if (Textos.vacio(r.getResultado())) {
            throw NegocioException.invalido("Seleccione el resultado");
        }
        LocalDate f = r.getFecha() == null ? LocalDate.now() : r.getFecha();
        String tipo = Textos.vacio(r.getTipo()) ? "Resolución" : r.getTipo().trim();
        e.setResultado(r.getResultado());
        e.setFechaCierre(f);
        e.setValorRecuperado(r.getValorRecuperado());
        e.setObservacionCierre(Textos.recortar(r.getObservacion()));
        e.getDatos().put(CLAVE_TIPO_RESOLUCION, tipo);
        e.setEstado(Expediente.RESUELTO);
        e.setEtapa(Math.max(0, catalogo.proceso(e.getProcesoId()).getEtapas().size() - 1));
        boolean fav = r.getResultado().startsWith("Favorable") || r.getResultado().startsWith("Reparación integral a favor");
        String valor = r.getValorRecuperado() != null && r.getValorRecuperado().signum() > 0
                ? " Valor recuperado: " + Textos.usd(r.getValorRecuperado()) + "." : "";
        Historial ev = historial.registrar(e.getId(), "res", "Resolución registrada", tipo + " · " + r.getResultado(),
                (Textos.vacio(r.getObservacion()) ? "Se registró la resolución del proceso." : r.getObservacion().trim()) + valor,
                u.getId(), null, null, fav ? "Favorable" : "Registrado", null);
        if (!f.equals(LocalDate.now())) {
            ev.setFechaHora(LocalDateTime.of(f, LocalTime.of(12, 0)));
        }
        tocar(e, u);
        auditoria.registrar("Registrar resolución", e.getCodigo(), r.getResultado(), "Exitoso");
    }

    @Transactional
    public void archivar(UsuarioSesion u, String codigo, Solicitudes.Archivo a) {
        Expediente e = acceso.paraEditar(u, codigo);
        e.setEstado(Expediente.ARCHIVADO);
        e.setArchivado(true);
        if (e.getFechaCierre() == null) {
            e.setFechaCierre(LocalDate.now());
        }
        if (!Textos.vacio(a.getUbicacion())) {
            e.getDatos().put(CLAVE_UBICACION, a.getUbicacion().trim());
        }
        if (!Textos.vacio(a.getObservacion())) {
            e.getDatos().put(CLAVE_OBS_ARCHIVO, Textos.recortar(a.getObservacion()));
        }
        Historial ev = historial.registrar(e.getId(), "arc", "Expediente archivado", "Archivo del expediente",
                "Archivo definitivo con conservación íntegra de la trazabilidad."
                        + (Textos.vacio(a.getUbicacion()) ? "" : " Ubicación: " + a.getUbicacion().trim() + ".")
                        + (Textos.vacio(a.getObservacion()) ? "" : " Observación: " + a.getObservacion().trim()),
                u.getId(), null, null, "Archivado", null);
        if (a.getFecha() != null && a.getFecha().isBefore(LocalDate.now())) {
            ev.setFechaHora(LocalDateTime.of(a.getFecha(), LocalTime.now().withNano(0)));
        }
        tocar(e, u);
        auditoria.registrar("Archivar expediente", e.getCodigo(), a.getUbicacion(), "Exitoso");
    }

    @Transactional
    public void reabrir(UsuarioSesion u, String codigo) {
        Expediente e = acceso.paraVer(u, codigo);
        if (!acceso.puedeEditar(u, e)) {
            throw NegocioException.prohibido("No puede reabrir este expediente");
        }
        e.setEstado("En trámite");
        e.setArchivado(false);
        String quien = usuarios.findById(u.getId()).map(Usuario::getCorto).orElse(u.getUsuario());
        historial.registrar(e.getId(), "exp", "Expediente reabierto", "Reapertura del expediente", "Reabierto por " + quien + ".",
                u.getId(), null, null, "Completado", null);
        tocar(e, u);
        auditoria.registrar("Reabrir expediente", e.getCodigo(), null, "Exitoso");
    }

    /** Pago de la reparación integral: se registra y el expediente sigue abierto. */
    @Transactional
    public void registrarPago(UsuarioSesion u, String codigo, Solicitudes.Pago p, List<MultipartFile> soportes) {
        Expediente e = acceso.paraEditar(u, codigo);
        if (p.getMonto() == null || p.getMonto().signum() <= 0) {
            throw NegocioException.invalido("Ingrese el monto pagado");
        }
        ReparacionPago x = new ReparacionPago();
        x.setExpedienteId(e.getId());
        x.setFecha(p.getFecha() == null ? LocalDate.now() : p.getFecha());
        x.setMonto(p.getMonto());
        x.setDescripcion((Textos.vacio(p.getTipo()) ? "Comprobante de pago" : p.getTipo().trim()) + " · "
                + (Textos.vacio(p.getMedio()) ? "Sin medio" : p.getMedio().trim()) + (Textos.vacio(p.getObservacion()) ? "" : " · " + p.getObservacion().trim()));
        x.setUsuarioId(u.getId());
        for (MultipartFile f : soportes == null ? Collections.<MultipartFile>emptyList() : soportes) {
            x.getArchivos().add(archivos.guardar(f, u.getUsuario()).getId());
        }
        pagos.save(x);
        historial.registrar(e.getId(), "res", "Pago de reparación registrado", "Pago de " + Textos.usd(x.getMonto()) + " por reparación integral",
                x.getDescripcion(), u.getId(), null, null, "Registrado", null);
        tocar(e, u);
        auditoria.registrar("Registrar pago de reparación", e.getCodigo(), x.getMonto().toPlainString(), "Exitoso");
    }

    /** Cambia un pago de reparación (monto, fecha, respaldo, medio, observación) y le agrega comprobantes. */
    @Transactional
    public void editarPago(UsuarioSesion u, String codigo, Long pagoId, Solicitudes.Pago p, List<MultipartFile> soportes) {
        Expediente e = acceso.paraEditar(u, codigo);
        ReparacionPago x = pagos.findById(pagoId).filter(y -> e.getId().equals(y.getExpedienteId()))
                .orElseThrow(() -> NegocioException.noEncontrado("El pago no pertenece a este expediente"));
        if (p.getMonto() == null || p.getMonto().signum() <= 0) {
            throw NegocioException.invalido("Ingrese el monto pagado");
        }
        List<String> ch = new ArrayList<>();
        if (x.getMonto().compareTo(p.getMonto()) != 0) {
            ch.add("monto");
            x.setMonto(p.getMonto());
        }
        if (p.getFecha() != null && !p.getFecha().equals(x.getFecha())) {
            ch.add("fecha");
            x.setFecha(p.getFecha());
        }
        String desc = (Textos.vacio(p.getTipo()) ? "Comprobante de pago" : p.getTipo().trim()) + " · "
                + (Textos.vacio(p.getMedio()) ? "Sin medio" : p.getMedio().trim()) + (Textos.vacio(p.getObservacion()) ? "" : " · " + p.getObservacion().trim());
        if (!desc.equals(x.getDescripcion())) {
            ch.add("respaldo, medio u observación");
            x.setDescripcion(desc);
        }
        int n = 0;
        for (MultipartFile f : soportes == null ? Collections.<MultipartFile>emptyList() : soportes) {
            x.getArchivos().add(archivos.guardar(f, u.getUsuario()).getId());
            n++;
        }
        if (n > 0) {
            ch.add(n == 1 ? "1 comprobante agregado" : n + " comprobantes agregados");
        }
        if (ch.isEmpty()) {
            return;
        }
        historial.registrar(e.getId(), "act", "Pago de reparación actualizado", "Pago de " + Textos.usd(x.getMonto())
                + " del " + x.getFecha().format(FD), "Cambios: " + String.join(", ", ch) + ".", u.getId(), null, null, "Registrado", null);
        tocar(e, u);
        auditoria.registrar("Editar pago de reparación", e.getCodigo(), String.join(", ", ch), "Exitoso");
    }

    // ================================================================== ayudas

    private Usuario responsable(Long id) {
        if (id == null) {
            throw NegocioException.invalido("Seleccione el responsable");
        }
        return usuarios.findById(id).filter(x -> Boolean.TRUE.equals(x.getActivo()))
                .orElseThrow(() -> NegocioException.invalido("El responsable no existe o está inactivo"));
    }

    private static ExpedienteParte parte(int orden, String rol, String nombre, String id, String patrocinio) {
        ExpedienteParte p = new ExpedienteParte();
        p.setOrden(orden);
        p.setRol(Textos.vacio(rol) ? "Parte" : rol.trim());
        p.setNombre(nombre.trim());
        p.setIdentificacion(Textos.recortar(id));
        p.setPatrocinio(Textos.recortar(patrocinio));
        return p;
    }

    private static void validarParte(Solicitudes.ParteDato p) {
        String id = Textos.recortar(p.getIdentificacion());
        if (id != null && !"—".equals(id) && !id.matches("\\d{10}|\\d{13}")) {
            throw NegocioException.invalido("La identificación de «" + p.getNombre() + "» debe tener 10 o 13 dígitos");
        }
    }

    private static int etapaDe(Subproceso sp, String seguimiento) {
        if (seguimiento == null) {
            return 1;
        }
        for (int i = 0; i < sp.getSeguimientos().size(); i++) {
            if (sp.getSeguimientos().get(i).getNombre().equals(seguimiento)) {
                return i + 1;
            }
        }
        return 1;
    }

    private static Map<String, Object> limpiar(Map<String, Object> m) {
        Map<String, Object> r = new LinkedHashMap<>();
        if (m != null) {
            m.forEach((k, v) -> {
                if (k != null && !k.startsWith("_") && v != null && !(v instanceof String && ((String) v).trim().isEmpty())) {
                    r.put(k, v instanceof String ? ((String) v).trim() : v);
                }
            });
        }
        return r;
    }

    private static void tocar(Expediente e, UsuarioSesion u) {
        e.setModificadoPor(u.getUsuario());
        e.setFechaModificacion(LocalDateTime.now());
    }

    public static BigDecimal cero(BigDecimal b) {
        return b == null ? BigDecimal.ZERO : b;
    }
}
