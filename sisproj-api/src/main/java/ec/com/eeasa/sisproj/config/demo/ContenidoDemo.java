package ec.com.eeasa.sisproj.config.demo;

import ec.com.eeasa.sisproj.config.SisprojPropiedades;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;

/**
 * Solo desarrollo (sisproj.sissol.demo=true): pone un PDF de muestra en los archivos de prueba que vienen sin contenido,
 * tanto en la base propia (H2) como en la COPIA H2 de las vistas de sissol. Nunca se activa en producción.
 */
@Slf4j
@Component
@Order(20)
@RequiredArgsConstructor
@ConditionalOnProperty(name = "sisproj.sissol.demo", havingValue = "true")
public class ContenidoDemo implements ApplicationRunner {

    private final DataSource propia;
    private final SisprojPropiedades props;

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!props.getSissol().isDemo() || props.getSissol().getUrl() == null || !props.getSissol().getUrl().startsWith("jdbc:h2:mem:")) {
            return;
        }
        JdbcTemplate jt = new JdbcTemplate(propia);
        List<Map<String, Object>> l = jt.queryForList("SELECT ID, NOMBRE FROM SPJ_ARCHIVO WHERE CONTENIDO IS NULL AND LOWER(NOMBRE) LIKE '%.pdf'");
        for (Map<String, Object> r : l) {
            byte[] b = PdfDemo.crear((String) r.get("NOMBRE"), null, null, null);
            jt.update("UPDATE SPJ_ARCHIVO SET CONTENIDO = ?, BYTES = ?, SHA256 = ? WHERE ID = ?", b, b.length, sha(b), r.get("ID"));
        }
        // copia H2 de sissol: conexión propia de escritura (el pool de sissol es de solo lectura)
        org.springframework.jdbc.datasource.DriverManagerDataSource ds = new org.springframework.jdbc.datasource.DriverManagerDataSource(
                props.getSissol().getUrl(), props.getSissol().getUsuario(), props.getSissol().getClave());
        JdbcTemplate sj = new JdbcTemplate(ds);
        String e = props.getSissol().getEsquema() + ".";
        List<Map<String, Object>> d = sj.queryForList("SELECT c.ETAD_ID, c.EMTR_ID, c.NOMBRE, t.NUMERO_TRAMITE, t.ASUNTO, TRIM(COALESCE(t.NOMBRE_SOLICITANTE, '') || ' ' || COALESCE(t.APELLIDO_SOLICITANTE, '')) AS SOLICITANTE FROM " + e
                + "VW_JUR_DOCUMENTO_CONTENIDO c LEFT JOIN " + e + "VW_JUR_TRAMITE t ON t.EMTR_ID = c.EMTR_ID WHERE c.CONTENIDO IS NULL");
        for (Map<String, Object> r : d) {
            String n = (String) r.get("NOMBRE");
            if (n == null || !n.toLowerCase().endsWith(".pdf")) {
                continue;
            }
            byte[] b = PdfDemo.crear(n, "Trámite sissol " + r.get("NUMERO_TRAMITE"), (String) r.get("ASUNTO"), (String) r.get("SOLICITANTE"));
            sj.update("UPDATE " + e + "VW_JUR_DOCUMENTO_CONTENIDO SET CONTENIDO = ? WHERE ETAD_ID = ? AND EMTR_ID = ?", b, r.get("ETAD_ID"), r.get("EMTR_ID"));
        }
        log.info("Contenido de prueba: {} archivos propios y {} documentos de sissol", l.size(), d.size());
    }

    private static String sha(byte[] b) throws Exception {
        StringBuilder s = new StringBuilder();
        for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) {
            s.append(String.format("%02x", x));
        }
        return s.toString();
    }
}
