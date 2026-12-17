package ec.com.eeasa.sisproj.catalogo.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.Entity;
import javax.persistence.Id;
import javax.persistence.Table;
import java.time.LocalDate;

/** Feriados nacionales y locales: el cómputo de plazos en días hábiles los excluye. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_FERIADO")
public class Feriado {

    @Id
    private LocalDate fecha;

    private String nombre;
}
