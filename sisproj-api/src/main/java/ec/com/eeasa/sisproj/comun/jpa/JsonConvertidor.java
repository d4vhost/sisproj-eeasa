package ec.com.eeasa.sisproj.comun.jpa;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import javax.persistence.AttributeConverter;
import javax.persistence.Converter;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/** Datos dinámicos (campos de los formularios configurables) guardados como JSON en un CLOB. */
@Converter
public class JsonConvertidor implements AttributeConverter<Map<String, Object>, String> {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final TypeReference<LinkedHashMap<String, Object>> TIPO = new TypeReference<LinkedHashMap<String, Object>>() { };

    @Override
    public String convertToDatabaseColumn(Map<String, Object> valor) {
        try {
            return valor == null || valor.isEmpty() ? null : JSON.writeValueAsString(valor);
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo guardar los datos del formulario", e);
        }
    }

    @Override
    public Map<String, Object> convertToEntityAttribute(String texto) {
        try {
            return texto == null || texto.trim().isEmpty() ? new LinkedHashMap<String, Object>() : JSON.readValue(texto, TIPO);
        } catch (IOException e) {
            throw new IllegalStateException("Datos del formulario dañados", e);
        }
    }
}
