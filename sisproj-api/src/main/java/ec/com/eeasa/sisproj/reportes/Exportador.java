package ec.com.eeasa.sisproj.reportes;

import com.lowagie.text.Document;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.stereotype.Component;

import javax.servlet.http.HttpServletResponse;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Exporta una {@link Tabla} a Excel (POI, en streaming), PDF (OpenPDF, horizontal) o CSV (UTF-8 con BOM y «;», como lo abre Excel
 * en español). Siempre como descarga (attachment), sin caché y con nosniff; cada exportación queda en la auditoría.
 */
@Component
@RequiredArgsConstructor
public class Exportador {

    private static final Color AZUL = new Color(0x20, 0x31, 0x5F);
    private final AuditoriaServicio auditoria;

    public void enviar(HttpServletResponse res, Tabla t, String formato, String nombreBase) throws IOException {
        enviar(res, java.util.Collections.singletonList(t), formato, nombreBase);
    }

    /** Varias tablas: en Excel, una hoja por tabla; en PDF y CSV, solo la primera. */
    public void enviar(HttpServletResponse res, List<Tabla> ts, String formato, String nombreBase) throws IOException {
        Tabla t = ts.get(0);
        String f = formato == null ? "xlsx" : formato.toLowerCase();
        byte[] b;
        String tipo;
        switch (f) {
            case "xlsx": b = xlsx(ts); tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; break;
            case "pdf": b = pdf(t); tipo = "application/pdf"; break;
            case "csv": b = csv(t); tipo = "text/csv;charset=UTF-8"; break;
            default: throw new NegocioException(org.springframework.http.HttpStatus.BAD_REQUEST, "Formato no permitido: use xlsx, pdf o csv.");
        }
        String nombre = nombreBase.replaceAll("[^A-Za-z0-9_-]", "_") + "_" + LocalDate.now() + "." + f;
        res.setContentType(tipo);
        String utf8;
        try {
            utf8 = URLEncoder.encode(nombre, "UTF-8");
        } catch (UnsupportedEncodingException e) {
            utf8 = nombre;
        }
        res.setHeader("Content-Disposition", "attachment; filename=\"" + nombre + "\"; filename*=UTF-8''" + utf8);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "no-store");
        res.setContentLength(b.length);
        auditoria.registrar("Exportar", nombre, t.getTitulo() + " · " + t.getFilas().size() + " filas", "Exitoso");
        try (OutputStream o = res.getOutputStream()) {
            o.write(b);
        }
    }

    public byte[] xlsx(Tabla t) throws IOException {
        return xlsx(java.util.Collections.singletonList(t));
    }

    /**
     * Una hoja por tabla: título, línea de datos, encabezado fijo (fila 4) con filtros, una columna por dato (enteros y USD como
     * números, «#,##0.00») y, si la hay, la fila de total.
     */
    public byte[] xlsx(List<Tabla> ts) throws IOException {
        try (SXSSFWorkbook wb = new SXSSFWorkbook(200); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Font negrita = wb.createFont();
            negrita.setBold(true);
            negrita.setFontHeightInPoints((short) 14);
            negrita.setColor(IndexedColors.DARK_BLUE.getIndex());
            Font blanca = wb.createFont();
            blanca.setBold(true);
            blanca.setColor(IndexedColors.WHITE.getIndex());
            Font gris = wb.createFont();
            gris.setItalic(true);
            gris.setColor(IndexedColors.GREY_50_PERCENT.getIndex());
            Font azul = wb.createFont();
            azul.setBold(true);
            azul.setColor(IndexedColors.DARK_BLUE.getIndex());
            CellStyle titulo = wb.createCellStyle();
            titulo.setFont(negrita);
            CellStyle linea = wb.createCellStyle();
            linea.setFont(gris);
            CellStyle cab = borde(wb.createCellStyle());
            cab.setFont(blanca);
            cab.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
            cab.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            cab.setWrapText(true);
            cab.setVerticalAlignment(VerticalAlignment.CENTER);
            CellStyle celda = borde(wb.createCellStyle());
            celda.setWrapText(true);
            celda.setVerticalAlignment(VerticalAlignment.TOP);
            CellStyle entero = borde(wb.createCellStyle());
            entero.setAlignment(HorizontalAlignment.CENTER);
            entero.setVerticalAlignment(VerticalAlignment.TOP);
            DataFormat fmt = wb.createDataFormat();
            CellStyle usd = borde(wb.createCellStyle());
            usd.setDataFormat(fmt.getFormat("#,##0.00"));
            usd.setVerticalAlignment(VerticalAlignment.TOP);
            CellStyle tot = borde(wb.createCellStyle());
            tot.setFont(azul);
            tot.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
            tot.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            tot.setWrapText(true);
            CellStyle totUsd = borde(wb.createCellStyle());
            totUsd.cloneStyleFrom(tot);
            totUsd.setDataFormat(fmt.getFormat("#,##0.00"));
            for (Tabla t : ts) {
                SXSSFSheet sh = wb.createSheet(hoja(t.getHoja() != null ? t.getHoja() : t.getTitulo()));
                boolean anchos = !t.getAnchos().isEmpty();
                if (!anchos) {
                    sh.trackAllColumnsForAutoSizing();
                }
                int r = 0;
                Cell c0 = sh.createRow(r++).createCell(0);
                c0.setCellValue(t.getTitulo());
                c0.setCellStyle(titulo);
                Cell c1 = sh.createRow(r++).createCell(0);
                c1.setCellValue(pie(t));
                c1.setCellStyle(linea);
                r++;
                Row h = sh.createRow(r++);
                h.setHeightInPoints(32);
                for (int i = 0; i < t.getColumnas().size(); i++) {
                    Cell c = h.createCell(i);
                    c.setCellValue(t.getColumnas().get(i));
                    c.setCellStyle(cab);
                }
                int primera = r;
                for (List<String> f : t.getFilas()) {
                    fila(sh.createRow(r++), f, t, celda, entero, usd);
                }
                int ultima = Math.max(primera, r - 1);
                if (t.getTotal() != null && !t.getFilas().isEmpty()) {
                    fila(sh.createRow(r), t.getTotal(), t, tot, tot, totUsd);
                }
                for (int i = 0; i < t.getColumnas().size(); i++) {
                    if (anchos && i < t.getAnchos().size()) {
                        sh.setColumnWidth(i, t.getAnchos().get(i) * 256);
                    } else {
                        sh.autoSizeColumn(i);
                        sh.setColumnWidth(i, Math.min(Math.max(sh.getColumnWidth(i), 10 * 256), 60 * 256));
                    }
                }
                if (!t.getColumnas().isEmpty()) {
                    sh.setAutoFilter(new org.apache.poi.ss.util.CellRangeAddress(primera - 1, ultima, 0, t.getColumnas().size() - 1));
                }
                sh.createFreezePane(t.getFijas(), 4);
            }
            wb.write(out);
            wb.dispose();
            return out.toByteArray();
        }
    }

    private static CellStyle borde(CellStyle s) {
        s.setBorderTop(BorderStyle.THIN);
        s.setBorderBottom(BorderStyle.THIN);
        s.setBorderLeft(BorderStyle.THIN);
        s.setBorderRight(BorderStyle.THIN);
        short g = IndexedColors.GREY_25_PERCENT.getIndex();
        s.setTopBorderColor(g);
        s.setBottomBorderColor(g);
        s.setLeftBorderColor(g);
        s.setRightBorderColor(g);
        return s;
    }

    /** Celdas de una fila: en las columnas numéricas, el texto se guarda como número (si no es número, queda como texto). */
    private static void fila(Row row, List<String> f, Tabla t, CellStyle texto, CellStyle entero, CellStyle usd) {
        for (int i = 0; i < f.size(); i++) {
            Cell c = row.createCell(i);
            String v = f.get(i) == null ? "" : f.get(i);
            boolean num = (t.getEnteros().contains(i) || t.getDinero().contains(i)) && v.matches("-?\\d+(\\.\\d+)?");
            if (num) {
                c.setCellValue(Double.parseDouble(v));
                c.setCellStyle(t.getDinero().contains(i) ? usd : entero);
            } else {
                c.setCellValue(v);
                c.setCellStyle(texto);
            }
        }
    }

    public byte[] pdf(Tabla t) {
        return pdf(java.util.Collections.singletonList(t));
    }

    /** Varias tablas en un PDF horizontal: la primera con el título del documento, las demás como secciones. */
    public byte[] pdf(List<Tabla> ts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document d = new Document(PageSize.A4.rotate(), 28, 28, 28, 28);
        PdfWriter.getInstance(d, out);
        d.open();
        com.lowagie.text.Font ft = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, AZUL);
        com.lowagie.text.Font fsec = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, AZUL);
        com.lowagie.text.Font fs = FontFactory.getFont(FontFactory.HELVETICA, 8, Color.GRAY);
        for (int i = 0; i < ts.size(); i++) {
            Tabla t = ts.get(i);
            d.add(new Paragraph(i == 0 ? "EEASA · SISPROJ · " + t.getTitulo() : t.getTitulo(), i == 0 ? ft : fsec));
            if (i == 0 || t.getSubtitulo() != null) {
                d.add(new Paragraph(i == 0 ? pie(t) : t.getSubtitulo(), fs));
            }
            d.add(new Paragraph(" ", fs));
            d.add(tablaPdf(t));
            d.add(new Paragraph(" ", fs));
        }
        d.close();
        return out.toByteArray();
    }

    private static PdfPTable tablaPdf(Tabla t) {
        com.lowagie.text.Font fh = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, Color.WHITE);
        com.lowagie.text.Font fc = FontFactory.getFont(FontFactory.HELVETICA, 8, Color.BLACK);
        PdfPTable tb = new PdfPTable(Math.max(1, t.getColumnas().size()));
        tb.setWidthPercentage(100);
        tb.setHeaderRows(1);
        for (String c : t.getColumnas()) {
            PdfPCell cell = new PdfPCell(new Phrase(c, fh));
            cell.setBackgroundColor(AZUL);
            cell.setPadding(4);
            tb.addCell(cell);
        }
        for (List<String> f : t.getFilas()) {
            for (String v : f) {
                PdfPCell cell = new PdfPCell(new Phrase(v, fc));
                cell.setPadding(3);
                cell.setBorderColor(new Color(0xD5, 0xDA, 0xE3));
                tb.addCell(cell);
            }
        }
        if (t.getFilas().isEmpty()) {
            PdfPCell cell = new PdfPCell(new Phrase("Sin registros", fc));
            cell.setColspan(Math.max(1, t.getColumnas().size()));
            tb.addCell(cell);
        }
        return tb;
    }

    public byte[] csv(Tabla t) {
        StringBuilder sb = new StringBuilder("\uFEFF");
        linea(sb, t.getColumnas());
        // montos con coma decimal, como los lee Excel en español
        t.getFilas().forEach(f -> {
            List<String> l = new java.util.ArrayList<>(f);
            for (Integer i : t.getDinero()) {
                if (i < l.size() && l.get(i) != null && l.get(i).matches("\\d+\\.\\d+")) {
                    l.set(i, l.get(i).replace('.', ','));
                }
            }
            linea(sb, l);
        });
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static void linea(StringBuilder sb, List<String> v) {
        for (int i = 0; i < v.size(); i++) {
            if (i > 0) {
                sb.append(';');
            }
            String x = v.get(i) == null ? "" : v.get(i).replace("\n", " · ");
            // evita fórmulas al abrir en Excel (inyección CSV)
            if (!x.isEmpty() && "=+-@".indexOf(x.charAt(0)) >= 0) {
                x = "'" + x;
            }
            sb.append('"').append(x.replace("\"", "\"\"")).append('"');
        }
        sb.append("\r\n");
    }

    private static String pie(Tabla t) {
        return (t.getSubtitulo() != null ? t.getSubtitulo() + " · " : "") + t.getFilas().size() + " registros · generado el "
                + LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"));
    }

    private static String hoja(String s) {
        String h = s.replaceAll("[\\\\/?*\\[\\]:]", " ");
        return h.length() > 31 ? h.substring(0, 31) : h;
    }
}
