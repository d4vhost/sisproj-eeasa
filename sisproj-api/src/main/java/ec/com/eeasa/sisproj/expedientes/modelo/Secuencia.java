package ec.com.eeasa.sisproj.expedientes.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.io.Serializable;

/** Último número usado por prefijo y año (AM-2026-0044 → PREFIJO AM, ANIO 2026, ULTIMO 44). Se bloquea al tomar un número. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_SECUENCIA")
@IdClass(Secuencia.Clave.class)
public class Secuencia {

    @Id
    private String prefijo;

    @Id
    private Integer anio;

    private Integer ultimo = 0;

    @Getter
    @Setter
    public static class Clave implements Serializable {
        private String prefijo;
        private Integer anio;

        public Clave() { }

        public Clave(String prefijo, Integer anio) {
            this.prefijo = prefijo;
            this.anio = anio;
        }

        @Override
        public boolean equals(Object o) {
            if (!(o instanceof Clave)) {
                return false;
            }
            Clave c = (Clave) o;
            return prefijo.equals(c.prefijo) && anio.equals(c.anio);
        }

        @Override
        public int hashCode() {
            return prefijo.hashCode() * 31 + anio;
        }
    }
}
