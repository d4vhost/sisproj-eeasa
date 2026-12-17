package ec.com.eeasa.sisproj.catalogo.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.Entity;
import javax.persistence.Id;
import javax.persistence.Table;

/** Parámetros generales (alertas.*, correo.remitente…). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_PARAMETRO")
public class Parametro {

    @Id
    private String clave;

    private String valor;

    private String descripcion;
}
