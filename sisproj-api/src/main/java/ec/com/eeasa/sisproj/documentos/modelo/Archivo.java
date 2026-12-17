package ec.com.eeasa.sisproj.documentos.modelo;

import lombok.Getter;
import lombok.Setter;

import javax.persistence.*;
import java.time.LocalDateTime;

/** Archivo guardado en la base propia (BLOB). El contenido se carga solo al descargarlo. */
@Getter
@Setter
@Entity
@Table(name = "SPJ_ARCHIVO")
public class Archivo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String nombre;

    @Column(name = "TIPO_MIME")
    private String tipoMime;

    private Long bytes;

    private String sha256;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    private byte[] contenido;

    @Column(name = "SUBIDO_POR")
    private String subidoPor;

    private LocalDateTime fecha;
}
