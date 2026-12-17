package ec.com.eeasa.sisproj;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.web.servlet.support.SpringBootServletInitializer;
import org.springframework.scheduling.annotation.EnableScheduling;

import javax.annotation.PostConstruct;
import java.util.TimeZone;

/**
 * SISPROJ · Sistema de Procesos Jurídicos de EEASA.
 * <p>
 * Monolito modular: cada paquete de primer nivel es un módulo del negocio (expedientes, sissol, externos, actividades,
 * notificaciones, reportes…) con sus capas web → servicio → repositorio → modelo. Se despliega como WAR en WebLogic
 * (extiende {@link SpringBootServletInitializer}) o se ejecuta solo con el Tomcat embebido en desarrollo.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class SisprojApplication extends SpringBootServletInitializer {

    public static void main(String[] args) {
        SpringApplication.run(SisprojApplication.class, args);
    }

    @Override
    protected SpringApplicationBuilder configure(SpringApplicationBuilder builder) {
        return builder.sources(SisprojApplication.class);
    }

    @PostConstruct
    void zonaHoraria() {
        TimeZone.setDefault(TimeZone.getTimeZone("America/Guayaquil"));
    }
}
