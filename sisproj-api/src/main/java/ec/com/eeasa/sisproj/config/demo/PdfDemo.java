package ec.com.eeasa.sisproj.config.demo;

import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfWriter;

import java.awt.Color;
import java.io.ByteArrayOutputStream;

/** Solo desarrollo: arma un PDF sencillo para los documentos de prueba que no traen contenido. */
public final class PdfDemo {

    private PdfDemo() { }

    public static byte[] crear(String nombre, String referencia, String asunto, String remitente) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document d = new Document(PageSize.A4, 64, 64, 64, 64);
        PdfWriter.getInstance(d, out);
        d.open();
        Color azul = new Color(0x20, 0x31, 0x5F);
        Font cab = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, azul);
        Font tit = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15, Color.BLACK);
        Font txt = FontFactory.getFont(FontFactory.HELVETICA, 11, Color.DARK_GRAY);
        Font peq = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 9, Color.GRAY);
        d.add(new Paragraph("DOCUMENTO DE DEMOSTRACIÓN · SISPROJ", cab));
        d.add(new Paragraph(" "));
        d.add(new Paragraph(nombre.replaceAll("\\.[A-Za-z0-9]+$", "").replace('_', ' '), tit));
        d.add(new Paragraph(" "));
        if (referencia != null) {
            d.add(new Paragraph("Referencia: " + referencia, txt));
        }
        if (remitente != null) {
            d.add(new Paragraph("Remitente: " + remitente, txt));
        }
        if (asunto != null) {
            d.add(new Paragraph(" "));
            d.add(new Paragraph("Asunto: " + asunto, txt));
        }
        d.add(new Paragraph(" "));
        d.add(new Paragraph("Este archivo se generó automáticamente en el entorno de desarrollo para poder probar el visor de documentos. "
                + "En producción se muestra el documento original almacenado en sissol o en SISPROJ.", peq));
        d.close();
        return out.toByteArray();
    }
}
