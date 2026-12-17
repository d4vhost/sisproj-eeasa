package ec.com.eeasa.sisproj.catalogo.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;

/** Categoría final de la clasificación («1.1.1. Demandas por despido intempestivo»). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_CATEGORIA")
public class Categoria {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "SUBPROCESO_ID", nullable = false)
    private Subproceso subproceso;

    private Integer orden;

    private String nombre;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean activo = true;
}
