import { computed, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExternosApi } from '../../nucleo/api/externos.api';
import { CrearExpediente, DocumentoSissol, ExternoDto, TramiteFila } from '../../nucleo/api/modelos';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { hoyIso, iso, pd } from '../../nucleo/formato/formato';
import { CampoW, camposDe, campoInvalido, esCausa } from '../../nucleo/formularios/campos';
import { ArchivoCargado, verArchivoLocal } from '../../nucleo/ui/carga';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { VisorVentana } from '../../nucleo/ui/visor';
import { soloInvalido } from '../../nucleo/ui/solo';
import { etiquetaSeguimiento } from './filas';

/** Pasos de «Crear expediente nuevo». */
export const PASOS: [string, string][] = [
  ['origen', 'Origen y clasificación'], ['datos', 'Datos del asunto'], ['partes', 'Partes involucradas'],
  ['plazos', 'Responsable y fechas'], ['docs', 'Documentos'], ['revision', 'Revisión y guardado'],
];

/** Tipos de actividad (agenda y plazos) con su color e ícono. */
export const TIPOS_ACTIVIDAD: Record<string, { c: string; i: string }> = {
  Audiencia: { c: '#9400BF', i: 'gavel' }, Comparecencia: { c: '#157FCC', i: 'user' }, 'Entrega de escrito': { c: '#2C6DA0', i: 'file' },
  'Respuesta a oficio': { c: '#58AA00', i: 'mail' }, Informe: { c: '#646464', i: 'form' }, 'Diligencia fiscal': { c: '#E50000', i: 'shieldsearch' },
  'Vencimiento administrativo': { c: '#FF9C00', i: 'alarm' }, Seguimiento: { c: '#3B5A82', i: 'history' }, Archivo: { c: '#333333', i: 'archive' },
};
export const COMPUTOS = ['Fecha expresa (sin cómputo)', 'Días hábiles', 'Días calendario', 'Término legal'];
export const DIAS_RAPIDOS = [5, 10, 15, 20, 30];
export const PRIORIDADES = ['Baja', 'Media', 'Alta', 'Urgente'];

export interface Parte {
  rol: string;
  nombre: string;
  identificacion: string;
  patrocinio: string;
}

export interface Plazo {
  tipo: string;
  t: string;
  d: string;
  h: string;
  comp: string;
  /** Días sumados con «Calcular fecha límite» (0 = fecha escrita a mano). */
  n: number;
  tc: 'hab' | 'cal';
}

export type Modo = '' | 'crear' | 'vincular';

/** Un documento que ya viene con el origen (sissol o documento externo) o que se cargó. */
export interface AdjuntoOrigen {
  n: string;
  /** sissol · Documento externo · Cargado */
  o: string;
  bytes?: number;
  ver: () => void;
}
export type Origen = 'A' | 'B';

export interface EstadoW {
  modo: Modo;
  pre: 'crear' | 'vincular';
  vq: string;
  vf: 'Todos' | 'sissol' | 'Externos';
  vpg: number;
  step: number;
  max: number;
  origin: Origen;
  sis: TramiteFila | null;
  sisQ: string;
  correo: ExternoDto | null;
  extOfi: string;
  extDe: string;
  extEm: string;
  mod: string;
  sub: number | null;
  cat: number | null;
  subcat: number | null;
  seg: string;
  f: Record<string, string>;
  prio: string;
  ref: string;
  resp: number | null;
  ap: string;
  rec: string;
  partes: Parte[];
  fechas: Plazo[];
  stg: ArchivoCargado[];
  err: Record<string, boolean>;
  /** Lo propio de cada origen (sissol / documento externo): al volver a él aparece como se dejó. */
  porOrigen: Partial<Record<Origen, Partial<EstadoW>>>;
}

/** Lo que pertenece a cada origen del paso 1. */
const DEL_ORIGEN: (keyof EstadoW)[] = ['sis', 'sisQ', 'correo', 'rec', 'mod', 'sub', 'cat', 'subcat', 'seg', 'f', 'max'];

export function estadoInicial(o: { sis?: TramiteFila | null; correo?: ExternoDto | null; manual?: boolean; modo?: string; resp: number | null }): EstadoW {
  const desde = !!(o.sis || o.correo || o.manual);
  return {
    modo: desde ? 'crear' : o.modo === 'crear' || o.modo === 'vincular' ? o.modo : '',
    pre: 'crear', vq: '', vf: 'sissol', vpg: 1, step: 0, max: 0,
    origin: o.correo || o.manual ? 'B' : 'A',
    sis: o.sis ?? null, sisQ: '', correo: o.correo ?? null,
    extOfi: '', extDe: '', extEm: '',
    mod: '', sub: null, cat: null, subcat: null, seg: '', f: {},
    prio: 'Media', ref: '', resp: o.resp, ap: hoyIso(),
    rec: o.sis?.fechaIngreso?.slice(0, 10) || o.correo?.fechaRecepcion?.slice(0, 10) || hoyIso(),
    partes: [], fechas: [], stg: [], err: {}, porOrigen: {},
  };
}

/** Suma n días hábiles (sin sábados, domingos ni feriados) o calendario a una fecha. */
export function sumarDiasHabiles(base: string, n: number, habiles: boolean, feriados: Set<string>): string {
  const d = pd(base || hoyIso());
  if (!habiles) {
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  let k = 0;
  while (k < n) {
    d.setDate(d.getDate() + 1);
    const w = d.getDay();
    if (w !== 0 && w !== 6 && !feriados.has(iso(d))) {
      k++;
    }
  }
  return iso(d);
}

const EEASA = /EEASA|Empresa Eléctrica Ambato/i;

/** Estado y reglas del asistente «Crear o vincular expediente» (la vista solo dibuja). */
export class ModeloAsistente {
  readonly w = signal<EstadoW>(estadoInicial({ resp: null }));
  /** Código provisional del proceso elegido. */
  readonly codigo = signal('');
  /** Remitente nuevo («Otro (escribir)…»): solo entonces se escribe el correo. */
  readonly remitenteNuevo = computed(() => {
    const v = this.w().extDe.trim();
    return !!v && !this.cat.lista('remitentes').includes(v);
  });

  readonly proceso = computed(() => this.cat.proceso(this.w().mod));
  readonly grupo = computed(() => this.cat.grupo(this.w().sub));
  readonly subproceso = computed(() => this.cat.subproceso(this.w().cat));
  readonly formulario = computed(() => camposDe(this.cat, this.w().mod, this.w().sub));
  readonly campos = computed<CampoW[]>(() => this.formulario().campos);
  /** «Número de causa» del formulario (si lo trae, no se repite el campo general). */
  readonly campoCausa = computed(() => this.campos().find(esCausa));
  readonly etiquetaSeg = computed(() => etiquetaSeguimiento(this.subproceso()?.seguimientoTipo));
  /** Crear desde sissol: la clasificación se habilita al elegir el trámite. Desde un documento externo, de inmediato. */
  readonly clasifOk = computed(() => (this.w().origin === 'A' ? !!this.w().sis : true));
  /** Lo que falta de la clasificación: categoría específica y seguimiento (si el subproceso los tiene). */
  readonly clasifReq = computed<[string, string][]>(() => {
    const w = this.w();
    const r: [string, string][] = [];
    if (!w.mod || w.sub == null || w.cat == null) {
      return r;
    }
    const sp = this.subproceso();
    if (sp && sp.categorias.filter(c => c.activo).length && w.subcat == null) {
      r.push(['subcat', 'categoría específica']);
    }
    const et = this.etiquetaSeg();
    if (et && !w.seg) {
      r.push(['seg', et.toLowerCase()]);
    }
    return r;
  });
  readonly paso1Ok = computed(() => {
    const w = this.w();
    return (w.origin !== 'A' || !!w.sis) && !!w.mod && w.sub != null && w.cat != null && !this.clasifReq().length;
  });
  readonly causa = computed(() => {
    const cf = this.campoCausa();
    return cf ? String(this.w().f[cf.k] || '').trim() : this.w().ref.trim();
  });
  /** El asunto no se digita: el del trámite, el del documento externo o la clasificación y la contraparte. */
  readonly asunto = computed(() => {
    const w = this.w();
    if (w.sis) return w.sis.asunto || '';
    if (w.correo) return w.correo.asunto;
    const cp = w.partes.find(p => p.nombre && !EEASA.test(p.nombre));
    const base = this.cat.categoria(w.subcat)?.nombre || this.subproceso()?.nombre || this.proceso()?.nombre || 'Expediente';
    return [base, cp ? cp.nombre : this.causa() ? 'Causa ' + this.causa() : ''].filter(Boolean).join(' · ');
  });
  readonly feriados = computed(() => new Set((this.cat.datos()?.feriados ?? []).map(f => f.fecha)));

  /** El Nº de oficio ya usado por otro documento externo (lo responde el API). */
  readonly ofiDuplicado = signal<string | null>(null);

  /** Adjuntos del trámite sissol elegido (se leen de sissol). */
  readonly adjSissol = signal<{ emtrId: number; l: DocumentoSissol[] } | null>(null);
  /** Adjuntos que ya trae el origen (sissol o documento externo), cada uno con su visor. */
  readonly adjuntosOrigen = computed<AdjuntoOrigen[]>(() => {
    const w = this.w();
    const ver = (nombre: string, cargar: () => Promise<Blob>) => () => this.dialogos.abrir(VisorVentana, { nombre, cargar }, { pestana: nombre, icono: 'eye' });
    if (w.sis) {
      const a = this.adjSissol();
      return (a && a.emtrId === w.sis.emtrId ? a.l : []).map(d => ({ n: d.nombre, o: 'sissol', bytes: d.bytes, ver: ver(d.nombre, () => this.sissol.documento(d.emtrId, d.etadId)) }));
    }
    const c = w.correo;
    return c ? c.adjuntos.map(d => ({ n: d.nombre, o: 'Documento externo', bytes: d.bytes, ver: ver(d.nombre, () => this.externos.adjunto(c.codigo, d.id)) })) : [];
  });
  /** Paso 6 · todos los documentos que tendrá el expediente (los del origen y los cargados). */
  readonly docsRevision = computed<AdjuntoOrigen[]>(() => [
    ...this.adjuntosOrigen(),
    ...this.w().stg.map(a => ({ n: a.file.name, o: 'Cargado', bytes: a.file.size, ver: () => verArchivoLocal(this.dialogos, a.file) })),
  ]);

  constructor(
    readonly cat: CatalogoServicio,
    private readonly dialogos: Dialogos,
    private readonly sissol: SissolApi,
    private readonly externos: ExternosApi,
  ) {}

  /** Lee de sissol los adjuntos del trámite elegido (una vez por trámite). */
  cargarAdjuntos(): void {
    const s = this.w().sis;
    if (!s || this.adjSissol()?.emtrId === s.emtrId) {
      return;
    }
    this.adjSissol.set({ emtrId: s.emtrId, l: [] });
    this.sissol.ficha(s.emtrId).then(
      f => {
        if (this.w().sis?.emtrId === s.emtrId) {
          this.adjSissol.set({ emtrId: s.emtrId, l: f.adjuntos });
        }
      },
      () => undefined,
    );
  }

  /** Cambia un dato (y limpia lo que depende de él). */
  set<K extends keyof EstadoW>(k: K, v: EstadoW[K]): void {
    this.w.update(x => {
      const n: EstadoW = { ...x, [k]: v, err: { ...x.err } };
      if (k === 'sub') Object.assign(n, { cat: null, subcat: null, seg: '' });
      if (k === 'cat') Object.assign(n, { subcat: null, seg: '' });
      delete n.err[k as string];
      return n;
    });
  }

  /** Cambia varios datos a la vez. */
  cambiar(p: Partial<EstadoW>): void {
    this.w.update(x => ({ ...x, ...p }));
  }

  campo(k: string, v: string): void {
    this.w.update(x => {
      const err = { ...x.err };
      delete err['f_' + k];
      return { ...x, f: { ...x.f, [k]: v }, err };
    });
  }

  limpiarClasificacion(): Partial<EstadoW> {
    return { mod: '', sub: null, cat: null, subcat: null, seg: '', f: {}, max: 0 };
  }

  elegirProceso(id: string): void {
    const w = this.w();
    if (w.mod !== id) {
      this.cambiar({ mod: id, sub: null, cat: null, subcat: null, seg: '', f: {} });
    }
    this.quitarError('mod');
  }

  quitarError(k: string): void {
    if (this.w().err[k]) {
      this.w.update(x => {
        const err = { ...x.err };
        delete err[k];
        return { ...x, err };
      });
    }
  }

  /** Cambiar entre «Desde un trámite de sissol» y «Desde un documento externo» sin perder lo de cada uno. */
  cambiarOrigen(v: Origen): void {
    const w = this.w();
    if (w.origin === v) {
      return;
    }
    const guardado = Object.fromEntries(DEL_ORIGEN.map(k => [k, w[k]])) as Partial<EstadoW>;
    const otro = w.porOrigen[v] ?? { sis: null, sisQ: '', correo: null, rec: hoyIso(), ...this.limpiarClasificacion() };
    this.w.set({ ...w, ...otro, origin: v, err: {}, porOrigen: { ...w.porOrigen, [w.origin]: guardado } });
  }

  // ------------------------------------------------------------------ partes y plazos

  agregarParte(): void {
    this.w.update(x => ({ ...x, partes: [...x.partes, { rol: x.partes.length ? 'Actor' : 'Demandada', nombre: '', identificacion: '', patrocinio: '' }] }));
  }

  parte(i: number, k: keyof Parte, v: string): void {
    this.w.update(x => {
      const err = { ...x.err };
      delete err[(k === 'nombre' ? 'pn' : k === 'identificacion' ? 'pi' : 'pp') + i];
      return { ...x, partes: x.partes.map((p, j) => (j === i ? { ...p, [k]: v } : p)), err };
    });
  }

  quitarParte(i: number): void {
    this.w.update(x => ({ ...x, partes: x.partes.filter((_, j) => j !== i), err: {} }));
  }

  agregarPlazo(): void {
    this.w.update(x => ({ ...x, fechas: [...x.fechas, { tipo: 'Entrega de escrito', t: '', d: '', h: '', comp: COMPUTOS[0], n: 0, tc: 'hab' }] }));
  }

  plazo(i: number, p: Partial<Plazo>): void {
    this.w.update(x => {
      const err = { ...x.err };
      if (p.d) delete err['fe' + i];
      return { ...x, fechas: x.fechas.map((f, j) => (j === i ? { ...f, ...p } : f)), err };
    });
  }

  quitarPlazo(i: number): void {
    this.w.update(x => ({ ...x, fechas: x.fechas.filter((_, j) => j !== i), err: {} }));
  }

  /** «Calcular fecha límite sumando N días» desde la recepción. */
  calcular(i: number, n: number, tc?: 'hab' | 'cal'): void {
    const w = this.w();
    const f = w.fechas[i];
    const t = tc ?? f.tc;
    if (!n) {
      this.plazo(i, { tc: t });
      return;
    }
    this.plazo(i, { n, tc: t, d: sumarDiasHabiles(w.rec || w.ap, n, t !== 'cal', this.feriados()), comp: t === 'cal' ? 'Días calendario' : 'Días hábiles' });
  }

  // ------------------------------------------------------------------ validación

  /** Valida un paso y marca sus campos con error. */
  validar(paso: number): boolean {
    const w = this.w();
    const err: Record<string, boolean> = {};
    const st = PASOS[paso][0];
    if (st === 'origen') {
      if (w.origin === 'A' && !w.sis) err['sis'] = true;
      if (!w.mod) err['mod'] = true;
      if (w.mod && w.sub == null) err['sub'] = true;
      if (w.sub != null && w.cat == null) err['cat'] = true;
      this.clasifReq().forEach(r => (err[r[0]] = true));
    }
    if (st === 'datos') {
      if (w.origin === 'B' && !w.correo && !w.extDe.trim()) err['extDe'] = true;
      if (w.origin === 'B' && !w.correo && (!w.extOfi.trim() || this.ofiDuplicado())) err['extOfi'] = true;
      if (w.origin === 'B' && !w.correo && w.extEm.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(w.extEm.trim())) err['extEm'] = true;
      if (!this.campoCausa() && soloInvalido('ref', w.ref)) err['ref'] = true;
      this.campos().filter(f => campoInvalido(f, w.f[f.k])).forEach(f => (err['f_' + f.k] = true));
    }
    if (st === 'partes') {
      const nombres = this.cat.lista('partes');
      const patroc = this.cat.lista('patrocinio');
      w.partes.forEach((p, i) => {
        if (!nombres.includes(p.nombre) && soloInvalido('alpha', p.nombre)) err['pn' + i] = true;
        if (soloInvalido('id', p.identificacion)) err['pi' + i] = true;
        if (!patroc.includes(p.patrocinio) && soloInvalido('alpha', p.patrocinio)) err['pp' + i] = true;
      });
    }
    if (st === 'plazos') {
      if (!w.resp) err['resp'] = true;
      w.fechas.forEach((f, i) => {
        if (!f.d) err['fe' + i] = true;
      });
    }
    this.w.update(x => ({ ...x, err }));
    return !Object.keys(err).length;
  }

  /** Lo que falta para crear: [paso, texto]. */
  readonly faltan = computed<[number, string][]>(() => {
    const w = this.w();
    const m: [number, string][] = [];
    if (w.origin === 'A' && !w.sis) m.push([0, 'Origen: seleccione el trámite sissol']);
    if (w.origin === 'B' && !w.correo && !w.extOfi.trim()) m.push([1, 'Datos: Nº de oficio del documento externo']);
    if (w.origin === 'B' && !w.correo && w.extOfi.trim() && this.ofiDuplicado()) m.push([1, 'Datos: ese Nº de oficio ya existe']);
    if (w.origin === 'B' && !w.correo && !w.extDe.trim()) m.push([1, 'Datos: remitente o entidad externa']);
    if (!w.mod) m.push([0, 'Clasificación: módulo jurídico']);
    if (w.mod && w.sub == null) m.push([0, 'Clasificación: grupo']);
    if (w.sub != null && w.cat == null) m.push([0, 'Clasificación: subproceso']);
    this.clasifReq().forEach(r => m.push([0, 'Clasificación: ' + r[1]]));
    this.campos().filter(f => campoInvalido(f, w.f[f.k])).forEach(f => m.push([1, 'Datos: ' + f.l]));
    if (!this.campoCausa() && soloInvalido('ref', w.ref)) m.push([1, 'Datos: Nº de causa o referencia con caracteres no válidos']);
    w.partes.forEach((p, i) => {
      if (soloInvalido('alpha', p.nombre) && !this.cat.lista('partes').includes(p.nombre)) m.push([2, `Parte ${i + 1}: el nombre solo admite letras`]);
      if (soloInvalido('id', p.identificacion)) m.push([2, `Parte ${i + 1}: identificación de 10 o 13 dígitos`]);
      if (soloInvalido('alpha', p.patrocinio) && !this.cat.lista('patrocinio').includes(p.patrocinio)) m.push([2, `Parte ${i + 1}: el patrocinio solo admite letras`]);
    });
    if (!w.resp) m.push([3, 'Responsable del expediente']);
    w.fechas.forEach((f, i) => {
      if (!f.d) m.push([3, `Plazo ${i + 1}: fecha límite`]);
    });
    return m;
  });

  /** Datos que se envían al API para crear el expediente. */
  solicitud(): CrearExpediente {
    const w = this.w();
    const cf = this.campoCausa();
    const datos: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(w.f)) {
      if (String(v ?? '').trim()) datos[k] = String(v).trim();
    }
    return {
      origen: w.origin === 'A' ? 'SIS' : 'EXT',
      emtrId: w.origin === 'A' ? w.sis?.emtrId : undefined,
      externoCodigo: w.origin === 'B' && w.correo ? w.correo.codigo : undefined,
      externo: w.origin === 'B' && !w.correo
        ? { numOficio: w.extOfi.trim(), remitente: w.extDe.trim(), correoRemitente: w.extEm.trim() || undefined, fechaRecepcion: (w.rec || hoyIso()) + 'T00:00:00' }
        : undefined,
      procesoId: w.mod,
      grupoId: w.sub!,
      subprocesoId: w.cat!,
      categoriaId: w.subcat ?? undefined,
      seguimiento: w.seg || undefined,
      numCausa: cf ? undefined : w.ref.trim() || undefined,
      datos,
      partes: w.partes.filter(p => p.nombre.trim()).map(p => ({ rol: p.rol, nombre: p.nombre.trim(), identificacion: p.identificacion.trim() || undefined, patrocinio: p.patrocinio.trim() || undefined })),
      responsableId: w.resp!,
      prioridad: w.prio,
      fechaApertura: w.ap || undefined,
      plazos: w.fechas.filter(f => f.d).sort((a, b) => a.d.localeCompare(b.d)).map(f => ({
        tipo: f.tipo, descripcion: f.t || f.tipo, fechaLimite: f.d, hora: f.h || undefined, computo: f.comp + (f.n ? ` (${f.n})` : ''), responsableId: w.resp!, recordatorios: null,
      })),
      tiposArchivo: w.stg.map(a => a.tipo),
    };
  }
}
