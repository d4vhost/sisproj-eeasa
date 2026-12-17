package ec.com.eeasa.sisproj.catalogo.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.util.ArrayList;
import java.util.List;

/** Lista desplegable configurable (unidades judiciales, fiscalías, tipos de documento…). SISTEMA = la usa el propio SISPROJ. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_LISTA")
public class Lista {

    @Id
    private String id;

    private String nombre;

    private String grupo;

    private String uso;

    private String campo;

    private String palabras;

    /** Nombre del dato que acompaña a cada opción (p. ej. «Correo electrónico»); nulo si la lista no guarda un dato extra. */
    @Column(name = "ETIQUETA_EXTRA")
    private String etiquetaExtra;

    @Convert(converter = SiNoConvertidor.class)
    @Column(name = "PERMITE_OTRO")
    private Boolean permiteOtro = true;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean sistema = false;

    private Integer orden = 0;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "LISTA_ID", nullable = false)
    @OrderBy("orden")
    private List<ListaItem> items = new ArrayList<>();
}
