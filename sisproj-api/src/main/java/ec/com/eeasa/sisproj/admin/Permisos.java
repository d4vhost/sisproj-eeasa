package ec.com.eeasa.sisproj.admin;

import lombok.AllArgsConstructor;
import lombok.Data;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Permisos de la matriz «Roles y permisos» (los del prototipo). «Acceso a módulos» se arma con los procesos jurídicos del catálogo
 * (mod.ADM, mod.JUR…). El rol Administrador tiene todos, siempre.
 */
public final class Permisos {

    private Permisos() {
    }

    @Data
    @AllArgsConstructor
    public static class Permiso {
        private String k;
        private String l;
    }

    @Data
    @AllArgsConstructor
    public static class Grupo {
        private String grupo;
        private List<Permiso> items;
    }

    private static Permiso p(String k, String l) {
        return new Permiso(k, l);
    }

    /** Los grupos fijos (sin «Acceso a módulos», que depende del catálogo). */
    public static final List<Grupo> FIJOS = Arrays.asList(
            new Grupo("Expedientes", Arrays.asList(p("exp.ver", "Consultar expedientes"), p("exp.crear", "Crear expedientes"),
                    p("exp.edit", "Editar expedientes asignados"), p("exp.editAll", "Editar cualquier expediente"), p("exp.arch", "Archivar y reabrir"))),
            new Grupo("Trámites sissol", Arrays.asList(p("sis.ver", "Consultar la bandeja sissol"), p("sis.vinc", "Vincular trámites a expedientes"),
                    p("sis.nosg", "Descartar trámites que no requieren seguimiento"))),
            new Grupo("Documentos", Arrays.asList(p("doc.ver", "Ver documentos"), p("doc.reg", "Registrar documentos"), p("doc.desc", "Descargar documentos"))),
            new Grupo("Actuaciones y plazos", Arrays.asList(p("act.reg", "Registrar actuaciones"), p("pla.prog", "Programar plazos y audiencias"),
                    p("pla.cum", "Registrar cumplimiento"))),
            new Grupo("Reportes", Arrays.asList(p("rep.ver", "Ver reportes"), p("rep.exp", "Exportar reportes"))),
            new Grupo("Administración", Arrays.asList(p("adm.usr", "Gestionar usuarios"), p("adm.rol", "Gestionar roles y permisos"),
                    p("adm.frm", "Configurar formularios"), p("adm.cat", "Gestionar categorías y módulos"), p("adm.alr", "Configurar alertas"),
                    p("adm.aud", "Consultar auditoría"))));

    /** Todas las claves válidas, con los módulos dados («ADM», «JUR»…). */
    public static List<String> claves(List<String> procesos) {
        List<String> l = new ArrayList<>();
        procesos.forEach(x -> l.add("mod." + x));
        FIJOS.forEach(g -> g.getItems().forEach(x -> l.add(x.getK())));
        return l;
    }
}
