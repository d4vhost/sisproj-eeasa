package ec.com.eeasa.sisproj.catalogo.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;

@Getter
@Setter
@Entity
@Table(name = "SPJ_LISTA_ITEM")
public class ListaItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer orden;

    private String valor;

    private String extra;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean activo = true;
}
