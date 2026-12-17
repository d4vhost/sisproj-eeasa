package ec.com.eeasa.sisproj.catalogo.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.util.ArrayList;
import java.util.List;

/** Grupo dentro de un proceso («1. Procesos laborales, civiles y mercantiles»). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_GRUPO")
public class Grupo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "PROCESO_ID", nullable = false)
    private Proceso proceso;

    private String codigo;

    private String nombre;

    private Integer orden;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean activo = true;

    @OneToMany(mappedBy = "grupo", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orden")
    private List<Subproceso> subprocesos = new ArrayList<>();
}
