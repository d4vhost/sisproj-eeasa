package ec.com.eeasa.sisproj.config;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.init.DataSourceInitializer;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.jdbc.datasource.lookup.JndiDataSourceLookup;
import org.springframework.util.StringUtils;

import javax.sql.DataSource;

/**
 * Las dos conexiones del SISPROJ:
 * <ul>
 *   <li><b>principal</b>: esquema propio (tablas SPJ_*). JPA y Flyway la usan.</li>
 *   <li><b>sissol</b>: SOLO LECTURA sobre las vistas VW_JUR_*. Se usa únicamente con SQL explícito
 *       ({@link NamedParameterJdbcTemplate}); no hay entidades JPA sobre sissol, así nunca se escribe allí por error.</li>
 * </ul>
 * En producción ambas vienen de WebLogic por JNDI; en desarrollo son bases H2 en memoria.
 */
@Configuration(proxyBeanMethods = false)
public class DatosConfig {

    @Bean
    @Primary
    @ConfigurationProperties("spring.datasource")
    public DataSourceProperties principalPropiedades() {
        return new DataSourceProperties();
    }

    @Bean
    @Primary
    public DataSource dataSource(DataSourceProperties principalPropiedades) {
        if (StringUtils.hasText(principalPropiedades.getJndiName())) {
            return new JndiDataSourceLookup().getDataSource(principalPropiedades.getJndiName());
        }
        HikariDataSource ds = principalPropiedades.initializeDataSourceBuilder().type(HikariDataSource.class).build();
        ds.setPoolName("sisproj");
        return ds;
    }

    @Bean
    @Qualifier("sissol")
    public DataSource sissolDataSource(SisprojPropiedades props) {
        SisprojPropiedades.Sissol s = props.getSissol();
        if (StringUtils.hasText(s.getJndiName())) {
            return new JndiDataSourceLookup().getDataSource(s.getJndiName());
        }
        HikariDataSource ds = new HikariDataSource();
        ds.setPoolName("sissol-ro");
        ds.setJdbcUrl(s.getUrl());
        ds.setUsername(s.getUsuario());
        ds.setPassword(s.getClave());
        ds.setReadOnly(true);
        ds.setMaximumPoolSize(5);
        return ds;
    }

    @Bean
    @Qualifier("sissol")
    public NamedParameterJdbcTemplate sissolJdbc(@Qualifier("sissol") DataSource ds, SisprojPropiedades props) {
        JdbcTemplate jt = new JdbcTemplate(ds);
        jt.setQueryTimeout(props.getSissol().getTiempoConsultaSegundos());
        jt.setFetchSize(200);
        return new NamedParameterJdbcTemplate(jt);
    }

    /** Desarrollo: crea y llena la copia de las vistas de sissol en H2 al arrancar. */
    @Bean
    public DataSourceInitializer sissolDemoInicializador(@Qualifier("sissol") DataSource ds, SisprojPropiedades props) {
        DataSourceInitializer ini = new DataSourceInitializer();
        ini.setDataSource(ds);
        ini.setEnabled(props.getSissol().isDemo());
        ResourceDatabasePopulator p = new ResourceDatabasePopulator(
                new ClassPathResource("sissol-demo/esquema.sql"), new ClassPathResource("sissol-demo/datos.sql"));
        p.setSqlScriptEncoding("UTF-8");
        ini.setDatabasePopulator(p);
        return ini;
    }
}
