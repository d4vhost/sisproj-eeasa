import { Injectable, computed, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ActividadDto, ActualizarExpediente, ExpedienteDetalle } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { dd } from '../../nucleo/formato/formato';
import { CampoW, camposDe, campoInvalido, esCausa, valorCampo } from '../../nucleo/formularios/campos';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { VisorVentana } from '../../nucleo/ui/visor';
import { VistaTramite } from '../sissol/vista-tramite';
import { soloInvalido } from '../../nucleo/ui/solo';
import { etiquetaSeguimiento } from '../nuevo/filas';

export type Pestana = 'resumen' | 'datos' | 'docs' | 'actuaciones' | 'historial' | 'resolucion';

/** [clave, rótulo, ícono, ayuda] — 6 pestañas (2026-12-03). */
export const PESTANAS: [Pestana, string, string, string][] = [
  ['resumen', 'Resumen', 'rows', 'Resumen del expediente · solo lectura'],
  ['datos', 'Datos y partes', 'form', 'Datos generales, clasificación, campos específicos, partes y expedientes relacionados'],
  ['docs', 'Documentos adjuntos', 'file', 'Trámites sissol vinculados y documentos externos'],
  ['actuaciones', 'Actuaciones y plazos', 'gavel', 'Plazos, actividades y actuaciones jurídicas'],
  ['historial', 'Historial', 'history', 'Historial y trazabilidad'],
  ['resolucion', 'Resolución y archivo', 'archive', 'Resolución y archivo del expediente'],
];

/** Enlaces viejos (?tab=plazos, ?tab=sis…). */
export const ALIAS: Record<string, Pestana> = { sis: 'docs', plazos: 'actuaciones', partes: 'datos', relacionados: 'datos' };

/** Lo que se edita en «Datos y partes» (queda como borrador hasta «Guardar cambios»). */
export interface FormDatos {
  estado: string;
  prioridad: string;
  etapa: number;
  causa: string;
  responsableId: number | null;
  apertura: string;
  grupoId: number | null;
  subprocesoId: number | null;
  categoriaId: number | null;
  seguimiento: string;
  datos: Record<string, string>;
  antecedentes: string;
  motivo: string;
}

const SECCIONES: [string, (keyof FormDatos)[]][] = [
  ['Datos generales', ['estado', 'prioridad', 'etapa', 'causa', 'responsableId', 'apertura']],
  ['Clasificación', ['grupoId', 'subprocesoId', 'categoriaId', 'seguimiento']],
  ['Datos específicos', ['datos']],
  ['Antecedentes', ['antecedentes']],
];

const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const texto = (v: unknown) => (v == null ? '' : Array.isArray(v) ? v.join(', ') : String(v));

/** Situación de una actividad para las listas: cumplida, vencida, próxima (≤ 3 días) o pendiente. */
export function situacion(a: ActividadDto): 'cumplida' | 'vencida' | 'proxima' | 'pendiente' {
  if (a.estado === 'CUMPLIDA') return 'cumplida';
  const n = dd(a.fechaLimite);
  return n < 0 ? 'vencida' : n <= 3 ? 'proxima' : 'pendiente';
}

/** El expediente abierto: sus datos, la pestaña y el borrador de «Datos y partes» (uno por ventana). */
@Injectable()
export class ExpedienteCtx {
  private readonly api = inject(ExpedientesApi);
  private readonly cat = inject(CatalogoServicio);
  private readonly avisos = inject(Avisos);
  private readonly cont = inject(Contadores);
  private readonly dialogos = inject(Dialogos);

  readonly codigo = signal('');
  readonly det = signal<ExpedienteDetalle | null>(null);
  readonly error = signal('');
  readonly pestana = signal<Pestana>('resumen');
  /** Para resaltar una actividad recién programada (?hl=). */
  readonly resaltar = signal<number | null>(null);

  readonly e = computed(() => this.det()?.resumen);
  readonly puede = computed(() => !!this.det()?.editable);
  readonly archivado = computed(() => this.e()?.estado === 'Archivado');
  /** Se puede editar y no está archivado. */
  readonly activo = computed(() => this.puede() && !this.archivado());
  readonly proceso = computed(() => this.cat.proceso(this.e()?.procesoId));
  readonly esFis = computed(() => this.e()?.procesoId === 'FIS');
  readonly etapas = computed(() => this.det()?.etapas ?? this.proceso()?.etapas ?? []);
  /** Campos del formulario publicado para el grupo del expediente. */
  readonly campos = computed<CampoW[]>(() => camposDe(this.cat, this.e()?.procesoId, this.e()?.grupoId).campos);
  /** «Número de causa» del formulario (si lo trae, no se repite el campo general). */
  readonly campoCausa = computed(() => this.campos().find(esCausa));
  readonly pendientesAct = computed(() => (this.det()?.actividades ?? []).filter(a => situacion(a) !== 'cumplida'));
  readonly vencidas = computed(() => this.pendientesAct().filter(a => situacion(a) === 'vencida').sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite)));
  /** Documentos que no llegaron con un trámite sissol (cargados a mano o desde un documento externo). */
  readonly externos = computed(() => (this.det()?.documentos ?? []).filter(d => d.origen !== 'SISSOL'));

  /** Abre un documento nombrado en una actuación o evento: el archivo del expediente o, si llegó con un trámite, el trámite. */
  abrirDocumento(nombre: string, referencia?: string | null): void {
    const d = this.det();
    const doc = d?.documentos.find(x => x.nombre === nombre && x.archivoId);
    if (doc?.archivoId) {
      const id = doc.archivoId;
      this.dialogos.abrir(VisorVentana, { nombre, cargar: () => this.api.archivo(this.codigo(), id) }, { pestana: nombre, icono: 'eye' });
      return;
    }
    const t = d?.tramites.find(x => x.numeroTramite === referencia) ?? d?.tramites[0];
    if (t) {
      this.dialogos.abrir(VistaTramite, { emtrId: t.emtrId }, { pestana: 'Trámite ' + t.numeroTramite, icono: 'inbox' });
    } else {
      this.avisos.error('Documento no disponible', nombre);
    }
  }

  // ------------------------------------------------------------------ borrador de «Datos y partes»
  readonly ini = signal<FormDatos | null>(null);
  readonly form = signal<FormDatos | null>(null);
  readonly errores = signal<Record<string, boolean>>({});
  readonly guardando = signal(false);
  /** Secciones con cambios sin guardar (el motivo solo no cuenta). */
  readonly pendientes = computed(() => {
    const a = this.ini();
    const b = this.form();
    if (!a || !b) return [] as string[];
    return SECCIONES.filter(([, ks]) => ks.some(k => !igual(a[k], b[k]))).map(s => s[0]);
  });
  /** Campos del formulario según el grupo elegido en el borrador. */
  readonly camposForm = computed<CampoW[]>(() => camposDe(this.cat, this.e()?.procesoId, this.form()?.grupoId ?? this.e()?.grupoId).campos);
  readonly causaForm = computed(() => this.camposForm().find(esCausa));
  readonly subprocesoForm = computed(() => this.cat.subproceso(this.form()?.subprocesoId));
  readonly etiquetaSeg = computed(() => etiquetaSeguimiento(this.subprocesoForm()?.seguimientoTipo));
  /** En Fiscalía, si la clasificación trae «Etapa» para elegir, esa es la etapa del proceso (no se pide dos veces). */
  readonly etapaEsSeg = computed(() => this.esFis() && !!this.etiquetaSeg());

  async cargar(): Promise<void> {
    const cod = this.codigo();
    if (!cod) return;
    try {
      const d = await this.api.detalle(cod);
      if (cod !== this.codigo()) return;
      this.error.set('');
      this.det.set(d);
      this.mezclar(this.formDe(d));
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }

  /** Después de un cambio: se vuelve a leer el expediente y se actualizan los contadores del menú. */
  async recargar(): Promise<void> {
    this.cont.refrescar();
    await this.cargar();
  }

  private formDe(d: ExpedienteDetalle): FormDatos {
    const r = d.resumen;
    const datos: Record<string, string> = {};
    const cs = camposDe(this.cat, r.procesoId, r.grupoId).campos;
    Object.entries(d.datos ?? {}).forEach(([k, v]) => {
      const c = cs.find(z => z.k === k);
      if (!k.startsWith('_')) datos[k] = c ? valorCampo(c, v) : texto(v);
    });
    const cf = cs.find(esCausa);
    if (cf && !datos[cf.k] && /^\d{5}-\d{4}-\d{5}$/.test(r.numCausa ?? '')) {
      datos[cf.k] = r.numCausa!;
    }
    return {
      estado: r.estado,
      prioridad: r.prioridad,
      etapa: d.etapa ?? 0,
      causa: r.numCausa ?? '',
      responsableId: r.responsableId,
      apertura: r.fechaApertura ?? '',
      grupoId: r.grupoId,
      subprocesoId: r.subprocesoId,
      categoriaId: r.categoriaId ?? null,
      seguimiento: r.seguimiento ?? '',
      datos,
      antecedentes: d.antecedentes ?? '',
      motivo: '',
    };
  }

  /** Al volver a leer: lo que se había cambiado y no se guardó se conserva; lo demás toma lo nuevo. */
  private mezclar(nuevo: FormDatos): void {
    const a = this.ini();
    const b = this.form();
    this.ini.set(nuevo);
    if (!a || !b) {
      this.form.set({ ...nuevo, datos: { ...nuevo.datos } });
      return;
    }
    const m = { ...nuevo, datos: { ...nuevo.datos } } as FormDatos;
    (Object.keys(nuevo) as (keyof FormDatos)[]).forEach(k => {
      if (!igual(a[k], b[k])) (m as unknown as Record<string, unknown>)[k] = b[k];
    });
    this.form.set(m);
  }

  set<K extends keyof FormDatos>(k: K, v: FormDatos[K]): void {
    const f = this.form();
    if (!f) return;
    const n = { ...f, [k]: v };
    // al cambiar el grupo se vuelve a elegir el subproceso; al cambiar el subproceso, la categoría y el seguimiento
    if (k === 'grupoId') Object.assign(n, { subprocesoId: null, categoriaId: null, seguimiento: '' });
    if (k === 'subprocesoId') Object.assign(n, { categoriaId: null, seguimiento: '' });
    this.form.set(n);
    this.quitarError(k === 'subprocesoId' ? 'sub' : k === 'categoriaId' ? 'cat' : k === 'seguimiento' ? 'seg' : k);
  }

  dato(k: string, v: string): void {
    const f = this.form();
    if (!f) return;
    this.form.set({ ...f, datos: { ...f.datos, [k]: v } });
    this.quitarError('f_' + k);
  }

  private quitarError(k: string): void {
    if (this.errores()[k]) {
      const e = { ...this.errores() };
      delete e[k];
      this.errores.set(e);
    }
  }

  descartar(): void {
    const a = this.ini();
    this.form.set(a ? { ...a, datos: { ...a.datos } } : null);
    this.errores.set({});
  }

  /** «Guardar cambios» (el único, al pie de la ventana). Si algo está mal, pasa a «Datos y partes» y lo marca en rojo. */
  async guardar(): Promise<boolean> {
    const f = this.form();
    const d = this.det();
    if (!f || !d || this.guardando()) return false;
    const err: Record<string, boolean> = {};
    const cf = this.causaForm();
    if (!cf && soloInvalido('ref', f.causa)) err['causa'] = true;
    const sp = this.subprocesoForm();
    if (f.subprocesoId == null) err['sub'] = true;
    if (sp && sp.categorias.some(c => c.activo) && f.categoriaId == null) err['cat'] = true;
    if (sp && this.etiquetaSeg() && !f.seguimiento) err['seg'] = true;
    this.camposForm().forEach(c => {
      if (campoInvalido(c, f.datos[c.k])) err['f_' + c.k] = true;
    });
    this.errores.set(err);
    if (Object.keys(err).length) {
      this.pestana.set('datos');
      this.avisos.error('No se guardó', 'Revise los campos marcados en rojo');
      return false;
    }
    const cambios = this.pendientes();
    if (!cambios.length && !f.motivo.trim()) {
      this.avisos.ok('Sin cambios', 'No se modificó ningún dato');
      return true;
    }
    const etapas = this.etapas();
    const etapa = this.etapaEsSeg() && f.seguimiento && etapas.includes(f.seguimiento) ? etapas.indexOf(f.seguimiento) : f.etapa;
    const datos: Record<string, unknown> = {};
    this.camposForm().forEach(c => {
      const v = f.datos[c.k] ?? '';
      datos[c.k] = c.t === 'multi' ? v.split(', ').filter(Boolean) : v;
    });
    const s: ActualizarExpediente = {
      version: d.version,
      estado: f.estado,
      prioridad: f.prioridad,
      etapa,
      numCausa: cf ? f.datos[cf.k] ?? '' : f.causa.trim(),
      responsableId: f.responsableId ?? undefined,
      fechaApertura: f.apertura || undefined,
      grupoId: f.grupoId ?? undefined,
      subprocesoId: f.subprocesoId ?? undefined,
      categoriaId: f.categoriaId ?? undefined,
      seguimiento: f.seguimiento,
      datos,
      antecedentes: f.antecedentes.trim(),
      motivo: f.motivo.trim() || undefined,
    };
    this.guardando.set(true);
    try {
      await this.api.actualizar(this.codigo(), s);
      this.ini.set(null);
      this.form.set(null);
      await this.recargar();
      this.avisos.ok('Cambios guardados', cambios.join(', ').toLowerCase() || 'motivo registrado');
      return true;
    } catch (e) {
      this.avisos.error('No se guardó', mensajeError(e));
      return false;
    } finally {
      this.guardando.set(false);
    }
  }
}
