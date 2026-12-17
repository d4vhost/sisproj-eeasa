/* SISPROJ · Formatos de fecha, texto y números (los mismos del prototipo). */

export const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const DIASL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const dos = (n: number) => String(n).padStart(2, '0');

/** Fecha local de hoy como 'yyyy-MM-dd'. */
export function hoyIso(): string {
  return iso(new Date());
}

export function iso(d: Date): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** 'yyyy-MM-dd' (o fecha y hora) → Date local a medianoche. */
export function pd(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 14/12/2026 */
export function fd(s?: string | null): string {
  if (!s) {
    return '—';
  }
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** 14/12/2026 10:05 */
export function fdt(s?: string | null): string {
  return s ? `${fd(s)} ${s.slice(11, 16)}` : '—';
}

export function hora(s?: string | null): string {
  return s && s.length > 15 ? s.slice(11, 16) : '';
}

/** lun 14 dic 2026 */
export function fdl(s?: string | null): string {
  if (!s) {
    return '—';
  }
  const d = pd(s);
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}`;
}

/** Lunes 14 de diciembre del 2026 */
export function fdLarga(s: string): string {
  const d = pd(s);
  const t = `${DIASL[d.getDay()]} ${d.getDate()} de ${MESL[d.getMonth()]} del ${d.getFullYear()}`;
  return t[0].toUpperCase() + t.slice(1);
}

/** Días desde hoy (negativo = en el pasado). */
export function dd(s: string): number {
  return Math.round((pd(s).getTime() - pd(hoyIso()).getTime()) / 86_400_000);
}

/** Hoy · Mañana · Ayer · En 3 días · Hace 2 días */
export function rel(s?: string | null): string {
  if (!s) {
    return '—';
  }
  const n = dd(s);
  return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : n === -1 ? 'Ayer' : n > 0 ? `En ${n} días` : `Hace ${-n} días`;
}

/** 3 días · 1 día */
export function pl(n: number, uno: string, varios?: string): string {
  return `${n} ${n === 1 ? uno : varios || uno + 's'}`;
}

export function sumarDias(s: string, n: number): string {
  const d = pd(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}

/** USD 1.500,00 */
export function dinero(n?: number | null): string {
  if (n === null || n === undefined || isNaN(Number(n))) {
    return '—';
  }
  return 'USD ' + Number(n).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** «1,2 MB» */
export function tamano(b?: number | null): string {
  if (!b) {
    return '—';
  }
  if (b < 1024) {
    return `${b} B`;
  }
  if (b < 1024 * 1024) {
    return `${Math.round(b / 1024)} KB`;
  }
  return `${(b / 1024 / 1024).toLocaleString('es-EC', { maximumFractionDigits: 1 })} MB`;
}

/** Sin tildes y en minúsculas (para buscar). */
export function normalizar(s?: string | null): string {
  return (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** «Ab. M. Morales» → «MM» */
export function iniciales(n?: string | null): string {
  return (n ?? '')
    .replace(/^(Dra?\.|Ab\.|Ing\.|Lcda?\.)\s*/, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}

/** Ícono según la extensión del archivo: [color, ícono]. */
export function iconoDoc(n: string): [string, string] {
  return /\.(xlsx|xls)$/i.test(n) ? ['g', 'file'] : /\.(docx?)$/i.test(n) ? ['b', 'file'] : /\.eml$/i.test(n) ? ['a', 'mail'] : ['r', 'pdf'];
}

/** «1.500,00», «1500.5», «1,500.00» → número (0 si está vacío o no se entiende). */
export function aUsd(s?: string | number | null): number {
  if (s === null || s === undefined || s === '') {
    return 0;
  }
  if (typeof s === 'number') {
    return s;
  }
  const t = String(s).replace(/[^\d,.-]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) || /,\d{1,2}$/.test(t)) {
    return parseFloat(t.replace(/\./g, '').replace(',', '.')) || 0;
  }
  return parseFloat(t.replace(/,/g, '')) || 0;
}

/** 1500 → «1.500,00» (para editar montos). */
export function usdTx(n?: number | null): string {
  return n ? Number(n).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
}
