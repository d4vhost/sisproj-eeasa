package ec.com.eeasa.sisproj.comun.jpa;

import javax.persistence.AttributeConverter;
import javax.persistence.Converter;

/** Lógicos guardados como 'S' / 'N' (CHAR(1)), como en las tablas de sissol. */
@Converter
public class SiNoConvertidor implements AttributeConverter<Boolean, String> {

    @Override
    public String convertToDatabaseColumn(Boolean valor) {
        return Boolean.TRUE.equals(valor) ? "S" : "N";
    }

    @Override
    public Boolean convertToEntityAttribute(String valor) {
        return "S".equalsIgnoreCase(valor);
    }
}
