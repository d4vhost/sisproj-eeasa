package ec.com.eeasa.sisproj.sissol.repositorio;

import ec.com.eeasa.sisproj.config.SisprojPropiedades;
import ec.com.eeasa.sisproj.sissol.modelo.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Consultas de SOLO LECTURA a las vistas VW_JUR_* de sissol. Solo SELECT con parámetros con nombre (nada de concatenar datos),
 * tiempo máximo por consulta y listas IN de hasta 1000 elementos (límite de Oracle).
 */
@Repository
public class SissolRepositorio {

    /** Máximo de trámites que se traen para una bandeja (los más recientes). */
    public static final int MAXIMO_BANDEJA = 5000;

    private final NamedParameterJdbcTemplate jdbc;
    private final String e;

    public SissolRepositorio(@Qualifier("sissol") NamedParameterJdbcTemplate jdbc, SisprojPropiedades props) {
        this.jdbc = jdbc;
        String esquema = props.getSissol().getEsquema();
        if (esquema == null || !esquema.matches("[A-Za-z0-9_]+")) {
            throw new IllegalStateException("sisproj.sissol.esquema inválido");
        }
        this.e = esquema + ".";
    }

    private static final String COL_TRAMITE = "t.EMTR_ID, t.EMTR_ANIO, t.EMTR_NUMERO, t.NUMERO_TRAMITE, t.NUMERO_OFICIO, t.FECHA_INGRESO, t.ASUNTO, "
            + "t.OBSERVACION, t.TIPO_ENTRADA, t.TIPO_SOLICITANTE, t.NOMBRE_SOLICITANTE, t.APELLIDO_SOLICITANTE, t.PROCESO_SISSOL, t.ARCHIVADO_SISSOL, "
            + "t.ESTADO_CALCULADO, t.TAREAS_TOTAL, t.TAREAS_PENDIENTES, t.TIPO_DOCUMENTO, t.AGENCIA_NOMBRE";

    private static final RowMapper<TramiteSissol> TRAMITE = (rs, i) -> {
        TramiteSissol t = new TramiteSissol();
        t.setEmtrId(rs.getLong("EMTR_ID"));
        t.setAnio(rs.getInt("EMTR_ANIO"));
        t.setNumero(rs.getLong("EMTR_NUMERO"));
        t.setNumeroTramite(rs.getString("NUMERO_TRAMITE"));
        t.setNumeroOficio(rs.getString("NUMERO_OFICIO"));
        t.setFechaIngreso(fecha(rs, "FECHA_INGRESO"));
        t.setAsunto(rs.getString("ASUNTO"));
        t.setObservacion(rs.getString("OBSERVACION"));
        t.setTipoEntrada(rs.getString("TIPO_ENTRADA"));
        t.setTipoSolicitante(rs.getString("TIPO_SOLICITANTE"));
        t.setNombreSolicitante(rs.getString("NOMBRE_SOLICITANTE"));
        t.setApellidoSolicitante(rs.getString("APELLIDO_SOLICITANTE"));
        t.setProcesoSissol(rs.getString("PROCESO_SISSOL"));
        t.setArchivadoSissol(rs.getString("ARCHIVADO_SISSOL"));
        t.setEstadoCalculado(rs.getString("ESTADO_CALCULADO"));
        t.setTareasTotal(rs.getInt("TAREAS_TOTAL"));
        t.setTareasPendientes(rs.getInt("TAREAS_PENDIENTES"));
        t.setTipoDocumento(rs.getString("TIPO_DOCUMENTO"));
        t.setAgenciaNombre(rs.getString("AGENCIA_NOMBRE"));
        return t;
    };

    private static final RowMapper<TareaSissol> TAREA = (rs, i) -> {
        TareaSissol t = new TareaSissol();
        t.setEmtrId(rs.getLong("EMTR_ID"));
        t.setEtmtId(rs.getLong("ETMT_ID"));
        long ant = rs.getLong("ETMT_ID_ANTERIOR");
        t.setEtmtIdAnterior(rs.wasNull() ? null : ant);
        t.setNumero(rs.getInt("ETMT_NUMERO"));
        t.setTitulo(rs.getString("TITULO"));
        t.setEstadoTarea(rs.getString("ESTADO_TAREA"));
        t.setPendiente(rs.getString("PENDIENTE"));
        t.setRecibida(rs.getString("RECIBIDA"));
        t.setRemitenteUsuario(rs.getString("REMITENTE_USUARIO"));
        t.setRemitenteNombre(rs.getString("REMITENTE_NOMBRE"));
        t.setDestinatarioUsuario(rs.getString("DESTINATARIO_USUARIO"));
        t.setDestinatarioNombre(rs.getString("DESTINATARIO_NOMBRE"));
        t.setResponsableUsuario(rs.getString("RESPONSABLE_USUARIO"));
        t.setResponsableNombre(rs.getString("RESPONSABLE_NOMBRE"));
        t.setResponsableCargo(rs.getString("RESPONSABLE_CARGO"));
        t.setSeccionNombre(rs.getString("SECCION_NOMBRE"));
        t.setNumAdjuntos(rs.getInt("NUM_ADJUNTOS"));
        t.setNumSumillas(rs.getInt("NUM_SUMILLAS"));
        t.setFechaEnvio(fecha(rs, "FECHA_ENVIO"));
        t.setFechaRecepcion(fecha(rs, "FECHA_RECEPCION"));
        t.setFechaFinalizacion(fecha(rs, "FECHA_FINALIZACION"));
        t.setFechaVencimiento(fecha(rs, "FECHA_VENCIMIENTO"));
        t.setTiempoAtencion(rs.getString("TIEMPO_ATENCION"));
        return t;
    };

    private static final RowMapper<AsignacionSissol> ASIGNACION = (rs, i) -> {
        AsignacionSissol a = new AsignacionSissol();
        a.setEmtrId(rs.getLong("EMTR_ID"));
        a.setEtmtId(rs.getLong("ETMT_ID"));
        a.setSecuencia(rs.getInt("ETAS_SECUENCIA"));
        a.setAsignadoUsuario(rs.getString("ASIGNADO_USUARIO"));
        a.setAsignadoNombre(rs.getString("ASIGNADO_NOMBRE"));
        a.setSubEstadoTexto(rs.getString("SUB_ESTADO_TEXTO"));
        a.setFechaRegistro(fecha(rs, "FECHA_REGISTRO"));
        return a;
    };

    private static final RowMapper<DocumentoSissol> DOCUMENTO = (rs, i) -> {
        DocumentoSissol d = new DocumentoSissol();
        d.setEmtrId(rs.getLong("EMTR_ID"));
        d.setEtmtId(rs.getLong("ETMT_ID"));
        d.setEtmtNumero(rs.getInt("ETMT_NUMERO"));
        d.setEtadId(rs.getLong("ETAD_ID"));
        d.setNombre(rs.getString("NOMBRE"));
        d.setCodificacion(rs.getString("CODIFICACION"));
        long b = rs.getLong("BYTES");
        d.setBytes(rs.wasNull() ? null : b);
        d.setSubidoPorUsuario(rs.getString("SUBIDO_POR_USUARIO"));
        d.setSubidoPorNombre(rs.getString("SUBIDO_POR_NOMBRE"));
        d.setFechaRegistro(fecha(rs, "FECHA_REGISTRO"));
        return d;
    };

    private static final RowMapper<SumillaSissol> SUMILLA = (rs, i) -> {
        SumillaSissol s = new SumillaSissol();
        s.setEmtrId(rs.getLong("EMTR_ID"));
        s.setEtmtId(rs.getLong("ETMT_ID"));
        s.setUsuario(rs.getString("USUARIO"));
        s.setUsuarioNombre(rs.getString("USUARIO_NOMBRE"));
        s.setSumilla(rs.getString("SUMILLA"));
        s.setTipoSumilla(rs.getString("TIPO_SUMILLA"));
        s.setFechaRegistro(fecha(rs, "FECHA_REGISTRO"));
        return s;
    };

    private static LocalDateTime fecha(ResultSet rs, String col) throws SQLException {
        Timestamp t = rs.getTimestamp(col);
        return t == null ? null : t.toLocalDateTime();
    }

    // ------------------------------------------------------------------ trámites

    /** Trámites de la bandeja: en los que participa el usuario de sissol (o todos si usuario es null), los más recientes primero. */
    public List<TramiteSissol> tramitesDe(String usuarioSissol) {
        MapSqlParameterSource p = new MapSqlParameterSource("max", MAXIMO_BANDEJA);
        String filtro = "";
        if (usuarioSissol != null) {
            filtro = " WHERE EXISTS (SELECT 1 FROM " + e + "VW_JUR_TRAMITE_USUARIO u WHERE u.EMTR_ID = t.EMTR_ID AND u.USUARIO = :u)";
            p.addValue("u", usuarioSissol.toUpperCase(Locale.ROOT));
        }
        return jdbc.query("SELECT " + COL_TRAMITE + " FROM " + e + "VW_JUR_TRAMITE t" + filtro
                + " ORDER BY t.FECHA_INGRESO DESC FETCH FIRST :max ROWS ONLY", p, TRAMITE);
    }

    public Optional<TramiteSissol> tramite(long emtrId) {
        List<TramiteSissol> l = jdbc.query("SELECT " + COL_TRAMITE + " FROM " + e + "VW_JUR_TRAMITE t WHERE t.EMTR_ID = :id",
                new MapSqlParameterSource("id", emtrId), TRAMITE);
        return l.stream().findFirst();
    }

    public List<TramiteSissol> tramites(Collection<Long> emtrIds) {
        List<TramiteSissol> r = new ArrayList<>();
        for (List<Long> lote : lotes(emtrIds)) {
            r.addAll(jdbc.query("SELECT " + COL_TRAMITE + " FROM " + e + "VW_JUR_TRAMITE t WHERE t.EMTR_ID IN (:ids)",
                    new MapSqlParameterSource("ids", lote), TRAMITE));
        }
        return r;
    }

    /** Por número exacto: «2026-18447» o solo la secuencia «18447». */
    public List<TramiteSissol> porNumero(String numero) {
        String n = numero == null ? "" : numero.replaceAll("\\s+", "");
        MapSqlParameterSource p = new MapSqlParameterSource("n", n);
        String extra = "";
        if (n.matches("\\d{1,9}")) {
            extra = " OR t.EMTR_NUMERO = :sec";
            p.addValue("sec", Long.valueOf(n));
        }
        return jdbc.query("SELECT " + COL_TRAMITE + " FROM " + e + "VW_JUR_TRAMITE t WHERE t.NUMERO_TRAMITE = :n" + extra
                + " ORDER BY t.FECHA_INGRESO DESC", p, TRAMITE);
    }

    public boolean participa(String usuarioSissol, long emtrId) {
        if (usuarioSissol == null) {
            return false;
        }
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM " + e + "VW_JUR_TRAMITE_USUARIO u WHERE u.EMTR_ID = :id AND u.USUARIO = :u",
                new MapSqlParameterSource("id", emtrId).addValue("u", usuarioSissol.toUpperCase(Locale.ROOT)), Integer.class);
        return n != null && n > 0;
    }

    // ------------------------------------------------------------------ detalle

    public List<TareaSissol> tareas(Collection<Long> emtrIds) {
        List<TareaSissol> r = new ArrayList<>();
        for (List<Long> lote : lotes(emtrIds)) {
            r.addAll(jdbc.query("SELECT * FROM " + e + "VW_JUR_TRAMITE_TAREA WHERE EMTR_ID IN (:ids) ORDER BY EMTR_ID, ETMT_NUMERO, ETMT_ID",
                    new MapSqlParameterSource("ids", lote), TAREA));
        }
        return r;
    }

    public List<AsignacionSissol> asignaciones(Collection<Long> emtrIds) {
        List<AsignacionSissol> r = new ArrayList<>();
        for (List<Long> lote : lotes(emtrIds)) {
            r.addAll(jdbc.query("SELECT EMTR_ID, ETMT_ID, ETAS_SECUENCIA, ASIGNADO_USUARIO, ASIGNADO_NOMBRE, SUB_ESTADO_TEXTO, FECHA_REGISTRO FROM "
                    + e + "VW_JUR_TRAMITE_ASIGNACION WHERE EMTR_ID IN (:ids) ORDER BY EMTR_ID, ETMT_ID, ETAS_SECUENCIA",
                    new MapSqlParameterSource("ids", lote), ASIGNACION));
        }
        return r;
    }

    public List<DocumentoSissol> documentos(Collection<Long> emtrIds) {
        List<DocumentoSissol> r = new ArrayList<>();
        for (List<Long> lote : lotes(emtrIds)) {
            r.addAll(jdbc.query("SELECT EMTR_ID, ETMT_ID, ETMT_NUMERO, ETAD_ID, NOMBRE, CODIFICACION, BYTES, SUBIDO_POR_USUARIO, SUBIDO_POR_NOMBRE, FECHA_REGISTRO FROM "
                    + e + "VW_JUR_TRAMITE_DOCUMENTO WHERE EMTR_ID IN (:ids) ORDER BY EMTR_ID, FECHA_REGISTRO, ETAD_ID",
                    new MapSqlParameterSource("ids", lote), DOCUMENTO));
        }
        return r;
    }

    public List<SumillaSissol> sumillas(long emtrId) {
        return jdbc.query("SELECT EMTR_ID, ETMT_ID, USUARIO, USUARIO_NOMBRE, SUMILLA, TIPO_SUMILLA, FECHA_REGISTRO FROM " + e
                + "VW_JUR_TRAMITE_SUMILLA WHERE EMTR_ID = :id ORDER BY FECHA_REGISTRO, ETCO_SECUENCIA", new MapSqlParameterSource("id", emtrId), SUMILLA);
    }

    /** Metadatos de un adjunto, comprobando que pertenece al trámite indicado. */
    public Optional<DocumentoSissol> documento(long emtrId, long etadId) {
        List<DocumentoSissol> l = jdbc.query("SELECT EMTR_ID, ETMT_ID, ETMT_NUMERO, ETAD_ID, NOMBRE, CODIFICACION, BYTES, SUBIDO_POR_USUARIO, SUBIDO_POR_NOMBRE, FECHA_REGISTRO FROM "
                + e + "VW_JUR_TRAMITE_DOCUMENTO WHERE EMTR_ID = :t AND ETAD_ID = :d", new MapSqlParameterSource("t", emtrId).addValue("d", etadId), DOCUMENTO);
        return l.stream().findFirst();
    }

    /** Copia el BLOB del adjunto al flujo de salida (sin cargarlo entero en memoria). @return false si no existe o está vacío. */
    public boolean copiarContenido(long emtrId, long etadId, OutputStream salida) {
        try {
            Boolean ok = jdbc.query("SELECT CONTENIDO FROM " + e + "VW_JUR_DOCUMENTO_CONTENIDO WHERE EMTR_ID = :t AND ETAD_ID = :d",
                    new MapSqlParameterSource("t", emtrId).addValue("d", etadId), rs -> {
                        if (!rs.next()) {
                            return false;
                        }
                        try (InputStream in = rs.getBinaryStream(1)) {
                            if (in == null) {
                                return false;
                            }
                            byte[] buf = new byte[16384];
                            int n;
                            while ((n = in.read(buf)) > 0) {
                                salida.write(buf, 0, n);
                            }
                            return true;
                        } catch (IOException ex) {
                            throw new IllegalStateException("No se pudo leer el documento de sissol", ex);
                        }
                    });
            return Boolean.TRUE.equals(ok);
        } catch (EmptyResultDataAccessException ex) {
            return false;
        }
    }

    /** Primeros bytes del adjunto, para reconocer el tipo real del archivo. */
    public byte[] cabecera(long emtrId, long etadId) {
        return jdbc.query("SELECT CONTENIDO FROM " + e + "VW_JUR_DOCUMENTO_CONTENIDO WHERE EMTR_ID = :t AND ETAD_ID = :d",
                new MapSqlParameterSource("t", emtrId).addValue("d", etadId), rs -> {
                    if (!rs.next()) {
                        return null;
                    }
                    try (InputStream in = rs.getBinaryStream(1)) {
                        if (in == null) {
                            return null;
                        }
                        byte[] b = new byte[16];
                        int n = in.read(b);
                        return n <= 0 ? null : Arrays.copyOf(b, n);
                    } catch (IOException ex) {
                        throw new IllegalStateException(ex);
                    }
                });
    }

    private static List<List<Long>> lotes(Collection<Long> ids) {
        List<Long> l = new ArrayList<>(new LinkedHashSet<>(ids));
        List<List<Long>> r = new ArrayList<>();
        for (int i = 0; i < l.size(); i += 1000) {
            r.add(l.subList(i, Math.min(i + 1000, l.size())));
        }
        return r;
    }
}
