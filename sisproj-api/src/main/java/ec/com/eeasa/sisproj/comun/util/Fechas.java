package ec.com.eeasa.sisproj.comun.util;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;

/** Fechas en texto, como las muestra la interfaz (correos y vistas previas). */
public final class Fechas {

    private static final String[] DIAS = {"lun", "mar", "mié", "jue", "vie", "sáb", "dom"};
    private static final String[] MESES = {"ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"};
    private static final DateTimeFormatter FD = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    private Fechas() {
    }

    /** 14/12/2026 */
    public static String fd(LocalDate d) {
        return d == null ? "—" : d.format(FD);
    }

    /** 14/12/2026 09:30 */
    public static String fdt(LocalDateTime d) {
        return d == null ? "—" : d.format(FD) + " " + d.format(HM);
    }

    /** lun 14 dic 2026 */
    public static String fdl(LocalDate d) {
        return d == null ? "—" : DIAS[d.getDayOfWeek().getValue() - 1] + " " + d.getDayOfMonth() + " " + MESES[d.getMonthValue() - 1] + " " + d.getYear();
    }

    /** Hoy · Mañana · Ayer · En 3 días · Hace 2 días */
    public static String rel(LocalDate d) {
        if (d == null) {
            return "—";
        }
        long n = ChronoUnit.DAYS.between(LocalDate.now(), d);
        return n == 0 ? "Hoy" : n == 1 ? "Mañana" : n == -1 ? "Ayer" : n > 0 ? "En " + n + " días" : "Hace " + (-n) + " días";
    }

    /** «3 días» · «1 día» */
    public static String pl(long n, String uno, String varios) {
        return n + " " + (n == 1 ? uno : varios);
    }
}
