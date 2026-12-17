import { CampoFormulario, DefinicionFormulario, Lista } from '../../nucleo/api/modelos';

/** Tipos de campo del editor (FIELD_TYPES del prototipo). Los que solo existen en formularios antiguos se muestran como texto. */
export const TIPOS: Record<string, { l: string; i: string }> = {
  text: { l: 'Texto corto', i: 'type' },
  textarea: { l: 'Texto largo', i: 'align' },
  number: { l: 'Número', i: 'hash' },
  money: { l: 'Moneda (USD)', i: 'dollar' },
  date: { l: 'Fecha', i: 'calendar' },
  datetime: { l: 'Fecha y hora', i: 'clock' },
  select: { l: 'Lista desplegable', i: 'list' },
  multi: { l: 'Selección múltiple', i: 'checksq' },
  check: { l: 'Casilla Sí/No', i: 'check' },
  user: { l: 'Usuario / abogado', i: 'user' },
  file: { l: 'Documento adjunto', i: 'clip' },
  causa: { l: 'Nº de causa', i: 'gavel' },
};
export const TIPOS_L = Object.entries(TIPOS).map(([k, t]) => ({ k, ...t }));
const OTROS: Record<string, string> = { id: 'Identificación', email: 'Correo electrónico', phone: 'Teléfono' };
export const tipo = (k: string) => TIPOS[k] ?? { l: OTROS[k] ?? 'Texto corto', i: 'type' };

export type Ancho = 'full' | 'half' | 'third';
const A_ANCHO: Record<Ancho, string> = { full: 'c12', half: 'c6', third: 'c4' };
const DE_ANCHO = (a?: string): Ancho => (a === 'c12' ? 'full' : a === 'c3' || a === 'c4' ? 'third' : 'half');

/** Campo en el editor. «orig» guarda las propiedades que el editor no toca (texto de ejemplo, etc.) para no perderlas. */
export interface CampoE {
  id: string;
  clave: string;
  l: string;
  type: string;
  req: boolean;
  on: boolean;
  w: Ancho;
  opts?: string[];
  lista?: string;
  otro?: boolean;
  help?: string;
  min?: string;
  max?: string;
  sys?: boolean;
  orig?: CampoFormulario;
}

export interface SeccionE {
  id: string;
  t: string;
  sys?: boolean;
  fields: CampoE[];
}

let uid = 100;
export const nuevoId = (p: string) => p + ++uid;
/** Clave de un campo nuevo: única y estable (los expedientes guardan sus datos por esta clave). */
export const nuevaClave = () => 'f' + Date.now().toString(36) + (++uid).toString(36);

/** «Datos generales»: los pone el asistente en todos los expedientes; se muestran bloqueados y no se guardan en el formulario. */
export function seccionSistema(): SeccionE {
  const f = (l: string, type: string, w: Ancho, req: boolean, opts?: string[]): CampoE =>
    ({ id: nuevoId('f'), clave: '', l, type, req, on: true, w, sys: true, opts });
  return {
    id: nuevoId('s'),
    t: 'Datos generales',
    sys: true,
    fields: [
      f('Asunto', 'text', 'full', true),
      f('Fecha de recepción', 'date', 'third', true),
      f('Responsable', 'user', 'third', true),
      f('Prioridad', 'select', 'third', false, ['Baja', 'Media', 'Alta', 'Urgente']),
    ],
  };
}

/** De la definición guardada al editor (con la sección del sistema al principio). */
export function aEditor(d: DefinicionFormulario | null | undefined): SeccionE[] {
  const secciones = d?.secciones ?? [{ titulo: 'Datos específicos del proceso', campos: d?.campos ?? [] }];
  return [
    seccionSistema(),
    ...secciones.map(s => ({
      id: nuevoId('s'),
      t: s.titulo ?? '',
      fields: (s.campos ?? []).map(c => ({
        id: nuevoId('f'),
        clave: c.clave,
        l: c.etiqueta,
        type: c.tipo || 'text',
        req: !!c.requerido,
        on: c['activo'] !== false,
        w: DE_ANCHO(c.ancho),
        opts: c.opciones ? [...c.opciones] : undefined,
        lista: c.lista || undefined,
        otro: !!c.otro,
        help: (c['ayuda'] as string) || '',
        min: (c['minimo'] as string) ?? undefined,
        max: (c['maximo'] as string) ?? undefined,
        orig: c,
      })),
    })),
  ];
}

/** Del editor a la definición que se guarda (sin la sección del sistema). */
export function aDefinicion(secciones: SeccionE[]): DefinicionFormulario {
  return {
    secciones: secciones.filter(s => !s.sys).map(s => ({
      titulo: s.t,
      campos: s.fields.map(x => {
        const o = { ...(x.orig ?? {}) } as Record<string, unknown>;
        for (const k of ['opciones', 'lista', 'otro', 'requerido', 'activo', 'ayuda', 'minimo', 'maximo']) delete o[k];
        const c: Record<string, unknown> = {
          ...o,
          clave: x.clave,
          etiqueta: x.l.trim() || 'Sin etiqueta',
          tipo: x.type,
          ancho: x.orig?.ancho && DE_ANCHO(x.orig.ancho) === x.w ? x.orig.ancho : A_ANCHO[x.w],
        };
        if (x.req) c['requerido'] = true;
        if (!x.on) c['activo'] = false;
        if (['select', 'multi'].includes(x.type)) {
          if (x.lista) c['lista'] = x.lista;
          else c['opciones'] = (x.opts ?? []).map(v => v.trim()).filter(Boolean);
          if (x.type === 'select' && !x.lista && x.otro) c['otro'] = true;
          if (x.lista) c['otro'] = !!x.otro;
        }
        if (x.help?.trim()) c['ayuda'] = x.help.trim();
        if (['number', 'money'].includes(x.type)) {
          if (x.min?.trim()) c['minimo'] = x.min.trim();
          if (x.max?.trim()) c['maximo'] = x.max.trim();
        }
        return c as CampoFormulario;
      }),
    })),
  };
}

/** Campos que repiten la jerarquía oficial del catálogo V2 (no se pueden publicar). */
export const choques = (secciones: SeccionE[]) =>
  secciones.filter(s => !s.sys).flatMap(s => s.fields).filter(x => /^\s*(proceso|macroproceso|grupo|subproceso|categor[ií]a|subcategor[ií]a)(?![\p{L}\p{N}])/iu.test(x.l));

/** Lista de selección que corresponde a un rótulo (por sus palabras clave), para «Convertir en lista desplegable». */
export function listaSugerida(listas: Lista[], rotulo: string): Lista | undefined {
  const r = (rotulo || '').toLowerCase();
  return listas.find(l => (l.palabras ?? '').split('|').map(k => k.trim().toLowerCase()).filter(Boolean).some(k => r.includes(k)));
}

export const buscar = (secciones: SeccionE[], id: string | null) => {
  for (const s of secciones) {
    const i = s.fields.findIndex(x => x.id === id);
    if (i >= 0) return { s, i, fld: s.fields[i] };
  }
  return null;
};
