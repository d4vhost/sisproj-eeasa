package ec.com.eeasa.sisproj.seguridad;

import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;

/** Lee «Authorization: Bearer …» y deja la sesión en el contexto de seguridad. */
@RequiredArgsConstructor
public class JwtFiltro extends OncePerRequestFilter {

    private final JwtServicio jwt;

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String h = req.getHeader("Authorization");
        if (h != null && h.startsWith("Bearer ")) {
            UsuarioSesion u = jwt.leer(h.substring(7));
            if (u != null) {
                UsernamePasswordAuthenticationToken a = new UsernamePasswordAuthenticationToken(u, null,
                        Collections.singletonList(new SimpleGrantedAuthority("ROLE_" + u.getRol())));
                SecurityContextHolder.getContext().setAuthentication(a);
            }
        }
        chain.doFilter(req, res);
    }
}
