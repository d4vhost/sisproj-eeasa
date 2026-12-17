package ec.com.eeasa.sisproj.comun.web;

import ec.com.eeasa.sisproj.comun.util.Textos;

import javax.servlet.http.HttpServletResponse;
import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;

/**
 * Cabeceras seguras para servir documentos: tipo según los primeros bytes reales (no según el nombre),
 * «inline» con nombre saneado, nosniff y sin caché.
 */
public final class Descargas {

    private Descargas() { }

    public static String tipoPorContenido(byte[] b, String nombre) {
        if (b != null && b.length >= 4) {
            if (b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F') {
                return "application/pdf";
            }
            if ((b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') {
                return "image/png";
            }
            if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8) {
                return "image/jpeg";
            }
            if (b[0] == 'P' && b[1] == 'K') {
                String n = nombre == null ? "" : nombre.toLowerCase();
                if (n.endsWith(".docx")) {
                    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
                }
                if (n.endsWith(".xlsx")) {
                    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
                }
                return "application/zip";
            }
            if ((b[0] & 0xFF) == 0xD0 && (b[1] & 0xFF) == 0xCF) {
                return "application/msword";
            }
        }
        return "application/octet-stream";
    }

    /** Solo PDF e imágenes se muestran dentro del visor; lo demás se descarga. */
    public static void cabeceras(HttpServletResponse res, String tipo, String nombre, Long bytes) {
        boolean enLinea = tipo.equals("application/pdf") || tipo.startsWith("image/");
        String n = Textos.nombreArchivo(nombre);
        String ascii = n.replaceAll("[^\\x20-\\x7E]", "_");
        String utf8;
        try {
            utf8 = URLEncoder.encode(n, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            utf8 = ascii;
        }
        res.setContentType(tipo);
        res.setHeader("Content-Disposition", (enLinea ? "inline" : "attachment") + "; filename=\"" + ascii + "\"; filename*=UTF-8''" + utf8);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "no-store");
        if (bytes != null && bytes > 0) {
            res.setContentLengthLong(bytes);
        }
    }
}
