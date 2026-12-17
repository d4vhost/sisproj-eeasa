package ec.com.eeasa.sisproj.catalogo.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.util.ArrayList;
import java.util.List;

/** Subproceso («1.1. Conflictos por terminación laboral»). SEGUIMIENTO_TIPO: etiqueta del seguimiento (p. ej. «Etapa procesal»). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_SUBPROCESO")
public class Subproceso {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "GRUPO_ID", nullable = false)
    private Grupo grupo;

    private String codigo;

    private String nombre;

    private Integer orden;

    @Column(name = "SEGUIMIENTO_TIPO")
    private String seguimientoTipo;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean activo = true;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "SUBPROCESO_ID", nullable = false)
    @OrderBy("orden")
    private List<SubprocesoSeguimiento> seguimientos = new ArrayList<>();

    @OneToMany(mappedBy = "subproceso", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orden")
    private List<Categoria> categorias = new ArrayList<>();
}
