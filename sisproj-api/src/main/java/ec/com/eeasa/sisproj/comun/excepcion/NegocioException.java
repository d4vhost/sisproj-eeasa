package ec.com.eeasa.sisproj.comun.excepcion;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * Error esperado del negocio, con un mensaje corto para la abogada (se muestra tal cual en el aviso de la interfaz).
 * Use los métodos de fábrica: {@link #noEncontrado}, {@link #invalido}, {@link #conflicto}, {@link #prohibido}.
 */
@Getter
public class NegocioException extends RuntimeException {

    private final HttpStatus estado;

    public NegocioException(HttpStatus estado, String mensaje) {
        super(mensaje);
        this.estado = estado;
    }

    public static NegocioException noEncontrado(String mensaje) {
        return new NegocioException(HttpStatus.NOT_FOUND, mensaje);
    }

    public static NegocioException invalido(String mensaje) {
        return new NegocioException(HttpStatus.BAD_REQUEST, mensaje);
    }

    public static NegocioException conflicto(String mensaje) {
        return new NegocioException(HttpStatus.CONFLICT, mensaje);
    }

    public static NegocioException prohibido(String mensaje) {
        return new NegocioException(HttpStatus.FORBIDDEN, mensaje);
    }
}
