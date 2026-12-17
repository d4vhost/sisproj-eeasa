package ec.com.eeasa.sisproj.busqueda;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.documentos.modelo.Documento;
import ec.com.eeasa.sisproj.documentos.repositorio.DocumentoRepositorio;
import ec.com.eeasa.sisproj.expedientes.repositorio.ExpedienteRepositorio;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteConsulta;
import ec.com.eeasa.sisproj.expedientes.servicio.ExpedienteFila;
import ec.com.eeasa.sisproj.historial.Historial;
import ec.com.eeasa.sisproj.historial.HistorialServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import ec.com.eeasa.sisproj.sissol.servicio.TramiteFila;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Búsqueda avanzada: combina criterios para localizar expedientes, trámites sissol, documentos y actuaciones, en UNA lista
 * (primero expedientes, luego sissol, documentos y actuaciones). Solo lo que la persona puede ver.
 */
@Service
@RequiredArgsConstructor
public class BusquedaAvanzadaServicio {

    private final ExpedienteConsulta consulta;
    private final ExpedienteRepositorio expedientes;
    private final SissolServicio sissol;
    private final DocumentoRepositorio documentos;
    private final HistorialServicio.Repositorio historial;
    private final ec.com.eeasa.sisproj.usuarios.repositorio.UsuarioRepositorio usuarios;

    @Data
    public static class Criterios {
        private String q;
        private String codigo;
        private String sis;
        private String causa;
        private String persona;
        private String proceso;
        private String estado;
        private Long responsable;
        @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
        private LocalDate desde;
        @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
        private LocalDate hasta;
        /** exp, sis, doc, act (vacío = todo). */
        private Set<String> en = new HashSet<>();
        private int pagina = 1;
        private int tamano = 10;
    }

    @Getter
    @AllArgsConstructor
    public static class Fila {
        /** Expediente · Trámite sissol · Documento · Actuación */
        private final String tipo;
        private final String codigo;
        private final String codigoDetalle;
        private final String descripcion;
        private final String detalle;
        private final Long responsableId;
        private final LocalDate fecha;
        private final String estado;
        private final String expediente;
        private final String procesoId;
        private final Long emtrId;
        private final Long archivoId;
    }

    @Transactional(readOnly = true)
    public Pagina<Fila> buscar(UsuarioSesion u, Criterios c) {
        return Pagina.deLista(resultados(u, c), c.getPagina(), Math.min(Math.max(c.getTamano(), 1), 100));
    }

    /** Todos los resultados como tabla (Exportar). */
    @Transactional(readOnly = true)
    public ec.com.eeasa.sisproj.reportes.Tabla tabla(UsuarioSesion u, Criterios c) {
        java.time.format.DateTimeFormatter fd = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy");
        ec.com.eeasa.sisproj.reportes.Tabla t = new ec.com.eeasa.sisproj.reportes.Tabla("Búsqueda avanzada")
                .columnas("Tipo", "Código / Nº", "Descripción", "Detalle", "Responsable", "Fecha", "Estado");
        Map<Long, String> nombres = new HashMap<>();
        usuarios.findAll().forEach(x -> nombres.put(x.getId(), x.getCorto()));
        for (Fila f : resultados(u, c)) {
            t.fila(f.getTipo(), f.getCodigo() + (f.getCodigoDetalle() == null ? "" : " · " + f.getCodigoDetalle()), f.getDescripcion(), f.getDetalle(),
                    f.getResponsableId() == null ? "—" : nombres.getOrDefault(f.getResponsableId(), ""), f.getFecha() == null ? "" : f.getFecha().format(fd),
                    f.getEstado() == null ? "—" : f.getEstado());
        }
        return t;
    }

    private List<Fila> resultados(UsuarioSesion u, Criterios c) {
        String q = Textos.normalizar(c.getQ());
        String cod = Textos.normalizar(c.getCodigo());
        String sis = Textos.normalizar(c.getSis());
        String cau = Textos.normalizar(c.getCausa());
        String per = Textos.normalizar(c.getPersona());
        boolean todo = c.getEn() == null || c.getEn().isEmpty();
        List<Fila> out = new ArrayList<>();

        List<ExpedienteFila> vis = consulta.buscar(u, null);
        Map<Long, ExpedienteFila> porId = vis.stream().collect(Collectors.toMap(ExpedienteFila::getId, Function.identity(), (a, b) -> a));

        if (todo || c.getEn().contains("exp")) {
            Set<Long> conTexto = q.isEmpty() ? null : consulta.buscar(u, c.getQ()).stream().map(ExpedienteFila::getId).collect(Collectors.toSet());
            Map<Long, String> personas = new HashMap<>();
            if (!per.isEmpty()) {
                for (Object[] p : expedientes.partes()) {
                    personas.merge((Long) p[0], Textos.normalizar(p[2] + " " + (p[3] == null ? "" : p[3])), (a, b) -> a + " " + b);
                }
            }
            for (ExpedienteFila e : vis) {
                if ((conTexto == null || conTexto.contains(e.getId()))
                        && (cod.isEmpty() || Textos.normalizar(e.getCodigo()).contains(cod))
                        && (sis.isEmpty() || e.getTramites().stream().anyMatch(t -> Textos.normalizar(t).contains(sis)))
                        && (cau.isEmpty() || Textos.normalizar(e.getNumCausa()).contains(cau))
                        && (per.isEmpty() || personas.getOrDefault(e.getId(), "").contains(per))
                        && (Textos.vacio(c.getProceso()) || c.getProceso().equals(e.getProcesoId()))
                        && (Textos.vacio(c.getEstado()) || c.getEstado().equals(e.getEstado()))
                        && (c.getResponsable() == null || c.getResponsable().equals(e.getResponsableId()))
                        && enRango(e.getFechaApertura(), c)) {
                    out.add(new Fila("Expediente", e.getCodigo(), null, e.getAsunto(), Textos.vacio(e.getNumCausa()) ? null : "Causa / ref.: " + e.getNumCausa(),
                            e.getResponsableId(), e.getFechaApertura(), e.getEstado(), e.getCodigo(), e.getProcesoId(), null, null));
                }
            }
        }

        boolean soloExp = !cod.isEmpty() || !cau.isEmpty() || !per.isEmpty() || !Textos.vacio(c.getProceso()) || !Textos.vacio(c.getEstado()) || c.getResponsable() != null;
        if ((todo || c.getEn().contains("sis")) && !soloExp) {
            sissol.visibles(u).stream()
                    .filter(x -> q.isEmpty() || Textos.normalizar(x.getNumeroTramite() + " " + x.getAsunto() + " " + x.getSolicitante() + " " + x.getNumeroOficio()).contains(q))
                    .filter(x -> sis.isEmpty() || Textos.normalizar(x.getNumeroTramite() + " " + x.getNumeroOficio()).contains(sis))
                    .filter(x -> enRango(x.getFechaIngreso() == null ? null : x.getFechaIngreso().toLocalDate(), c))
                    .sorted(Comparator.comparing(TramiteFila::getFechaIngreso, Comparator.nullsFirst(Comparator.naturalOrder())).reversed())
                    .forEach(x -> out.add(new Fila("Trámite sissol", x.getNumeroTramite(), Textos.vacio(x.getNumeroOficio()) ? "Sin N. Oficio" : x.getNumeroOficio(),
                            x.getAsunto(), x.getSolicitante(), null, x.getFechaIngreso() == null ? null : x.getFechaIngreso().toLocalDate(), x.getVinculacion(),
                            null, null, x.getEmtrId(), null)));
        }

        if ((todo || c.getEn().contains("doc")) && cau.isEmpty() && per.isEmpty()) {
            for (Documento d : documentos.findAll()) {
                ExpedienteFila e = porId.get(d.getExpedienteId());
                if (e == null || d.getArchivoId() == null) {
                    continue;
                }
                if ((q.isEmpty() || Textos.normalizar(d.getNombre() + " " + d.getTipoDocumento() + " " + e.getCodigo()).contains(q))
                        && (cod.isEmpty() || Textos.normalizar(e.getCodigo()).contains(cod))) {
                    out.add(new Fila("Documento", e.getCodigo(), null, d.getNombre(), d.getTipoDocumento(), e.getResponsableId(), d.getFecha(), null,
                            e.getCodigo(), e.getProcesoId(), null, d.getArchivoId()));
                }
            }
        }

        if ((todo || c.getEn().contains("act")) && !q.isEmpty()) {
            for (Historial h : historial.findAll()) {
                ExpedienteFila e = porId.get(h.getExpedienteId());
                if (e != null && HistorialServicio.ACTUACIONES.contains(h.getCategoria()) && Textos.normalizar(h.getTitulo() + " " + h.getDescripcion() + " " + h.getTipo()).contains(q)) {
                    out.add(new Fila("Actuación", e.getCodigo(), null, h.getTitulo(), h.getTipo(), e.getResponsableId(),
                            h.getFechaHora() == null ? null : h.getFechaHora().toLocalDate(), h.getEstado(), e.getCodigo(), e.getProcesoId(), null, null));
                }
            }
        }
        return out;
    }

    private static boolean enRango(LocalDate f, Criterios c) {
        return (c.getDesde() == null || (f != null && !f.isBefore(c.getDesde()))) && (c.getHasta() == null || (f != null && !f.isAfter(c.getHasta())));
    }
}
