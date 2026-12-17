package ec.com.eeasa.sisproj.catalogo.servicio;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.Data;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Todo lo que la interfaz necesita para clasificar y mostrar expedientes; se carga una vez al ingresar. */
@Data
public class CatalogoDto {

    private List<ProcesoDto> procesos = new ArrayList<>();
    private List<ListaDto> listas = new ArrayList<>();
    private List<FormularioDto> formularios = new ArrayList<>();
    private List<UsuarioCortoDto> usuarios = new ArrayList<>();
    private List<CargoDto> cargos = new ArrayList<>();
    private List<FeriadoDto> feriados = new ArrayList<>();
    private Map<String, String> parametros = new LinkedHashMap<>();

    @Data
    public static class ProcesoDto {
        private String id;
        private String numero;
        private String nombre;
        private String sigla;
        private String icono;
        private String color;
        private String descripcion;
        private boolean activo;
        private Long responsableId;
        private List<String> etapas = new ArrayList<>();
        private List<GrupoDto> grupos = new ArrayList<>();
    }

    @Data
    public static class GrupoDto {
        private Long id;
        private String codigo;
        private String nombre;
        private boolean activo;
        private List<SubprocesoDto> subprocesos = new ArrayList<>();
    }

    @Data
    public static class SubprocesoDto {
        private Long id;
        private String codigo;
        private String nombre;
        private String seguimientoTipo;
        private boolean activo;
        private List<String> seguimientos = new ArrayList<>();
        private List<CategoriaDto> categorias = new ArrayList<>();
    }

    @Data
    public static class CategoriaDto {
        private Long id;
        private String nombre;
        private boolean activo;
    }

    @Data
    public static class ListaDto {
        private String id;
        private String nombre;
        private String grupo;
        private String uso;
        private String campo;
        private String palabras;
        private String etiquetaExtra;
        private boolean permiteOtro;
        private boolean sistema;
        private List<ItemDto> items = new ArrayList<>();
    }

    @Data
    public static class ItemDto {
        private Long id;
        private String valor;
        private String extra;
        private boolean activo;
    }

    @Data
    public static class FormularioDto {
        private Long id;
        private String procesoId;
        private Long grupoId;
        private String nombre;
        private int version;
        private String estado;
        private JsonNode definicion;
    }

    @Data
    public static class UsuarioCortoDto {
        private Long id;
        private String usuario;
        private String nombre;
        private String titulo;
        private String nombreCorto;
        private String cargo;
        private String color;
        private String rol;
        private boolean coordinador;
        private boolean activo;
    }

    @Data
    public static class CargoDto {
        private Long id;
        private int orden;
        private String cargo;
        private Long usuarioId;
    }

    @Data
    public static class FeriadoDto {
        private LocalDate fecha;
        private String nombre;
    }
}
