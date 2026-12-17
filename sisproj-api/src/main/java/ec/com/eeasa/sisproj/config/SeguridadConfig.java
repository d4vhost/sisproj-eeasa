package ec.com.eeasa.sisproj.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import ec.com.eeasa.sisproj.seguridad.JwtFiltro;
import ec.com.eeasa.sisproj.seguridad.JwtServicio;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableGlobalMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.Collections;

/**
 * Seguridad sin estado: cada petición a /api/** lleva el token JWT. La interfaz Angular (archivos estáticos) es pública.
 * /api/admin/** solo para el rol ADMINISTRADOR.
 */
@Configuration
@EnableGlobalMethodSecurity(prePostEnabled = true)
public class SeguridadConfig {

    /** Direcciones rechazadas por el cortafuegos de Spring Security («//», «..», caracteres no permitidos): 400, no 500. */
    @Bean
    public org.springframework.security.web.firewall.RequestRejectedHandler solicitudRechazada() {
        return new org.springframework.security.web.firewall.HttpStatusRequestRejectedHandler();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(11);
    }

    @Bean
    public SecurityFilterChain cadena(HttpSecurity http, JwtServicio jwt, ObjectMapper json, SisprojPropiedades props) throws Exception {
        http.csrf().disable()
            .cors().and()
            .sessionManagement().sessionCreationPolicy(SessionCreationPolicy.STATELESS).and()
            .headers().frameOptions().sameOrigin().and()
            .authorizeHttpRequests(a -> a
                .antMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .antMatchers("/api/auth/ingresar", "/api/auth/recuperar", "/api/estado/health").permitAll()
                .antMatchers("/api/docs/**", "/h2/**").permitAll()
                .antMatchers("/api/admin/**").hasRole("ADMINISTRADOR")
                .antMatchers("/api/**").authenticated()
                .anyRequest().permitAll())
            .exceptionHandling()
                .authenticationEntryPoint((req, res, e) -> {
                    res.setStatus(HttpStatus.UNAUTHORIZED.value());
                    res.setContentType(MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8");
                    json.writeValue(res.getOutputStream(), Collections.singletonMap("mensaje", "La sesión terminó. Vuelva a ingresar."));
                })
                .accessDeniedHandler((req, res, e) -> {
                    res.setStatus(HttpStatus.FORBIDDEN.value());
                    res.setContentType(MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8");
                    json.writeValue(res.getOutputStream(), Collections.singletonMap("mensaje", "Esta sección es exclusiva del rol Administrador."));
                }).and()
            .addFilterBefore(new JwtFiltro(jwt), UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(SisprojPropiedades props) {
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        if (!props.getCors().getOrigenes().isEmpty()) {
            CorsConfiguration c = new CorsConfiguration();
            c.setAllowedOrigins(props.getCors().getOrigenes());
            c.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
            c.setAllowedHeaders(Arrays.asList("Authorization", "Content-Type"));
            c.setExposedHeaders(Arrays.asList("Content-Disposition"));
            c.setMaxAge(3600L);
            src.registerCorsConfiguration("/api/**", c);
        }
        return src;
    }
}
