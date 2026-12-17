package ec.com.eeasa.sisproj.externos.servicio;

import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.Lista;
import ec.com.eeasa.sisproj.catalogo.modelo.ListaItem;
import ec.com.eeasa.sisproj.catalogo.repositorio.ListaRepositorio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.documentos.modelo.Archivo;
import ec.com.eeasa.sisproj.documentos.servicio.ArchivoServicio;
import ec.com.eeasa.sisproj.documentos.servicio.DocumentoDto;
import ec.com.eeasa.sisproj.expedientes.modelo.Expediente;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.externos.modelo.DocumentoExterno;
import ec.com.eeasa.sisproj.externos.repositorio.ExternoRepositorio;
import ec.com.eeasa.sisproj.expedientes.servicio.CodigoServicio;
import ec.com.eeasa.sisproj.notificaciones.servicio.NotificacionServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.usuarios.modelo.Usuario;
import ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Bandeja externa: documentos que llegan fuera de sissol (correo empresarial, ventanilla, notificación electrónica).
 * El Nº de oficio es único (identifica al documento como una cédula).
 */
@Service
@RequiredArgsConstructor
public class ExternoServicio {

    private final ExternoRepositorio externos;
    private final ExpedienteRepositorio expedientes;
    private final ArchivoServicio archivos;
    private final CodigoServicio codigos;
    private final ListaRepositorio listas;
    private final UsuarioRepositorio usuarios;
    private final NotificacionServicio notificaciones;
    private final AuditoriaServicio auditoria;

    @Data
    public static class Bandeja {
        private Pagina<ExternoDto> pagina;
        private Map<String, Long> conteos = new LinkedHashMap<>();
        /** Pestaña con la que se respondió (al pedir ir a un documento se responde en «Todos»). */
        private String filtro;
    }

    @Data
    public static class Registro {
        private String numOficio;
        private LocalDateTime fechaRecepcion;
        private String remitente;
        private String correoRemitente;
        private String asunto;
    }

    public static String vinculacion(String estado) {
        return DocumentoExterno.VINCULADO.equals(estado) ? "Vinculado" : DocumentoExterno.DESCARTADO.equals(estado) ? "No requiere seguimiento" : "Sin vincular";
    }

    @Transactional(readOnly = true)
    public Bandeja bandeja(String filtroPedido, String qPedido, int pagina, int tamano, String ir) {
        final String filtro = Textos.vacio(ir) ? filtroPedido : "Todos";
        final String q = Textos.vacio(ir) ? qPedido : null;
        List<DocumentoExterno> todos = externos.findAllByOrderByFechaRecepcionDesc();
        Bandeja b = new Bandeja();
        b.getConteos().put("Todos", (long) todos.size());
        b.getConteos().put("Sin vincular", todos.stream().filter(x -> DocumentoExterno.SIN_VINCULAR.equals(x.getEstado())).count());
        b.getConteos().put("Vinculado", todos.stream().filter(x -> DocumentoExterno.VINCULADO.equals(x.getEstado())).count());
        String qn = norm(q);
        List<DocumentoExterno> l = todos.stream()
                .filter(x -> Textos.vacio(filtro) || "Todos".equals(filtro) || filtro.equals(vinculacion(x.getEstado())))
                .filter(x -> qn.isEmpty() || norm(x.getNumOficio()).contains(qn)).collect(Collectors.toList());
        if (!Textos.vacio(ir)) {
            for (int i = 0; i < l.size(); i++) {
                if (ir.equals(l.get(i).getCodigo())) {
                    pagina = i / tamano + 1;
                    break;
                }
            }
        }
        b.setFiltro(Textos.vacio(filtro) ? "Todos" : filtro);
        Pagina<DocumentoExterno> p = Pagina.deLista(l, pagina, tamano);
        b.setPagina(new Pagina<>(dtos(p.getContenido()), p.getPagina(), p.getTamano(), p.getTotal()));
        return b;
    }

    /** Pendientes y «Crear o vincular»: sin vincular, buscados por Nº de oficio. */
    @Transactional(readOnly = true)
    public Pagina<ExternoDto> sinVincular(String q, int pagina, int tamano) {
        String qn = norm(q);
        List<DocumentoExterno> l = externos.findByEstadoOrderByFechaRecepcionDesc(DocumentoExterno.SIN_VINCULAR).stream()
                .filter(x -> qn.isEmpty() || norm(x.getNumOficio()).contains(qn)).collect(Collectors.toList());
        Pagina<DocumentoExterno> p = Pagina.deLista(l, pagina, tamano);
        return new Pagina<>(dtos(p.getContenido()), p.getPagina(), p.getTamano(), p.getTotal());
    }

    /** «Vincular a un expediente existente»: documentos sin vincular cuyo Nº de oficio contiene lo escrito. */
    @Transactional(readOnly = true)
    public List<ExternoDto> porVincular(String q) {
        String qn = norm(q);
        return dtos(externos.findByEstadoOrderByFechaRecepcionDesc(DocumentoExterno.SIN_VINCULAR).stream()
                .filter(x -> qn.isEmpty() || norm(x.getNumOficio()).contains(qn)).collect(Collectors.toList()));
    }

    @Transactional(readOnly = true)
    public ExternoDto detalle(String codigo) {
        return dtos(Collections.singletonList(porCodigo(codigo))).get(0);
    }

    /** ¿Ya existe un documento con ese Nº de oficio? (para avisar antes de guardar). */
    @Transactional(readOnly = true)
    public Optional<ExternoDto> porOficio(String numOficio) {
        String k = norm(numOficio);
        if (k.isEmpty()) {
            return Optional.empty();
        }
        return externos.findAll().stream().filter(x -> norm(x.getNumOficio()).equals(k)).findFirst().map(x -> dtos(Collections.singletonList(x)).get(0));
    }

    @Transactional
    public DocumentoExterno registrar(UsuarioSesion u, Registro r, List<MultipartFile> adjuntos) {
        if (Textos.vacio(r.getNumOficio())) {
            throw NegocioException.invalido("Ingrese el Nº de oficio");
        }
        if (Textos.vacio(r.getRemitente())) {
            throw NegocioException.invalido("Ingrese el remitente o entidad externa");
        }
        if (Textos.vacio(r.getAsunto())) {
            throw NegocioException.invalido("Ingrese el asunto");
        }
        porOficio(r.getNumOficio()).ifPresent(x -> {
            throw NegocioException.conflicto("El Nº de oficio " + x.getNumOficio() + " ya está registrado (" + x.getCodigo() + ")");
        });
        if (adjuntos == null || adjuntos.isEmpty()) {
            throw NegocioException.invalido("Adjunte al menos un documento");
        }
        DocumentoExterno d = new DocumentoExterno();
        d.setCodigo(codigos.siguiente("COR"));
        d.setNumOficio(r.getNumOficio().trim());
        d.setFechaRecepcion(r.getFechaRecepcion() == null ? LocalDateTime.now() : r.getFechaRecepcion());
        d.setRemitente(r.getRemitente().trim());
        d.setCorreoRemitente(Textos.recortar(r.getCorreoRemitente()));
        d.setAsunto(r.getAsunto().trim());
        d.setEstado(DocumentoExterno.SIN_VINCULAR);
        d.setRegistradoPor(u.getId());
        d.setFechaRegistro(LocalDateTime.now());
        for (MultipartFile f : adjuntos) {
            Archivo a = archivos.guardar(f, u.getUsuario());
            d.getAdjuntos().add(a.getId());
        }
        externos.save(d);
        recordarRemitente(d.getRemitente(), d.getCorreoRemitente());
        for (Usuario x : usuarios.findByActivoOrderByNombre(true)) {
            if (!x.getId().equals(u.getId()) && !x.esAdministrador()) {
                notificaciones.crear(x.getId(), "ext", "Nuevo documento externo sin vincular", d.getRemitente() + " · " + d.getAsunto() + ".", "ext", d.getCodigo());
            }
        }
        auditoria.registrar("Registrar documento externo", d.getCodigo(), "Oficio " + d.getNumOficio(), "Exitoso");
        return d;
    }

    @Transactional
    public void descartar(UsuarioSesion u, String codigo, String motivo) {
        DocumentoExterno d = porCodigo(codigo);
        if (DocumentoExterno.VINCULADO.equals(d.getEstado())) {
            throw NegocioException.conflicto("El documento ya está vinculado a un expediente");
        }
        if (Textos.vacio(motivo)) {
            throw NegocioException.invalido("Seleccione un motivo");
        }
        d.setEstado(DocumentoExterno.DESCARTADO);
        d.setMotivoDescarte(motivo.trim());
        auditoria.registrar("Descartar documento externo", d.getCodigo(), motivo, "Exitoso");
    }

    @Transactional
    public void reactivar(UsuarioSesion u, String codigo) {
        DocumentoExterno d = porCodigo(codigo);
        if (DocumentoExterno.DESCARTADO.equals(d.getEstado())) {
            d.setEstado(DocumentoExterno.SIN_VINCULAR);
            d.setMotivoDescarte(null);
            auditoria.registrar("Reactivar documento externo", d.getCodigo(), null, "Exitoso");
        }
    }

    @Transactional(readOnly = true)
    public DocumentoExterno porCodigo(String codigo) {
        return externos.findByCodigo(codigo).orElseThrow(() -> NegocioException.noEncontrado("El documento externo " + codigo + " no existe"));
    }

    /** El adjunto pertenece al documento externo indicado. */
    @Transactional(readOnly = true)
    public void exigirAdjunto(String codigo, Long archivoId) {
        if (!porCodigo(codigo).getAdjuntos().contains(archivoId)) {
            throw NegocioException.noEncontrado("El archivo no pertenece a este documento");
        }
    }

    @Transactional(readOnly = true)
    public List<ExternoDto> dtos(List<DocumentoExterno> l) {
        Set<Long> arch = l.stream().flatMap(x -> x.getAdjuntos().stream()).collect(Collectors.toSet());
        Map<Long, DocumentoDto.ArchivoDto> meta = archivos.metadatos(arch);
        Set<Long> expIds = l.stream().map(DocumentoExterno::getExpedienteId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> cod = new HashMap<>();
        if (!expIds.isEmpty()) {
            for (Object[] r : expedientes.codigos(expIds)) {
                cod.put((Long) r[0], (String) r[1]);
            }
        }
        List<ExternoDto> r = new ArrayList<>();
        for (DocumentoExterno d : l) {
            ExternoDto x = new ExternoDto();
            x.setId(d.getId());
            x.setCodigo(d.getCodigo());
            x.setNumOficio(d.getNumOficio());
            x.setFechaRecepcion(d.getFechaRecepcion());
            x.setRemitente(d.getRemitente());
            x.setCorreoRemitente(d.getCorreoRemitente());
            x.setAsunto(d.getAsunto());
            x.setEstado(d.getEstado());
            x.setVinculacion(vinculacion(d.getEstado()));
            x.setMotivoDescarte(d.getMotivoDescarte());
            x.setExpediente(d.getExpedienteId() == null ? null : cod.get(d.getExpedienteId()));
            x.setRelacion(d.getRelacion());
            x.setFechaVinculo(d.getFechaVinculo());
            x.setVinculadoPor(d.getVinculadoPor());
            x.setRegistradoPor(d.getRegistradoPor());
            x.setFechaRegistro(d.getFechaRegistro());
            d.getAdjuntos().forEach(a -> {
                if (meta.containsKey(a)) {
                    x.getAdjuntos().add(meta.get(a));
                }
            });
            r.add(x);
        }
        return r;
    }

    /** El remitente nuevo se suma a la lista «remitentes» para elegirlo la próxima vez. */
    private void recordarRemitente(String remitente, String correo) {
        listas.findById("remitentes").ifPresent((Lista l) -> {
            boolean existe = l.getItems().stream().anyMatch(i -> Textos.normalizar(i.getValor()).equals(Textos.normalizar(remitente)));
            if (!existe) {
                ListaItem i = new ListaItem();
                i.setValor(remitente);
                i.setExtra(correo);
                i.setOrden(l.getItems().size() + 1);
                i.setActivo(true);
                l.getItems().add(i);
            }
        });
    }

    static String norm(String s) {
        return s == null ? "" : s.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
    }

    /** Usado al vincular: marca el documento como vinculado a un expediente. */
    @Transactional
    public DocumentoExterno marcarVinculado(UsuarioSesion u, String codigo, Expediente e, String relacion) {
        DocumentoExterno d = porCodigo(codigo);
        if (DocumentoExterno.VINCULADO.equals(d.getEstado())) {
            throw NegocioException.conflicto("El documento " + codigo + " ya está vinculado a otro expediente");
        }
        d.setEstado(DocumentoExterno.VINCULADO);
        d.setMotivoDescarte(null);
        d.setExpedienteId(e.getId());
        d.setRelacion(relacion);
        d.setFechaVinculo(LocalDateTime.now());
        d.setVinculadoPor(u.getId());
        return d;
    }
}
