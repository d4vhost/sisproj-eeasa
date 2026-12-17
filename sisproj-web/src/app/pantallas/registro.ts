import { DefVentana, Ruta } from '../nucleo/ventanas/modelo';

/**
 * Pantallas del SISPROJ: cada una se abre como ventana (carga diferida: el código de cada pantalla se descarga al abrirla).
 * La clave de la ventana es nombre/args (#/expediente/JUR-2026-0017 y #/expediente/GI-2026-0053 son dos ventanas).
 */
export const PANTALLAS: Record<string, DefVentana> = {
  dashboard: {
    cargar: () => import('./pendientes/pendientes').then(m => m.Pendientes),
    titulo: 'Pendientes',
    icono: 'clock',
    ancho: 1320,
  },
  nuevo: {
    cargar: () => import('./nuevo/asistente').then(m => m.Asistente),
    titulo: 'Crear o vincular expediente',
    icono: 'folderlink',
    ancho: 1260,
    alto: 600,
  },
  sissol: {
    cargar: () => import('./sissol/bandeja-sissol').then(m => m.BandejaSissolPantalla),
    titulo: 'Bandeja sissol',
    icono: 'inbox',
    ancho: 1400,
  },
  correos: {
    cargar: () => import('./externos/bandeja-externa').then(m => m.BandejaExternaPantalla),
    titulo: 'Bandeja externa',
    icono: 'inbox',
    ancho: 1400,
  },
  descartados: {
    cargar: () => import('./sissol/descartados').then(m => m.Descartados),
    titulo: 'Trámites sissol descartados',
    icono: 'ban',
  },
  expedientes: {
    cargar: () => import('./expedientes/listado').then(m => m.ListadoPantalla),
    titulo: 'Expedientes jurídicos',
    icono: 'folder',
    // cada proceso y cada grupo es su propia ventana
    clave: r => 'expedientes?' + (r.q['mod'] ?? '') + (r.q['mod'] && r.q['grupo'] ? '/' + r.q['grupo'] : ''),
  },
  archivados: {
    cargar: () => import('./expedientes/listado').then(m => m.ListadoPantalla),
    titulo: 'Expedientes archivados',
    icono: 'archive',
  },
  expediente: {
    cargar: () => import('./expediente/expediente').then(m => m.ExpedientePantalla),
    titulo: r => r.args[0] ?? 'Expediente',
    icono: 'folder',
    ancho: 1400,
    alto: 680,
    nav: 'expedientes',
  },
  agenda: {
    cargar: () => import('./agenda/agenda').then(m => m.AgendaPantalla),
    titulo: 'Agenda y vencimientos',
    icono: 'calendar',
  },
  notificaciones: {
    cargar: () => import('./notificaciones/notificaciones').then(m => m.NotificacionesPantalla),
    titulo: 'Notificaciones',
    icono: 'bell',
    clave: () => 'notificaciones',
  },
  trazabilidad: {
    cargar: () => import('./trazabilidad/trazabilidad').then(m => m.TrazabilidadPantalla),
    titulo: 'Historial y trazabilidad',
    icono: 'history',
  },
  reportes: {
    cargar: () => import('./reportes/reportes').then(m => m.ReportesPantalla),
    titulo: 'Reportes jurídicos',
    icono: 'chart',
    alto: 620,
  },
  busqueda: {
    cargar: () => import('./expedientes/busqueda').then(m => m.BusquedaPantalla),
    titulo: 'Búsqueda avanzada',
    icono: 'search',
  },
  // Administración › Usuarios y permisos: la misma pantalla en tres ventanas, cada una con su pestaña (como el prototipo)
  usuarios: {
    cargar: () => import('./admin/usuarios').then(m => m.UsuariosPermisosPantalla),
    titulo: 'Gestión de usuarios',
    icono: 'users',
    soloAdmin: true,
  },
  roles: {
    cargar: () => import('./admin/usuarios').then(m => m.UsuariosPermisosPantalla),
    titulo: 'Roles y permisos',
    icono: 'key',
    soloAdmin: true,
  },
  auditoria: {
    cargar: () => import('./admin/usuarios').then(m => m.UsuariosPermisosPantalla),
    titulo: 'Auditoría del sistema',
    icono: 'scroll',
    soloAdmin: true,
  },
  modulos: {
    cargar: () => import('./admin/modulos').then(m => m.ModulosPantalla),
    titulo: 'Configuración de módulos',
    icono: 'layers',
    ancho: 1100,
    soloAdmin: true,
  },
  categorias: {
    cargar: () => import('./admin/categorias').then(m => m.CategoriasPantalla),
    titulo: 'Subprocesos y categorías',
    icono: 'tag',
    soloAdmin: true,
  },
  formularios: {
    cargar: () => import('./admin/formularios').then(m => m.FormulariosPantalla),
    titulo: 'Configuración de formularios',
    icono: 'form',
    ancho: 2000,
    alto: 2000,
    soloAdmin: true,
  },
  listas: {
    cargar: () => import('./admin/listas').then(m => m.ListasPantalla),
    titulo: 'Listas de selección',
    icono: 'list',
    soloAdmin: true,
  },
  alertas: {
    cargar: () => import('./admin/alertas').then(m => m.AlertasPantalla),
    titulo: 'Configuración de alertas',
    icono: 'alarm',
    soloAdmin: true,
  },
  noencontrado: {
    cargar: () => import('./comunes/avisos-pantalla').then(m => m.NoEncontrado),
    titulo: 'No encontrado',
    icono: 'search',
    nav: '',
  },
  denegado: {
    cargar: () => import('./comunes/avisos-pantalla').then(m => m.Denegado),
    titulo: 'Acceso restringido',
    icono: 'lock',
    nav: '',
  },
};

export type { Ruta };
