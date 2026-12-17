package ec.com.eeasa.sisproj.usuarios.modelo;

import ec.com.eeasa.sisproj.comun.jpa.SiNoConvertidor;
import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;

/** Cuenta del SISPROJ. El usuario de ingreso es el de la SISSOL en minúsculas (mmorales, parcos…). */
@Getter
@Setter
@Entity
@Table(name = "SPJ_USUARIO")
public class Usuario {

    public static final String ROL_ADMIN = "ADMINISTRADOR";
    public static final String ROL_JURIDICO = "JURIDICO";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "USUARIO", nullable = false, length = 40)
    private String usuario;

    @Column(name = "NOMBRE", nullable = false)
    private String nombre;

    private String titulo;

    @Column(name = "NOMBRE_CORTO")
    private String nombreCorto;

    private String cargo;

    @Column(name = "ROL", nullable = false)
    private String rol;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean coordinador = false;

    private String correo;

    @Column(name = "CORREO_PERSONAL")
    private String correoPersonal;

    /** Usuario de sissol (ETPA_USUARIO): filtra la Bandeja sissol y reconoce sus tareas. */
    @Column(name = "USUARIO_SISSOL")
    private String usuarioSissol;

    private String color;

    @Convert(converter = SiNoConvertidor.class)
    private Boolean activo = true;

    @Column(name = "CLAVE_HASH")
    private String claveHash;

    @Column(name = "INTENTOS_FALLIDOS")
    private Integer intentosFallidos = 0;

    @Column(name = "BLOQUEADO_HASTA")
    private LocalDateTime bloqueadoHasta;

    @Column(name = "ULTIMO_INGRESO")
    private LocalDateTime ultimoIngreso;

    @Column(name = "FECHA_CREACION", insertable = false, updatable = false)
    private LocalDateTime fechaCreacion;

    /** Contraseña temporal (cuenta nueva o restablecida): debe cambiarla al ingresar. */
    @Convert(converter = SiNoConvertidor.class)
    @Column(name = "CAMBIAR_CLAVE")
    private Boolean cambiarClave = false;

    /** Módulos (procesos jurídicos) a los que accede. */
    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "SPJ_USUARIO_PROCESO", joinColumns = @JoinColumn(name = "USUARIO_ID"))
    @Column(name = "PROCESO_ID")
    private Set<String> procesos = new LinkedHashSet<>();

    public boolean esAdministrador() {
        return ROL_ADMIN.equals(rol);
    }

    /** Nombre corto para tablas y avisos («Ab. M. Morales»); si no tiene, el nombre completo. */
    public String getCorto() {
        return nombreCorto != null && !nombreCorto.isEmpty() ? nombreCorto : nombre;
    }
}
