package ec.com.eeasa.sisproj.correo;

import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.notificaciones.servicio.VistaCorreo;

/**
 * El correo automático en HTML con estilos en línea (los clientes de correo ignoran las hojas de estilo): la misma ficha que muestra
 * la vista previa de Notificaciones y de Configuración de alertas (mail-card del prototipo), con el logotipo como imagen incrustada
 * (cid:logo). También arma la versión de texto plano.
 */
public final class CorreoHtml {

    public static final String CID_LOGO = "logo";
    private static final String FUENTE = "font-family:Tahoma,Arial,Verdana,Helvetica,sans-serif;";

    private CorreoHtml() {
    }

    /** enlace: a dónde lleva el botón (null: el botón no se muestra como enlace). */
    public static String html(VistaCorreo.Correo c, String enlace) {
        StringBuilder b = new StringBuilder(4096);
        b.append("<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"UTF-8\"><title>").append(e(c.getAsunto())).append("</title></head>")
                .append("<body style=\"margin:0;padding:16px;background:#DFE8F6;").append(FUENTE).append("\">")
                .append("<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" align=\"center\" style=\"width:100%;max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #99BBE8;border-collapse:separate\">")
                // encabezado azul con el logotipo
                .append("<tr><td style=\"background:#20315F;color:#ffffff;padding:7px 12px\"><table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\"><tr>")
                .append("<td style=\"width:36px;padding-right:10px\"><img src=\"cid:").append(CID_LOGO).append("\" width=\"34\" height=\"34\" alt=\"EEASA\" style=\"display:block;border:1px solid #D0D0D0;background:#ffffff\"></td>")
                .append("<td style=\"").append(FUENTE).append("color:#ffffff\"><div style=\"font-weight:700;font-size:13.5px;letter-spacing:.02em\">SISPROJ · EEASA</div>")
                .append("<div style=\"font-size:11px\">Asesoría Jurídica · Sistema de Procesos Jurídicos</div></td></tr></table></td></tr>")
                // franja del título
                .append("<tr><td style=\"background:#E3F2FD;border-bottom:1px solid #99BBE8;color:").append(c.isUrgente() ? "#E50000" : "#15428B")
                .append(";font-weight:700;font-size:12.8px;padding:6px 14px;").append(FUENTE).append("\">").append(e(c.getTitulo())).append("</td></tr>")
                .append("<tr><td style=\"padding:12px 16px 14px;font-size:12.5px;color:#333333;line-height:1.5;").append(FUENTE).append("\">");
        if (!Textos.vacio(c.getSaludo())) {
            b.append("<p style=\"margin:0 0 8px\">").append(e(c.getSaludo())).append("</p>");
        }
        if (!Textos.vacio(c.getIntro())) {
            b.append("<p style=\"margin:0 0 8px\">").append(e(c.getIntro())).append("</p>");
        }
        if (!c.getFilas().isEmpty()) {
            b.append("<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"width:100%;border-collapse:collapse;margin:10px 0 12px;font-size:12px\">");
            for (VistaCorreo.Fila f : c.getFilas()) {
                b.append("<tr><td style=\"padding:5px 8px;border:1px solid #D0D0D0;vertical-align:top;background:#F1F1F1;color:#333333;width:34%;font-weight:700;").append(FUENTE).append("\">")
                        .append(e(f.getK())).append("</td><td style=\"padding:5px 8px;border:1px solid #D0D0D0;vertical-align:top;").append(FUENTE).append("\">");
                String v = e(f.getV());
                if (f.isNegrita()) {
                    b.append("<b").append(f.isRojo() ? " style=\"color:#E50000\"" : "").append('>').append(v).append("</b>");
                } else {
                    b.append(v);
                }
                b.append(e(f.getResto()));
                for (String l : f.getLineas()) {
                    b.append("<br>").append(e(l));
                }
                b.append("</td></tr>");
            }
            b.append("</table>");
        }
        if (!Textos.vacio(c.getCierre())) {
            b.append("<p style=\"margin:0 0 10px\">").append(e(c.getCierre())).append("</p>");
        }
        if (!Textos.vacio(c.getBoton()) && !Textos.vacio(enlace)) {
            b.append("<a href=\"").append(e(enlace)).append("\" style=\"display:inline-block;padding:5px 12px;border:1px solid #B5B8C8;border-radius:3px;background:#F1F1F1;color:#333333;font-size:12.5px;text-decoration:none;")
                    .append(FUENTE).append("\">").append(e(c.getBoton())).append("</a>");
        }
        b.append("</td></tr>")
                .append("<tr><td style=\"padding:7px 14px;font-size:10.5px;line-height:1.45;color:#444444;border-top:1px solid #99BBE8;background:#E0ECFF;").append(FUENTE).append("\">")
                .append("Mensaje automático del SISPROJ de la EEASA · no responda a este correo.</td></tr>")
                .append("</table></body></html>");
        return b.toString();
    }

    /** El mismo contenido en texto plano (parte alternativa del mensaje). */
    public static String texto(VistaCorreo.Correo c, String enlace) {
        StringBuilder b = new StringBuilder(1024);
        b.append("SISPROJ · EEASA — ").append(n(c.getTitulo())).append("\n\n");
        if (!Textos.vacio(c.getSaludo())) {
            b.append(c.getSaludo()).append("\n\n");
        }
        if (!Textos.vacio(c.getIntro())) {
            b.append(c.getIntro()).append("\n\n");
        }
        for (VistaCorreo.Fila f : c.getFilas()) {
            b.append("  ").append(f.getK()).append(": ").append(n(f.getV())).append(n(f.getResto()));
            for (String l : f.getLineas()) {
                b.append("\n    ").append(l);
            }
            b.append('\n');
        }
        if (!Textos.vacio(c.getCierre())) {
            b.append('\n').append(c.getCierre()).append('\n');
        }
        if (!Textos.vacio(enlace)) {
            b.append('\n').append(n(c.getBoton())).append(": ").append(enlace).append('\n');
        }
        b.append("\n—\nMensaje automático del SISPROJ de la EEASA · no responda a este correo.\n");
        return b.toString();
    }

    private static String n(String s) {
        return s == null ? "" : s;
    }

    /** Escapa el texto para HTML (los datos vienen de los expedientes y de sissol). */
    static String e(String s) {
        if (s == null) {
            return "";
        }
        StringBuilder b = new StringBuilder(s.length() + 16);
        for (char ch : s.toCharArray()) {
            switch (ch) {
                case '&': b.append("&amp;"); break;
                case '<': b.append("&lt;"); break;
                case '>': b.append("&gt;"); break;
                case '"': b.append("&quot;"); break;
                case '\'': b.append("&#39;"); break;
                default: b.append(ch);
            }
        }
        return b.toString();
    }
}
