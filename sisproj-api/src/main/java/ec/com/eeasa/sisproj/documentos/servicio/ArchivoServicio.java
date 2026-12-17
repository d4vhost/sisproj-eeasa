package ec.com.eeasa.sisproj.documentos.servicio;

import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.comun.web.Descargas;
import ec.com.eeasa.sisproj.documentos.modelo.Archivo;
import ec.com.eeasa.sisproj.documentos.repositorio.ArchivoRepositorio;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Archivos guardados en la base propia (SPJ_ARCHIVO). Solo se aceptan PDF, Word, Excel, imágenes y correos (.eml/.msg);
 * el tipo se decide por el contenido real del archivo, no por su nombre.
 */
@Service
@RequiredArgsConstructor
public class ArchivoServicio {

    private static final Set<String> EXTENSIONES = new HashSet<>(Arrays.asList("pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png", "eml", "msg", "txt"));

    private final ArchivoRepositorio archivos;

    @Transactional
    public Archivo guardar(MultipartFile f, String usuario) {
        if (f == null || f.isEmpty()) {
            throw NegocioException.invalido("El archivo está vacío");
        }
        String nombre = Textos.nombreArchivo(f.getOriginalFilename());
        String ext = nombre.contains(".") ? nombre.substring(nombre.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        if (!EXTENSIONES.contains(ext)) {
            throw NegocioException.invalido("Tipo de archivo no permitido: " + nombre);
        }
        try {
            byte[] datos = f.getBytes();
            String tipo = Descargas.tipoPorContenido(Arrays.copyOf(datos, Math.min(16, datos.length)), nombre);
            if ("pdf".equals(ext) && !"application/pdf".equals(tipo)) {
                throw NegocioException.invalido("«" + nombre + "» no es un PDF válido");
            }
            if ("application/octet-stream".equals(tipo)) {
                tipo = "eml".equals(ext) ? "message/rfc822" : "txt".equals(ext) ? "text/plain" : tipo;
            }
            return guardar(nombre, tipo, datos, usuario);
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo leer el archivo", e);
        }
    }

    @Transactional
    public Archivo guardar(String nombre, String tipo, byte[] datos, String usuario) {
        Archivo a = new Archivo();
        a.setNombre(nombre);
        a.setTipoMime(tipo);
        a.setBytes((long) datos.length);
        a.setSha256(sha256(datos));
        a.setContenido(datos);
        a.setSubidoPor(usuario);
        a.setFecha(LocalDateTime.now());
        return archivos.save(a);
    }

    @Transactional(readOnly = true)
    public void enviar(Long id, HttpServletResponse res) throws IOException {
        Archivo a = archivos.findById(id).orElseThrow(() -> NegocioException.noEncontrado("El archivo no existe"));
        byte[] c = a.getContenido();
        if (c == null || c.length == 0) {
            throw NegocioException.noEncontrado("El archivo no tiene contenido");
        }
        Descargas.cabeceras(res, Descargas.tipoPorContenido(Arrays.copyOf(c, Math.min(16, c.length)), a.getNombre()), a.getNombre(), (long) c.length);
        res.getOutputStream().write(c);
    }

    @Transactional(readOnly = true)
    public Map<Long, DocumentoDto.ArchivoDto> metadatos(Collection<Long> ids) {
        Map<Long, DocumentoDto.ArchivoDto> m = new LinkedHashMap<>();
        if (ids.isEmpty()) {
            return m;
        }
        for (Object[] r : archivos.metadatos(ids)) {
            DocumentoDto.ArchivoDto d = new DocumentoDto.ArchivoDto();
            d.setId((Long) r[0]);
            d.setNombre((String) r[1]);
            d.setTipoMime((String) r[2]);
            d.setBytes((Long) r[3]);
            d.setFecha((LocalDateTime) r[4]);
            d.setSubidoPor((String) r[5]);
            m.put(d.getId(), d);
        }
        return m;
    }

    private static String sha256(byte[] b) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(b);
            StringBuilder s = new StringBuilder();
            for (byte x : h) {
                s.append(String.format("%02x", x));
            }
            return s.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
