/* SISPROJ · Modelos del API REST (mismos campos que los DTO de Spring Boot). Fechas: 'yyyy-MM-dd'; fecha y hora: 'yyyy-MM-ddTHH:mm:ss'. */

export interface Pagina<T> {
  contenido: T[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

// ------------------------------------------------------------------ sesión

export interface Perfil {
  id: number;
  usuario: string;
  nombre: string;
  titulo?: string;
  nombreCorto: string;
  cargo?: string;
  rol: 'ADMINISTRADOR' | 'JURIDICO' | string;
  rolNombre?: string;
  coordinador: boolean;
  correo?: string;
  correoPersonal?: string;
  usuarioSissol?: string;
  color?: string;
  activo: boolean;
  ultimoIngreso?: string;
  /** Tiene una contraseña temporal: debe cambiarla antes de seguir. */
  cambiarClave?: boolean;
}

export interface Ingreso {
  token: string;
  expiraEnMs: number;
  usuario: Perfil;
  ingresoAnterior?: string;
  cambiarClave?: boolean;
}

// ------------------------------------------------------------------ catálogo

export interface Catalogo {
  procesos: Proceso[];
  listas: Lista[];
  formularios: Formulario[];
  usuarios: UsuarioCorto[];
  cargos: Cargo[];
  feriados: Feriado[];
  parametros: Record<string, string>;
}

export interface Proceso {
  id: string;
  numero: string;
  nombre: string;
  sigla: string;
  icono?: string;
  color?: string;
  descripcion?: string;
  activo: boolean;
  /** Responsable del módulo (Administración › Configuración de módulos). */
  responsableId?: number | null;
  etapas: string[];
  grupos: Grupo[];
}

export interface Grupo {
  id: number;
  codigo: string;
  nombre: string;
  activo: boolean;
  subprocesos: Subproceso[];
}

export interface Subproceso {
  id: number;
  codigo: string;
  nombre: string;
  seguimientoTipo?: string;
  activo: boolean;
  seguimientos: string[];
  categorias: Categoria[];
}

export interface Categoria {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface Lista {
  id: string;
  nombre: string;
  grupo?: string;
  uso?: string;
  campo?: string;
  palabras?: string;
  /** Nombre del dato que acompaña a cada opción (p. ej. «Correo electrónico»); sin él la lista solo tiene opciones. */
  etiquetaExtra?: string;
  permiteOtro: boolean;
  sistema: boolean;
  items: ListaItem[];
}

export interface ListaItem {
  id: number;
  valor: string;
  extra?: string;
  activo: boolean;
}

export interface Formulario {
  id: number;
  procesoId: string;
  grupoId?: number;
  nombre: string;
  version: number;
  estado: string;
  definicion: DefinicionFormulario | null;
}

/** Definición de un formulario dinámico (campos por proceso o grupo). */
export interface DefinicionFormulario {
  secciones?: SeccionFormulario[];
  campos?: CampoFormulario[];
  [k: string]: unknown;
}

export interface SeccionFormulario {
  titulo: string;
  campos: CampoFormulario[];
}

/** Campo de un formulario dinámico. tipo: text · textarea · select · date · number · money · id (cédula/RUC) · causa · email · phone. */
export interface CampoFormulario {
  clave: string;
  etiqueta: string;
  tipo: string;
  ancho?: string;
  requerido?: boolean;
  lista?: string;
  otro?: boolean;
  opciones?: string[];
  ayudaTexto?: string;
  [k: string]: unknown;
}

export interface UsuarioCorto {
  id: number;
  usuario: string;
  nombre: string;
  titulo?: string;
  nombreCorto: string;
  cargo?: string;
  color?: string;
  rol: string;
  coordinador: boolean;
  activo: boolean;
}

export interface Cargo {
  id: number;
  orden: number;
  cargo: string;
  usuarioId?: number;
}

export interface Feriado {
  fecha: string;
  nombre: string;
}

// ------------------------------------------------------------------ sissol

export type Vinculacion = 'Sin vincular' | 'Vinculado' | 'No requiere seguimiento';

export interface TramiteFila {
  emtrId: number;
  numeroTramite: string;
  anio?: number;
  numero?: number;
  numeroOficio?: string;
  fechaIngreso?: string;
  solicitante?: string;
  tipoSolicitante?: string;
  tipoEntrada?: string;
  agencia?: string;
  asunto?: string;
  observacion?: string;
  procesoSissol?: string;
  tipoDocumento?: string;
  estadoCalculado?: string;
  numAdjuntos: number;
  estadoTarea?: string;
  anteriorActual?: string;
  tareaVigente?: number;
  fechaAsignacion?: string;
  fechaRecepcion?: string;
  vinculacion: Vinculacion;
  expedientes: string[];
  sugerido?: string;
  sugeridoPorque?: string;
  motivo?: string;
  comentario?: string;
  descartadoPor?: string;
  fechaDescarte?: string;
}

export interface BandejaSissol {
  pagina: Pagina<TramiteFila>;
  conteos: Record<string, number>;
  estados: string[];
  usuarioSissol?: string;
  /** Pestaña con la que respondió el API. */
  filtro?: string;
}

export interface TareaSissol {
  emtrId: number;
  etmtId: number;
  etmtIdAnterior?: number;
  numero?: number;
  titulo?: string;
  estadoTarea?: string;
  pendiente?: string;
  recibida?: string;
  remitenteUsuario?: string;
  remitenteNombre?: string;
  destinatarioUsuario?: string;
  destinatarioNombre?: string;
  responsableUsuario?: string;
  responsableNombre?: string;
  responsableCargo?: string;
  seccionNombre?: string;
  numAdjuntos?: number;
  numSumillas?: number;
  fechaEnvio?: string;
  fechaRecepcion?: string;
  fechaFinalizacion?: string;
  fechaVencimiento?: string;
  tiempoAtencion?: string;
}

export interface DocumentoSissol {
  emtrId: number;
  etmtId: number;
  etmtNumero?: number;
  etadId: number;
  nombre: string;
  codificacion?: string;
  bytes?: number;
  subidoPorUsuario?: string;
  subidoPorNombre?: string;
  fechaRegistro?: string;
}

export interface SumillaSissol {
  emtrId: number;
  etmtId: number;
  usuario?: string;
  usuarioNombre?: string;
  sumilla?: string;
  tipoSumilla?: string;
  fechaRegistro?: string;
}

export interface AsignacionSissol {
  emtrId: number;
  etmtId: number;
  secuencia?: number;
  asignadoUsuario?: string;
  asignadoNombre?: string;
  subEstadoTexto?: string;
  fechaRegistro?: string;
}

export interface FichaTramite {
  tramite: TramiteFila;
  tareasNoRecibidas?: number;
  archivadoSissol: boolean;
  tareas: TareaSissol[];
  adjuntos: DocumentoSissol[];
  sumillas: SumillaSissol[];
  asignaciones: AsignacionSissol[];
  vinculos: { expediente: string; estadoExpediente?: string; asunto?: string; relacion?: string; fecha?: string }[];
}

// ------------------------------------------------------------------ documentos y externos

export interface ArchivoDto {
  id: number;
  nombre: string;
  tipoMime?: string;
  bytes?: number;
  fecha?: string;
  subidoPor?: string;
}

export interface DocumentoDto {
  id: number;
  origen: 'SISSOL' | 'CARGA' | 'EXTERNO' | string;
  medio?: string;
  nombre: string;
  tipoDocumento?: string;
  actuacion?: string;
  fecha?: string;
  archivoId?: number;
  documentoExternoId?: number;
  documentoExternoCodigo?: string;
  paginas?: number;
  bytes?: number;
  subidoPor?: string;
  responsableId?: number;
  estadoRevision: 'PENDIENTE' | 'REVISADO' | 'OBSERVADO' | string;
  observacion?: string;
  fechaRegistro?: string;
}

export interface ExternoDto {
  id: number;
  codigo: string;
  numOficio: string;
  fechaRecepcion: string;
  remitente: string;
  correoRemitente?: string;
  asunto: string;
  estado: 'SIN_VINCULAR' | 'VINCULADO' | 'DESCARTADO' | string;
  vinculacion: string;
  motivoDescarte?: string;
  expediente?: string;
  relacion?: string;
  fechaVinculo?: string;
  vinculadoPor?: number;
  registradoPor?: number;
  fechaRegistro?: string;
  adjuntos: ArchivoDto[];
}

export interface BandejaExterna {
  pagina: Pagina<ExternoDto>;
  conteos: Record<string, number>;
  /** Pestaña con la que respondió el API. */
  filtro?: string;
}

export interface RegistroExterno {
  numOficio: string;
  fechaRecepcion?: string;
  remitente: string;
  correoRemitente?: string;
  asunto: string;
}

// ------------------------------------------------------------------ expedientes

export interface ExpedienteFila {
  id: number;
  codigo: string;
  procesoId: string;
  grupoId: number;
  subprocesoId: number;
  categoriaId?: number;
  seguimiento?: string;
  asunto: string;
  numCausa?: string;
  estado: string;
  prioridad: string;
  responsableId: number;
  colaboradores: number;
  fechaApertura: string;
  origen: 'SIS' | 'EXT' | string;
  tramites: string[];
  oficios: string[];
  numExternos: number;
  ultimaFecha?: string;
  ultimaActuacion?: string;
  proximaFecha?: string;
  proximaHora?: string;
  proximaActividad?: string;
  proximaTipo?: string;
  fechaCierre?: string;
  resultado?: string;
  ubicacion?: string;
}

/** «Vincular a un expediente existente»: un trámite sissol o un documento externo pendiente. */
export interface ItemPorVincular {
  tipo: 'SIS' | 'EXT';
  fecha?: string;
  tramite?: TramiteFila;
  externo?: ExternoDto;
}

export interface PorVincular {
  pagina: Pagina<ItemPorVincular>;
  conteos: Record<string, number>;
  /** Nº exacto de un trámite que ya no está pendiente. */
  otros: TramiteFila[];
}

export interface ListadoExpedientes {
  pagina: Pagina<ExpedienteFila>;
  conteos: Record<string, number>;
  /** Con proceso y grupo: expedientes por subproceso. */
  subprocesos: Record<string, number>;
  variosResponsables: boolean;
}
/** Búsqueda avanzada. */
export interface CriteriosBusqueda {
  q?: string;
  codigo?: string;
  sis?: string;
  causa?: string;
  persona?: string;
  proceso?: string;
  estado?: string;
  responsable?: number | null;
  desde?: string;
  hasta?: string;
  en?: string;
  pagina?: number;
  tamano?: number;
}
export interface FilaBusqueda {
  tipo: 'Expediente' | 'Trámite sissol' | 'Documento' | 'Actuación';
  codigo: string;
  codigoDetalle?: string;
  descripcion: string;
  detalle?: string;
  responsableId?: number;
  fecha?: string;
  estado?: string;
  expediente?: string;
  procesoId?: string;
  emtrId?: number;
  archivoId?: number;
}

export interface FiltroExpedientes {
  q?: string;
  proceso?: string;
  grupo?: number | null;
  subproceso?: number | null;
  estado?: string;
  responsable?: number | null;
  prioridad?: string;
  desde?: string;
  hasta?: string;
  origen?: string;
  archivados?: boolean;
  orden?: string;
  dir?: number;
  pagina?: number;
  tamano?: number;
}

export interface ParteDto {
  id?: number;
  rol: string;
  nombre: string;
  identificacion?: string;
  patrocinio?: string;
}

export interface RelacionDto {
  id: number;
  codigo: string;
  tipo: string;
  nota?: string;
  asunto: string;
  estado: string;
  inversa: boolean;
}

export interface VinculoDto {
  emtrId: number;
  numeroTramite: string;
  relacion?: string;
  fecha?: string;
  usuarioId?: number;
}

export interface EventoDto {
  id: number;
  fechaHora: string;
  categoria: 'sis' | 'exp' | 'doc' | 'act' | 'not' | 'aud' | 'res' | 'arc' | 'ext' | string;
  tipo: string;
  titulo: string;
  descripcion?: string;
  usuarioId?: number;
  documento?: string;
  referencia?: string;
  estado?: string;
  detalle?: string;
}

export interface CierreDto {
  resultado?: string;
  fechaCierre?: string;
  observacion?: string;
  valorRecuperado?: number;
  ubicacion?: string;
  tipoResolucion?: string;
  observacionArchivo?: string;
}

export interface PagoDto {
  id: number;
  fecha: string;
  monto: number;
  descripcion?: string;
  usuarioId?: number;
  archivos: ArchivoDto[];
}

export interface ReparacionDto {
  monto?: number;
  pagado: number;
  saldo?: number;
  pagos: PagoDto[];
}

export interface ExpedienteDetalle {
  resumen: ExpedienteFila;
  clasificacion: string[];
  etapa: number;
  etapas: string[];
  numOficio?: string;
  antecedentes?: string;
  datos: Record<string, unknown>;
  colaboradores: number[];
  partes: ParteDto[];
  relaciones: RelacionDto[];
  tramites: TramiteFila[];
  vinculos: VinculoDto[];
  externos: ExternoDto[];
  documentos: DocumentoDto[];
  actividades: ActividadDto[];
  actuaciones: EventoDto[];
  historial: EventoDto[];
  cierre: CierreDto;
  reparacion?: ReparacionDto;
  editable: boolean;
  /** Archivado, y el usuario podría editarlo: puede reabrirlo. */
  puedeReabrir?: boolean;
  creadoPor?: string;
  fechaCreacion?: string;
  version?: number;
}

export interface SolicitudPlazo {
  tipo: string;
  descripcion: string;
  fechaLimite: string;
  hora?: string;
  lugar?: string;
  computo?: string;
  responsableId?: number;
  recordatorios?: number[] | null;
}

export interface CrearExpediente {
  origen: 'SIS' | 'EXT';
  emtrId?: number;
  externoCodigo?: string;
  externo?: { numOficio: string; remitente: string; correoRemitente?: string; fechaRecepcion?: string };
  procesoId: string;
  grupoId: number;
  subprocesoId: number;
  categoriaId?: number;
  seguimiento?: string;
  numCausa?: string;
  datos: Record<string, unknown>;
  antecedentes?: string;
  partes: ParteDto[];
  responsableId: number;
  prioridad: string;
  fechaApertura?: string;
  plazos: SolicitudPlazo[];
  tiposArchivo: string[];
}

export interface ActualizarExpediente {
  version?: number;
  asunto?: string;
  estado?: string;
  prioridad?: string;
  responsableId?: number;
  colaboradores?: number[];
  numCausa?: string;
  fechaApertura?: string;
  grupoId?: number;
  subprocesoId?: number;
  categoriaId?: number;
  seguimiento?: string;
  etapa?: number;
  datos?: Record<string, unknown>;
  antecedentes?: string;
  partes?: ParteDto[];
  montoReparacion?: number;
  /** Motivo del cambio (opcional): queda en el historial. */
  motivo?: string;
}

export interface Actuacion {
  categoria: 'act' | 'not' | 'doc' | 'res';
  tipo?: string;
  fecha?: string;
  hora?: string;
  titulo: string;
  descripcion?: string;
  documento?: string;
  estado?: string;
  plazo?: SolicitudPlazo | null;
}

// ------------------------------------------------------------------ actividades

export type Situacion = 'vencida' | 'hoy' | 'proxima' | 'pendiente' | 'cumplida';

export interface ActividadDto {
  id: number;
  expedienteId: number;
  expediente?: string;
  asuntoExpediente?: string;
  /** Ante quién se cumple (unidad judicial, fiscalía, autoridad o área del expediente). */
  ante?: string;
  procesoId?: string;
  tipo: string;
  descripcion: string;
  fechaLimite: string;
  hora?: string;
  lugar?: string;
  responsableId: number;
  estado: 'PENDIENTE' | 'CUMPLIDA' | string;
  situacion: Situacion;
  dias: number;
  computo?: string;
  fechaCumplida?: string;
  medioCumplimiento?: string;
  comprobanteId?: number;
  observacion?: string;
  recordatorios: number[];
  creadoPor?: string;
  fechaCreacion?: string;
}

export interface Cumplimiento {
  fecha: string;
  medio: string;
  observacion?: string;
}

// ------------------------------------------------------------------ notificaciones

export interface Notificacion {
  id: number;
  usuarioId: number;
  fechaHora: string;
  tipo: 'rec' | 'hoy' | 'venc' | 'sis' | 'ext' | 'pend' | 'asig' | 'doc' | 'sys' | string;
  titulo: string;
  detalle?: string;
  refTipo?: string;
  refId?: string;
  /** «Referencia» en texto: código del expediente o trámite, y debajo qué es. */
  refTexto?: string;
  refSub?: string;
  leida: boolean;
}

export interface ConteoNotificaciones {
  todas: number;
  noLeidas: number;
  sissol: number;
  externa: number;
}

export interface Preferencias {
  /** Correo institucional (solo lectura). */
  correo?: string;
  direccionPersonal?: string;
  correoInstitucional: boolean;
  correoPersonal: boolean;
  diasRecordatorio: number[];
  avisos: Record<string, boolean>;
}

/** Fila de la ficha de un correo automático: valor (en negrilla o rojo), texto que sigue y líneas debajo. */
export interface FilaCorreo {
  k: string;
  v: string;
  negrita: boolean;
  rojo: boolean;
  resto?: string;
  lineas: string[];
}

/** Vista previa del correo automático de un aviso (Notificaciones › Preferencias). */
export interface CorreoAviso {
  aviso: string;
  de: string;
  para: string[];
  cc?: string;
  asunto?: string;
  titulo?: string;
  urgente: boolean;
  saludo: string;
  intro?: string;
  filas: FilaCorreo[];
  cierre?: string;
  boton?: string;
  envio: string;
  vacio?: string;
  actividades: { id: number; fecha: string; descripcion: string }[];
  actividadId?: number;
  dias?: number;
}

/** Contadores del menú: Pendientes (por clasificar + requiere atención), Trámites (sissol y externos sin vincular), Agenda (vencidas) y campana. */
export interface ConteoPendientes {
  porClasificar: number;
  atencion: number;
  total: number;
  sissol: number;
  externos: number;
  vencidas: number;
  avisos: number;
}

export interface FilaTrazabilidad {
  expediente: ExpedienteFila;
  eventos: number;
  ultimoFecha?: string;
  ultimoTitulo?: string;
  ultimoTipo?: string;
}

export interface ErrorApi {
  mensaje: string;
  campos?: Record<string, string>;
}

/* ---------- Reportes jurídicos ---------- */

export interface Conteo {
  k: string;
  n: number;
}

export interface ReporteResumen {
  expedientes: number;
  activos: number;
  finalizados: number;
  /** % de resultado favorable entre los finalizados con resultado (sin dato si no hay). */
  favorable?: number;
  conResultado: number;
  vencidas: number;
  sissolSinVincular: number;
  porProceso: { procesoId: string; nombre: string; total: number; activos: number; finalizados: number }[];
  porEstado: Conteo[];
  resultados: Conteo[];
  reparacion: { fijado: number; recuperado: number; saldo: number; filas: { codigo: string; asunto: string; fijado: number; pagado: number; saldo: number }[] };
  detalleExpedientes: number;
  detalleSissol: number;
  conPendientes: number;
  conVencidas: number;
}

export interface PagoReporte {
  id: number;
  fecha: string;
  codigo: string;
  causa?: string;
  asunto: string;
  procesoId: string;
  monto: number;
  descripcion?: string;
  usuarioId?: number;
  archivos: ArchivoDto[];
}

export interface ReportePagos {
  pagos: number;
  procesos: number;
  total: number;
  ultimoFecha?: string;
  ultimoCodigo?: string;
  pagina: Pagina<PagoReporte>;
}

/** Una fila del detalle: un expediente (con código) o un trámite sissol sin vincular (con emtrId). */
export interface DetalleReporteFila {
  tipo: string;
  emtrId?: number;
  codigo?: string;
  procesoId?: string;
  responsableId?: number;
  sissol?: string;
  oficio?: string;
  causa?: string;
  proceso?: string;
  grupo?: string;
  subproceso?: string;
  categoria?: string;
  asunto: string;
  solicitante?: string;
  origen?: string;
  responsable?: string;
  estado: string;
  prioridad?: string;
  apertura?: string;
  dias?: number;
  pendientes?: number;
  vencidas?: number;
  proxima?: string;
  proximaTipo?: string;
  proximaFecha?: string;
  proximaHora?: string;
  ultima?: string;
  ultimaFecha?: string;
  resultado?: string;
  reparacion?: number;
  recuperado?: number;
  saldo?: number;
  pagos?: string;
}

export interface ReporteDetalle {
  expedientes: number;
  sissol: number;
  pagina: Pagina<DetalleReporteFila>;
}

export interface CifrasMes {
  sis: number;
  abiertos: number;
  cerrados: number;
  actuaciones: number;
  gestion: number;
  recuperado: number;
}

/** Datos del reporte mensual (el PDF lo arma el navegador con el formato de la EEASA). */
export interface ReporteMensual {
  mes: string;
  enCurso: boolean;
  proceso: string;
  actual: CifrasMes;
  anterior: CifrasMes;
  series: { mes: string; abiertos: number; sis: number; actuaciones: number }[];
  porProceso: { l: string; a: number; b: number }[];
  porResponsable: { l: string; a: number; b: number }[];
  porGrupo: boolean;
  tramites: { numero: string; fecha: string; solicitante: string; asunto: string; vinculacion: string; expediente?: string }[];
  abiertos: { codigo: string; fecha: string; procesoId: string; asunto: string; origen: string; responsable: string }[];
  cerrados: { codigo: string; fecha: string; asunto: string; estado: string; resultado: string; recuperado?: number }[];
  plazos: { fecha: string; hora?: string; descripcion: string; tipo: string; codigo: string; responsable: string; cumplida: boolean; fechaCumplida?: string; vencida: boolean }[];
  plazosTotal: number;
  plazosCumplidos: number;
  plazosVencidos: number;
  pagos: { fecha: string; codigo: string; asunto: string; respaldo: string; monto: number }[];
  hayFiscalia: boolean;
  saldoFiscalia: number;
  procesosFiscalia: number;
}

export interface EnvioReporte {
  programado: boolean;
  destinatarios: string[];
  formato: 'xlsx' | 'pdf' | 'csv';
  frecuencia: 'Semanal' | 'Mensual' | 'Trimestral';
  hora: string;
  proceso?: string;
  proximoEnvio?: string;
}

// ------------------------------------------------------------------ administración › usuarios y permisos

export interface UsuarioAdmin {
  id: number;
  usuario: string;
  nombre: string;
  titulo?: string | null;
  nombreCorto: string;
  cargo?: string | null;
  rol: string;
  rolNombre: string;
  coordinador: boolean;
  correo: string;
  usuarioSissol?: string | null;
  color?: string | null;
  activo: boolean;
  ultimoIngreso?: string | null;
  /** Módulos (procesos jurídicos) a los que accede: ADM, JUR… */
  procesos: string[];
  /** Expedientes a su cargo que no están resueltos ni archivados. */
  expedientesActivos: number;
  /** Tiene una contraseña temporal sin cambiar. */
  claveTemporal: boolean;
}

export interface SolicitudUsuario {
  nombre: string;
  titulo?: string | null;
  correo?: string;
  cargo?: string | null;
  rol: string;
  usuarioSissol?: string | null;
  coordinador?: boolean | null;
  procesos: string[];
  /** Al registrar: enviar la contraseña temporal al correo institucional. */
  enviarCorreo?: boolean;
}

/** Respuesta al registrar una cuenta o restablecer su contraseña: la temporal se muestra una sola vez. */
export interface ClaveTemporal {
  usuario: UsuarioAdmin;
  /** Solo si no salió por correo: se muestra una vez. */
  clave?: string;
  /** Correo al que se envió la contraseña temporal. */
  enviadoA?: string;
  /** Por qué no se envió por correo (sin servidor de correo, falla). */
  aviso?: string;
}

export interface PermisoDef {
  k: string;
  l: string;
}

export interface GrupoPermisos {
  grupo: string;
  items: PermisoDef[];
}

export interface RolAdmin {
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  sistema: boolean;
  /** El Administrador: tiene todo, siempre. */
  bloqueado: boolean;
  permisos: string[];
  usuarios: number;
}

export interface MatrizPermisos {
  grupos: GrupoPermisos[];
  roles: RolAdmin[];
}

export interface NuevoRol {
  nombre: string;
  descripcion?: string;
  copiarDe?: string;
}

export interface FilaAuditoria {
  id: number;
  fechaHora: string;
  usuario?: string | null;
  nombre: string;
  accion: string;
  referencia?: string | null;
  detalle?: string | null;
  ip?: string | null;
  resultado: string;
}

export interface PaginaAuditoria {
  pagina: Pagina<FilaAuditoria>;
  acciones: string[];
}

export interface FiltrosAuditoria {
  q?: string;
  accion?: string;
  resultado?: string;
  desde?: string;
}

/** Cuántos expedientes usan cada parte del catálogo (claves: id del proceso, del grupo, del subproceso o de la categoría). */
export interface UsoCatalogo {
  procesos: Record<string, number>;
  procesosActivos: Record<string, number>;
  grupos: Record<string, number>;
  subprocesos: Record<string, number>;
  categorias: Record<string, number>;
}

/** Administración › Configuración de formularios: versión publicada y cambios sin publicar de cada grupo (para el árbol). */
export interface EstadoFormulario {
  grupoId: number;
  version: number;
  borrador: boolean;
}

export interface VersionFormulario {
  version: number;
  estado: 'PUBLICADO' | 'ANTERIOR';
  fecha?: string;
  usuario?: string;
  resumen?: string;
}

/** El formulario de un grupo en el editor: versión publicada, borrador (si hay) e historial. */
export interface EditorFormulario {
  grupoId: number;
  procesoId: string;
  nombre: string;
  version: number;
  fecha?: string;
  publicadoPor?: string;
  publicada: DefinicionFormulario;
  nombreBorrador?: string;
  borrador?: DefinicionFormulario;
  versiones: VersionFormulario[];
}

/** Administración › Configuración de alertas: regla de recordatorio por correo. momento: antes · el mismo día · después. */
export interface ReglaAlerta {
  id: number;
  nombre: string;
  aplicaA: string;
  dias: number;
  momento: string;
  destinatarios: string;
  hora: string;
  activa: boolean;
  sistema: boolean;
}

export interface ConfigAlertas {
  reglas: ReglaAlerta[];
  hora: string;
  zona: string;
  finesSemana: boolean;
  resumenDiario: boolean;
}
