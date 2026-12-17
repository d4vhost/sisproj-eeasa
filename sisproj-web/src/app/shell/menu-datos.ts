/** Opciones del menú (las mismas del prototipo: barra superior como la SISSOL y menú lateral en pantallas angostas). */
export interface Opcion {
  id: string;
  texto: string;
  icono: string;
  url: string;
  cuenta?: 'pend' | 'sissol' | 'externos' | 'vencidas' | 'avisos';
  /** Color del número en el menú lateral. */
  clase?: string;
}

export const OPCIONES: Record<string, Opcion> = {
  dashboard: { id: 'dashboard', texto: 'Pendientes', icono: 'clock', url: '/dashboard', cuenta: 'pend' },
  nuevo: { id: 'nuevo', texto: 'Crear o vincular expediente', icono: 'folderlink', url: '/nuevo' },
  sissol: { id: 'sissol', texto: 'Bandeja sissol', icono: 'inbox', url: '/sissol', cuenta: 'sissol', clase: 'amb' },
  correos: { id: 'correos', texto: 'Bandeja externa', icono: 'inbox', url: '/correos', cuenta: 'externos', clase: 'amb' },
  descartados: { id: 'descartados', texto: 'Trámites sissol descartados', icono: 'ban', url: '/descartados' },
  expedientes: { id: 'expedientes', texto: 'Expedientes jurídicos', icono: 'folder', url: '/expedientes' },
  agenda: { id: 'agenda', texto: 'Agenda y vencimientos', icono: 'calendar', url: '/agenda', cuenta: 'vencidas', clase: 'red' },
  notificaciones: { id: 'notificaciones', texto: 'Notificaciones', icono: 'bell', url: '/notificaciones', cuenta: 'avisos', clase: 'red' },
  busqueda: { id: 'busqueda', texto: 'Búsqueda avanzada', icono: 'search', url: '/busqueda' },
  trazabilidad: { id: 'trazabilidad', texto: 'Historial y trazabilidad', icono: 'history', url: '/trazabilidad' },
  reportes: { id: 'reportes', texto: 'Reportes jurídicos', icono: 'chart', url: '/reportes' },
  archivados: { id: 'archivados', texto: 'Expedientes archivados', icono: 'archive', url: '/archivados' },
  usuarios: { id: 'usuarios', texto: 'Gestión de usuarios', icono: 'users', url: '/usuarios' },
  roles: { id: 'roles', texto: 'Roles y permisos', icono: 'key', url: '/roles' },
  modulos: { id: 'modulos', texto: 'Configuración de módulos', icono: 'layers', url: '/modulos' },
  categorias: { id: 'categorias', texto: 'Subprocesos y categorías', icono: 'tag', url: '/categorias' },
  formularios: { id: 'formularios', texto: 'Configuración de formularios', icono: 'form', url: '/formularios' },
  listas: { id: 'listas', texto: 'Listas de selección', icono: 'list', url: '/listas' },
  alertas: { id: 'alertas', texto: 'Configuración de alertas', icono: 'alarm', url: '/alertas' },
  auditoria: { id: 'auditoria', texto: 'Auditoría del sistema', icono: 'scroll', url: '/auditoria' },
};

/** Elemento de un menú desplegable: una opción, una raya o la lista de procesos con sus grupos. */
export type ElementoMenu = Opcion | '-' | 'procesos';

export interface MenuSuperior {
  id: string;
  texto: string;
  icono: string;
  /** Menú directo (sin desplegable). */
  url?: string;
  navs?: string[];
  cuenta?: Opcion['cuenta'];
  soloAdmin?: boolean;
  items: ElementoMenu[];
}

const o = (...ids: string[]): ElementoMenu[] => ids.map(i => (i === '-' || i === 'procesos' ? (i as ElementoMenu) : OPCIONES[i]));

export const MENU: MenuSuperior[] = [
  { id: 'pend', texto: 'Pendientes', icono: 'clock', url: '/dashboard', navs: ['dashboard'], cuenta: 'pend', items: [] },
  { id: 'tram', texto: 'Trámites', icono: 'inbox', items: o('nuevo', 'sissol', 'correos', '-', 'descartados') },
  { id: 'exp', texto: 'Expedientes', icono: 'folder', items: o('expedientes', '-', 'procesos', '-', 'archivados') },
  { id: 'agenda', texto: 'Agenda', icono: 'calendar', items: o('agenda', 'notificaciones') },
  { id: 'cons', texto: 'Consultas', icono: 'search', items: o('busqueda', 'trazabilidad', 'reportes') },
  { id: 'adm', texto: 'Administración', icono: 'settings', soloAdmin: true, items: o('usuarios', 'roles', 'modulos', 'categorias', 'formularios', 'listas', 'alertas', 'auditoria') },
];

/** Menú lateral (pantallas angostas). */
export const LATERAL: { sec: string; procesos?: boolean; soloAdmin?: boolean; items: Opcion[] }[] = [
  { sec: 'General', items: ['dashboard', 'nuevo', 'sissol', 'correos', 'descartados', 'expedientes', 'agenda', 'notificaciones'].map(i => OPCIONES[i]) },
  { sec: 'Gestión jurídica', procesos: true, items: [] },
  { sec: 'Consultas', items: ['busqueda', 'trazabilidad', 'reportes', 'archivados'].map(i => OPCIONES[i]) },
  { sec: 'Administración', soloAdmin: true, items: ['usuarios', 'roles', 'modulos', 'categorias', 'formularios', 'listas', 'alertas', 'auditoria'].map(i => OPCIONES[i]) },
];

export const esOpcion = (x: ElementoMenu): x is Opcion => typeof x === 'object';
