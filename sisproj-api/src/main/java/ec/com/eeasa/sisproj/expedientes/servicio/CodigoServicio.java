package ec.com.eeasa.sisproj.expedientes.servicio;

import ec.com.eeasa.sisproj.expedientes.modelo.Secuencia;
import ec.com.eeasa.sisproj.expedientes.repositorio.SecuenciaRepositorio;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/**
 * Códigos correlativos por prefijo y año: JUR-2026-0022, AM-2026-0045, COR-2026-0032…
 * La fila de SPJ_SECUENCIA se bloquea mientras se toma el número (dos personas nunca reciben el mismo).
 */
@Service
@RequiredArgsConstructor
public class CodigoServicio {

    private final SecuenciaRepositorio secuencias;

    @Transactional(propagation = Propagation.MANDATORY)
    public String siguiente(String prefijo) {
        int anio = LocalDate.now().getYear();
        Secuencia s = secuencias.bloquear(prefijo, anio).orElseGet(() -> {
            Secuencia n = new Secuencia();
            n.setPrefijo(prefijo);
            n.setAnio(anio);
            n.setUltimo(0);
            return secuencias.saveAndFlush(n);
        });
        s.setUltimo(s.getUltimo() + 1);
        return String.format("%s-%d-%04d", prefijo, anio, s.getUltimo());
    }

    /** El código que tendría el próximo expediente (no lo reserva: el definitivo se asigna al guardar). */
    @Transactional(readOnly = true)
    public String provisional(String prefijo) {
        int anio = LocalDate.now().getYear();
        int n = secuencias.findByPrefijoAndAnio(prefijo, anio).map(Secuencia::getUltimo).orElse(0) + 1;
        return String.format("%s-%d-%04d", prefijo, anio, n);
    }
}
