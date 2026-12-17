package ec.com.eeasa.sisproj.reportes;

import lombok.Getter;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Tabla simple (título, columnas y filas de texto) que se exporta a Excel, PDF o CSV. */
@Getter
public class Tabla {

    private final String titulo;
    private String subtitulo;
    private final List<String> columnas = new ArrayList<>();
    private final List<List<String>> filas = new ArrayList<>();
    /** Opcional (Excel): nombre de la hoja, ancho de cada columna (en caracteres), columnas numéricas (enteros o USD con dos
     *  decimales: el texto se guarda como número, «1200.50»), fila de total al final y columnas fijas a la izquierda. */
    private String hoja;
    private final List<Integer> anchos = new ArrayList<>();
    private final Set<Integer> enteros = new HashSet<>();
    private final Set<Integer> dinero = new HashSet<>();
    private List<String> total;
    private int fijas;

    public Tabla(String titulo) {
        this.titulo = titulo;
    }

    public Tabla subtitulo(String s) {
        this.subtitulo = s;
        return this;
    }

    public Tabla hoja(String h) {
        this.hoja = h;
        return this;
    }

    public Tabla anchos(Integer... a) {
        anchos.addAll(Arrays.asList(a));
        return this;
    }

    public Tabla enteros(Integer... i) {
        enteros.addAll(Arrays.asList(i));
        return this;
    }

    public Tabla dinero(Integer... i) {
        dinero.addAll(Arrays.asList(i));
        return this;
    }

    public Tabla fijas(int n) {
        this.fijas = n;
        return this;
    }

    public Tabla total(Object... v) {
        List<String> f = new ArrayList<>();
        for (Object o : v) {
            f.add(o == null ? "" : String.valueOf(o));
        }
        this.total = f;
        return this;
    }

    public Tabla columnas(String... c) {
        columnas.addAll(Arrays.asList(c));
        return this;
    }

    public Tabla fila(Object... v) {
        List<String> f = new ArrayList<>();
        for (Object o : v) {
            f.add(o == null ? "" : String.valueOf(o));
        }
        filas.add(f);
        return this;
    }
}
