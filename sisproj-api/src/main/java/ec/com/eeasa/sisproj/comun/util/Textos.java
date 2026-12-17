package ec.com.eeasa.sisproj.comun.util;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.Normalizer;
import java.util.Locale;

/** Utilidades de texto: búsquedas sin tildes ni mayúsculas, recortes y nombres de archivo seguros. */
public final class Textos {

    private Textos() { }

    public static boolean vacio(String s) {
        return s == null || s.trim().isEmpty();
    }

    public static String recortar(String s) {
        return vacio(s) ? null : s.trim();
    }

    /** Minúsculas y sin tildes: «María Belén» → «maria belen». */
    public static String normalizar(String s) {
        if (s == null) {
            return "";
        }
        String n = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return n.toLowerCase(Locale.ROOT).trim();
    }

    public static boolean contiene(String texto, String buscado) {
        return vacio(buscado) || normalizar(texto).contains(normalizar(buscado));
    }

    /** Nombre de archivo seguro para la cabecera Content-Disposition (sin comillas ni saltos). */
    /** 1200.5 → «USD 1.200,50» (como se escriben los montos en el sistema). */
    public static String usd(BigDecimal n) {
        DecimalFormatSymbols s = new DecimalFormatSymbols(Locale.ROOT);
        s.setGroupingSeparator('.');
        s.setDecimalSeparator(',');
        return "USD " + new DecimalFormat("#,##0.00", s).format((n == null ? BigDecimal.ZERO : n).setScale(2, RoundingMode.HALF_UP));
    }

    public static String nombreArchivo(String nombre) {
        String n = nombre == null ? "documento" : nombre.replaceAll("[\\r\\n\"\\\\/]", "_").trim();
        return n.isEmpty() ? "documento" : n;
    }
}
