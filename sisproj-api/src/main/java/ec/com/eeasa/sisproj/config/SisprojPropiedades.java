package ec.com.eeasa.sisproj.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.ArrayList;
import java.util.List;

/** Propiedades propias del SISPROJ (prefijo {@code sisproj.} en application*.properties). */
@Getter
@Setter
@ConfigurationProperties(prefix = "sisproj")
public class SisprojPropiedades {

    private Jwt jwt = new Jwt();
    private Seguridad seguridad = new Seguridad();
    private Sissol sissol = new Sissol();
    private Correo correo = new Correo();
    private Alertas alertas = new Alertas();
    private Demo demo = new Demo();
    private AdminInicial adminInicial = new AdminInicial();
    private Cors cors = new Cors();

    @Getter @Setter
    public static class Jwt {
        private String secreto;
        private int horas = 10;
    }

    @Getter @Setter
    public static class Seguridad {
        private int intentosMaximos = 3;
        private int minutosBloqueo = 15;
    }

    /** Conexión de SOLO LECTURA a las vistas VW_JUR_* de sissol. */
    @Getter @Setter
    public static class Sissol {
        private String jndiName;
        private String url;
        private String usuario;
        private String clave;
        private String esquema = "ROOTSOLICITUD";
        private int tiempoConsultaSegundos = 20;
        /** true = copia de desarrollo en H2 (se crea y llena al arrancar). */
        private boolean demo;
    }

    @Getter @Setter
    public static class Correo {
        private String url;
        private String apiKey;
        private String remitente;
    }

    @Getter @Setter
    public static class Alertas {
        private String cron = "0 30 7 * * *";
    }

    @Getter @Setter
    public static class Demo {
        /** Contraseña de las cuentas de demostración (solo perfil dev). */
        private String clave;
    }

    @Getter @Setter
    public static class AdminInicial {
        private String usuario;
        private String clave;
    }

    @Getter @Setter
    public static class Cors {
        private List<String> origenes = new ArrayList<>();
    }
}
