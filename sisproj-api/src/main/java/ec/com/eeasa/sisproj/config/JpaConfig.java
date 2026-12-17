package ec.com.eeasa.sisproj.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Repositorios JPA de todos los módulos. {@code considerNestedRepositories}: los módulos pequeños declaran su repositorio
 * como interfaz anidada dentro de su servicio (p. ej. {@code AuditoriaServicio.Repositorio}).
 */
@Configuration
@EnableTransactionManagement
@EnableJpaRepositories(basePackages = "ec.com.eeasa.sisproj", considerNestedRepositories = true)
public class JpaConfig {
}
