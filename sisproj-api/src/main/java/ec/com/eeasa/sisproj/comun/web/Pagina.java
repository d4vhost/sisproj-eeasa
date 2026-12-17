package ec.com.eeasa.sisproj.comun.web;

import lombok.Getter;
import org.springframework.data.domain.Page;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Página de resultados para las tablas con el paginador de la SISSOL (página desde 1). */
@Getter
public class Pagina<T> {

    private final List<T> contenido;
    private final int pagina;
    private final int tamano;
    private final long total;
    private final int totalPaginas;

    public Pagina(List<T> contenido, int pagina, int tamano, long total) {
        this.contenido = contenido;
        this.pagina = pagina;
        this.tamano = tamano;
        this.total = total;
        this.totalPaginas = tamano <= 0 ? 1 : (int) Math.max(1, (total + tamano - 1) / tamano);
    }

    public static <E, T> Pagina<T> de(Page<E> p, Function<E, T> conv) {
        return new Pagina<>(p.getContent().stream().map(conv).collect(Collectors.toList()), p.getNumber() + 1, p.getSize(), p.getTotalElements());
    }

    /** Corta una lista ya filtrada y ordenada en memoria. */
    public static <T> Pagina<T> deLista(List<T> todos, int pagina, int tamano) {
        int tam = Math.max(1, tamano);
        int total = todos.size();
        int paginas = Math.max(1, (total + tam - 1) / tam);
        int p = Math.min(Math.max(1, pagina), paginas);
        int desde = (p - 1) * tam;
        return new Pagina<>(new ArrayList<>(todos.subList(Math.min(desde, total), Math.min(desde + tam, total))), p, tam, total);
    }
}
