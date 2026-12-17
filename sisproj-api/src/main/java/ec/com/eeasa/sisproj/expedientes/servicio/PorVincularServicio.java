package ec.com.eeasa.sisproj.expedientes.servicio;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Pagina;
import ec.com.eeasa.sisproj.externos.servicio.ExternoDto;
import ec.com.eeasa.sisproj.externos.servicio.ExternoServicio;
import ec.com.eeasa.sisproj.seguridad.UsuarioSesion;
import ec.com.eeasa.sisproj.sissol.servicio.SissolServicio;
import ec.com.eeasa.sisproj.sissol.servicio.TramiteFila;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * «Vincular a un expediente existente»: UN SOLO BUSCADOR para los trámites sissol (por Nº de trámite) y los documentos externos
 * (por Nº de oficio) que aún no tienen expediente. Pestañas Todos · sissol · Externos, el más reciente primero.
 */
@Service
@RequiredArgsConstructor
public class PorVincularServicio {

    public static final String TODOS = "Todos";
    public static final String SISSOL = "sissol";
    public static final String EXTERNOS = "Externos";

    private final SissolServicio sissol;
    private final ExternoServicio externos;

    /** Un trámite sissol o un documento externo pendiente. */
    @Getter
    @AllArgsConstructor
    public static class Item {
        private final String tipo;
        private final LocalDateTime fecha;
        private final TramiteFila tramite;
        private final ExternoDto externo;
    }

    @Getter
    @AllArgsConstructor
    public static class Respuesta {
        private final Pagina<Item> pagina;
        private final Map<String, Integer> conteos;
        /** Nº exacto de un trámite que ya no está pendiente: se dice dónde quedó. */
        private final List<TramiteFila> otros;
    }

    @Transactional(readOnly = true)
    public Respuesta listar(UsuarioSesion u, String filtro, String q, int pagina, int tamano) {
        List<Item> sis = sissol.porVincular(u, q).stream().map(t -> new Item("SIS", t.getFechaIngreso(), t, null)).collect(Collectors.toList());
        List<Item> ext = externos.porVincular(q).stream().map(c -> new Item("EXT", c.getFechaRecepcion(), null, c)).collect(Collectors.toList());
        List<Item> l = new ArrayList<>();
        if (!EXTERNOS.equals(filtro)) {
            l.addAll(sis);
        }
        if (!SISSOL.equals(filtro)) {
            l.addAll(ext);
        }
        l.sort(Comparator.comparing(Item::getFecha, Comparator.nullsFirst(Comparator.naturalOrder())).reversed());
        Map<String, Integer> n = new LinkedHashMap<>();
        n.put(TODOS, sis.size() + ext.size());
        n.put(SISSOL, sis.size());
        n.put(EXTERNOS, ext.size());
        List<TramiteFila> otros = new ArrayList<>();
        String qn = Textos.vacio(q) ? "" : q.trim().toLowerCase().replaceAll("\\s+", "");
        if (!qn.isEmpty()) {
            otros = sissol.buscarPorNumero(u, q, false).stream()
                    .filter(x -> !TramiteFila.SIN_VINCULAR.equals(x.getVinculacion()))
                    .filter(x -> x.getNumeroTramite().toLowerCase().replaceAll("\\s+", "").equals(qn) || String.valueOf(x.getNumero()).equals(qn))
                    .collect(Collectors.toList());
        }
        return new Respuesta(Pagina.deLista(l, pagina, tamano), n, otros);
    }
}
