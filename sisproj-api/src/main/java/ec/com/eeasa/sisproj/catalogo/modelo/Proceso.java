package ec.com.eeasa.sisproj.catalogo.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.util.ArrayList;
import java.util.List;

/** Proceso jurídico (módulo): 01 Administrativo (AM) · 02 Jurisdiccional (JUR) · 03 Fiscalía (FS) · 04 Gestión institucional (GI). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_PROCESO")
public class Proceso {

    @Id
    private String id;

    private String numero;

    private String nombre;

    /** Prefijo del código del expediente (AM, JUR, FS, GI). */
    private String sigla;

    private String icono;

    private String color;

    private String descripcion;

    private Integer orden;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean activo = true;

    /** Responsable del módulo (Administración › Configuración de módulos). */
    @Column(name = "RESPONSABLE_ID")
    private Long responsableId;

    @OneToMany(mappedBy = "proceso", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orden")
    private List<Grupo> grupos = new ArrayList<>();

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "PROCESO_ID", nullable = false)
    @OrderBy("orden")
    private List<ProcesoEtapa> etapas = new ArrayList<>();
}
