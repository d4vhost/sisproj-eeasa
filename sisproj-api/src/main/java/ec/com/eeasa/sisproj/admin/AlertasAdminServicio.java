package ec.com.eeasa.sisproj.admin;

import ec.com.eeasa.sisproj.auditoria.AuditoriaServicio;
import ec.com.eeasa.sisproj.catalogo.modelo.Parametro;
import ec.com.eeasa.sisproj.catalogo.repositorio.ParametroRepositorio;
import ec.com.eeasa.sisproj.comun.excepcion.NegocioException;
import ec.com.eeasa.sisproj.comun.util.Textos;
import ec.com.eeasa.sisproj.notificaciones.modelo.ReglaAlerta;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Administración › Configuración de alertas: reglas de recordatorio por correo y preferencias de envío (hora, fines de semana y
 * feriados, resumen diario). El envío automático usa estas reglas; los recordatorios previos de cada actividad los elige quien la
 * programa (1, 3, 5, 10 o 15 días antes).
 */
@Service
@RequiredArgsConstructor
public class AlertasAdminServicio {

    public static final List<String> APLICA = Arrays.asList("Todas las actividades", "Audiencias y diligencias", "Entrega de escritos", "Vencimientos administrativos");
    public static final List<String> MOMENTOS = Arrays.asList("antes", "el mismo día", "después");
    public static final List<String> DESTINOS = Arrays.asList("Responsable", "Responsable y Asesor Jurídico");
    private static final Pattern HORA = Pattern.compile("([01]\\d|2[0-3]):[0-5]\\d");

    private final ReglaAlerta.Repositorio reglas;
    private final ParametroRepositorio parametros;
    private final AuditoriaServicio auditoria;

    @Data
    public static class Regla {
        private Long id;
        private String nombre;
        private String aplicaA;
        private int dias;
        private String momento;
        private String destinatarios;
        private String hora;
        private boolean activa;
        private boolean sistema;
    }

    @Data
    public static class Config {
        private List<Regla> reglas = new ArrayList<>();
        private String hora;
        private String zona;
        private boolean finesSemana;
        private boolean resumenDiario;
    }

    @Transactional(readOnly = true)
    public Config config() {
        Config c = new Config();
        c.setReglas(reglas.findAllByOrderByOrdenAscIdAsc().stream().map(AlertasAdminServicio::dto).collect(Collectors.toList()));
        c.setHora(valor("alertas.hora_envio", "07:30"));
        c.setZona(valor("alertas.zona_horaria", "America/Guayaquil"));
        c.setFinesSemana(!"N".equals(valor("alertas.fines_semana", "S")));
        c.setResumenDiario("S".equals(valor("alertas.resumen_diario", "N")));
        return c;
    }

    @Transactional
    public Long crear(Regla r) {
        String n = r.getNombre() == null ? "" : r.getNombre().trim().replaceAll("\\s+", " ");
        if (n.isEmpty() || n.length() > 120) {
            throw NegocioException.invalido(n.isEmpty() ? "Indique un nombre." : "El nombre admite hasta 120 caracteres.");
        }
        if (!APLICA.contains(r.getAplicaA()) || !MOMENTOS.contains(r.getMomento()) || !DESTINOS.contains(r.getDestinatarios())) {
            throw NegocioException.invalido("Los datos de la regla no son válidos.");
        }
        if (reglas.findAll().stream().anyMatch(y -> Textos.normalizar(y.getNombre()).equals(Textos.normalizar(n)))) {
            throw NegocioException.conflicto("Ya existe una regla con ese nombre.");
        }
        int dias = "el mismo día".equals(r.getMomento()) ? 0 : Math.max(1, Math.min(365, r.getDias()));
        ReglaAlerta x = new ReglaAlerta();
        x.setNombre(n);
        x.setAplicaA(r.getAplicaA());
        x.setDias(dias);
        x.setMomento(r.getMomento());
        x.setDestinatarios(r.getDestinatarios());
        x.setHora(valor("alertas.hora_envio", "07:30"));
        x.setActiva(true);
        x.setSistema(false);
        x.setOrden(reglas.findAll().stream().mapToInt(y -> y.getOrden() == null ? 0 : y.getOrden()).max().orElse(0) + 1);
        reglas.save(x);
        auditoria.registrar("Configuración", "Alertas", "Regla creada: " + n + " (" + cuando(x) + ", " + x.getAplicaA().toLowerCase() + ")", "Exitoso");
        return x.getId();
    }

    @Transactional
    public void activa(Long id, boolean on) {
        ReglaAlerta x = reglas.findById(id).orElseThrow(() -> NegocioException.noEncontrado("La regla no existe"));
        x.setActiva(on);
        if (x.getClave() != null) {
            guardar(x.getClave(), on ? "S" : "N");
        }
        auditoria.registrar("Configuración", "Alertas", (on ? "Regla activada: " : "Regla desactivada: ") + x.getNombre(), "Exitoso");
    }

    /** Preferencias de envío: hora del envío diario, fines de semana y feriados, resumen diario. Lo que llegue nulo no cambia. */
    @Transactional
    public void preferencias(String hora, Boolean finesSemana, Boolean resumenDiario) {
        List<String> l = new ArrayList<>();
        if (hora != null) {
            if (!HORA.matcher(hora).matches()) {
                throw NegocioException.invalido("Indique una hora válida (hh:mm).");
            }
            String antes = valor("alertas.hora_envio", "07:30");
            if (!hora.equals(antes)) {
                guardar("alertas.hora_envio", hora);
                // las reglas que salían a la hora general la siguen («Vence hoy» y las nuevas); «Vencida» conserva su hora propia
                reglas.findAll().stream().filter(x -> antes.equals(x.getHora())).forEach(x -> x.setHora(hora));
                l.add("hora de envío " + hora);
            }
        }
        if (finesSemana != null) {
            guardar("alertas.fines_semana", finesSemana ? "S" : "N");
            l.add(finesSemana ? "incluye fines de semana y feriados" : "sin fines de semana ni feriados");
        }
        if (resumenDiario != null) {
            guardar("alertas.resumen_diario", resumenDiario ? "S" : "N");
            l.add(resumenDiario ? "resumen diario" : "sin resumen diario");
        }
        if (!l.isEmpty()) {
            auditoria.registrar("Configuración", "Alertas", "Preferencias de envío: " + String.join(", ", l), "Exitoso");
        }
    }

    private static Regla dto(ReglaAlerta x) {
        Regla r = new Regla();
        r.setId(x.getId());
        r.setNombre(x.getNombre());
        r.setAplicaA(x.getAplicaA());
        r.setDias(x.getDias() == null ? 0 : x.getDias());
        r.setMomento(x.getMomento());
        r.setDestinatarios(x.getDestinatarios());
        r.setHora(x.getHora());
        r.setActiva(Boolean.TRUE.equals(x.getActiva()));
        r.setSistema(Boolean.TRUE.equals(x.getSistema()));
        return r;
    }

    private static String cuando(ReglaAlerta x) {
        return x.getDias() != null && x.getDias() > 0 ? x.getDias() + (x.getDias() == 1 ? " día " : " días ") + x.getMomento() : x.getMomento();
    }

    private String valor(String clave, String defecto) {
        return parametros.findById(clave).map(Parametro::getValor).filter(v -> !v.trim().isEmpty()).orElse(defecto);
    }

    private void guardar(String clave, String valor) {
        Parametro p = parametros.findById(clave).orElseGet(() -> {
            Parametro n = new Parametro();
            n.setClave(clave);
            return n;
        });
        p.setValor(valor);
        parametros.save(p);
    }
}
