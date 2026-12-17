package ec.com.eeasa.sisproj.seguridad;

import ec.com.eeasa.sisproj.config.SisprojPropiedades;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

/** Emite y valida el token de la sesión (HS256). El token viaja en la cabecera Authorization, nunca en la URL. */
@Service
public class JwtServicio {

    private final SecretKey clave;
    private final long duracionMs;

    public JwtServicio(SisprojPropiedades props) {
        String secreto = props.getJwt().getSecreto();
        if (secreto == null || secreto.contains("${")) {
            // producción no trae valor por omisión: sin la variable, el despliegue no arranca
            throw new IllegalStateException("Defina la variable SISPROJ_JWT_SECRETO (mínimo 32 caracteres aleatorios)");
        }
        if (secreto.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("sisproj.jwt.secreto (SISPROJ_JWT_SECRETO) debe tener al menos 32 caracteres");
        }
        this.clave = Keys.hmacShaKeyFor(secreto.getBytes(StandardCharsets.UTF_8));
        this.duracionMs = props.getJwt().getHoras() * 3600_000L;
    }

    public String emitir(UsuarioSesion u) {
        Date ahora = new Date();
        return Jwts.builder()
                .setSubject(u.getUsuario())
                .claim("uid", u.getId())
                .claim("nom", u.getNombre())
                .claim("rol", u.getRol())
                .claim("sis", u.getUsuarioSissol())
                .setIssuer("sisproj")
                .setIssuedAt(ahora)
                .setExpiration(new Date(ahora.getTime() + duracionMs))
                .signWith(clave)
                .compact();
    }

    /** @return la sesión del token, o null si es inválido o venció. */
    public UsuarioSesion leer(String token) {
        try {
            Claims c = Jwts.parserBuilder().setSigningKey(clave).requireIssuer("sisproj").build().parseClaimsJws(token).getBody();
            Number uid = c.get("uid", Number.class);
            return new UsuarioSesion(uid.longValue(), c.getSubject(), c.get("nom", String.class), c.get("rol", String.class), c.get("sis", String.class));
        } catch (JwtException | IllegalArgumentException e) {
            return null;
        }
    }

    public long getDuracionMs() {
        return duracionMs;
    }
}
