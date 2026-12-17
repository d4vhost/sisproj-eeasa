import { ActividadDto } from '../../nucleo/api/modelos';
import { dd, fd, pl } from '../../nucleo/formato/formato';

/** Tipos de actividad: color e ícono (Agenda, Pendientes, expediente). */
export const TIPOS_ACTIVIDAD: Record<string, { c: string; i: string }> = {
  Audiencia: { c: '#9400BF', i: 'gavel' },
  Comparecencia: { c: '#157FCC', i: 'user' },
  'Entrega de escrito': { c: '#2C6DA0', i: 'file' },
  'Respuesta a oficio': { c: '#58AA00', i: 'mail' },
  Informe: { c: '#646464', i: 'form' },
  'Diligencia fiscal': { c: '#E50000', i: 'shieldsearch' },
  'Vencimiento administrativo': { c: '#FF9C00', i: 'alarm' },
  Seguimiento: { c: '#3B5A82', i: 'history' },
  Archivo: { c: '#333333', i: 'archive' },
};

/** Días de antelación de los avisos por correo (se pueden marcar varios). */
export const DIAS_AVISO = [1, 3, 5, 10, 15];

export const MEDIOS_CUMPLIMIENTO = ['Ventanilla de la Unidad Judicial', 'Sistema SATJE', 'Correo electrónico', 'Oficio por sissol', 'Comparecencia personal'];

/** «3 y 1 días antes» · «Sin avisos». */
export function avisosTx(r: number[] | null | undefined): string {
  const l = [...(r ?? [])].sort((a, b) => b - a);
  if (!l.length) return 'Sin avisos';
  const y = l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}` : String(l[0]);
  return `${y} ${l.length === 1 && l[0] === 1 ? 'día' : 'días'} antes`;
}

/** Estado del plazo en texto: «Cumplida el 12/12/2026», «Vencida hace 2 días», «Vence hoy», «En 3 días». */
export function estadoPlazo(a: ActividadDto): { t: string; mal: boolean } {
  if (a.estado === 'CUMPLIDA') return { t: `Cumplida el ${fd(a.fechaCumplida || a.fechaLimite)}`, mal: false };
  const n = dd(a.fechaLimite);
  return n < 0 ? { t: `Vencida hace ${pl(-n, 'día')}`, mal: true } : { t: n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : `En ${pl(n, 'día')}`, mal: false };
}

/** Estado de la actividad en la Agenda (como el prototipo, «hoy» cuenta como próxima). */
export type EstadoAg = 'vencida' | 'proxima' | 'pendiente' | 'cumplida';
export const estadoAg = (a: ActividadDto): EstadoAg => (a.situacion === 'hoy' ? 'proxima' : (a.situacion as EstadoAg));
/** Clase de la etiqueta, texto y color de cada estado. */
export const ESTADOS_AG: Record<EstadoAg, { b: string; t: string; c: string }> = {
  vencida: { b: 'bad', t: 'Vencida', c: '#E50000' },
  proxima: { b: 'warn', t: 'Próxima', c: '#FF9C00' },
  pendiente: { b: 'info', t: 'Pendiente', c: '#2C6DA0' },
  cumplida: { b: 'ok', t: 'Cumplida', c: '#58AA00' },
};
