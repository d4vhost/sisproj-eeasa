import { Component, computed, inject, input, model } from '@angular/core';
import { CatalogoServicio } from '../api/catalogo';
import { CampoFormulario } from '../api/modelos';
import { SelOtro } from '../ui/sel-otro';
import { Solo, soloInvalido } from '../ui/solo';
import { Icono } from '../ui/icono';
import { usdTx } from '../formato/formato';

/** Campo de un formulario dinámico, listo para dibujar (el mismo formato del prototipo). */
export interface CampoW {
  k: string;
  l: string;
  t: string;
  req: boolean;
  w: string;
  opts: string[];
  lista?: string;
  otro: boolean;
  ph?: string;
  help?: string;
  /** Título de la sección (solo en su primer campo). */
  secT: string;
}

export interface CamposDe {
  campos: CampoW[];
  nombre: string;
  version: number;
}

/** Mensajes de los tipos de dato (sin bloquear: solo se muestran al validar). */
export const MSG_SOLO: Record<string, string> = {
  num: 'Solo se permiten números.',
  id: 'Solo números: cédula (10 dígitos) o RUC (13 dígitos).',
  money: 'Solo números; use coma o punto para los decimales.',
  numg: 'Solo números y guiones.',
  causa: 'Solo números y guiones (00000-0000-00000).',
  alpha: 'Solo se permiten letras (sin números).',
  ref: 'Solo letras, números, guiones, barras y puntos.',
};

/** Campos publicados para una clasificación (formulario del grupo o, si no tiene, el del proceso). */
export function camposDe(cat: CatalogoServicio, proceso?: string | null, grupo?: number | null): CamposDe {
  if (!proceso || grupo == null) {
    return { campos: [], nombre: '', version: 0 };
  }
  const f = cat.formulario(proceso, grupo);
  if (!f?.definicion) {
    return { campos: [], nombre: '', version: 0 };
  }
  const secciones = f.definicion.secciones ?? [{ titulo: '', campos: f.definicion.campos ?? [] }];
  const out: CampoW[] = [];
  for (const s of secciones) {
    let primero = true;
    for (const c of s.campos.filter(x => x['activo'] !== false)) {
      out.push(campoW(cat, c, primero ? s.titulo : ''));
      primero = false;
    }
  }
  return { campos: out, nombre: f.nombre, version: f.version };
}

function campoW(cat: CatalogoServicio, c: CampoFormulario, secT: string): CampoW {
  return {
    k: c.clave,
    l: c.etiqueta,
    t: c.tipo || 'text',
    req: !!c.requerido,
    w: c.ancho || 'c6',
    lista: c.lista,
    opts: c.lista ? cat.lista(c.lista) : c.opciones ?? [],
    otro: c.lista ? cat.permiteOtro(c.lista) : !!c.otro,
    ph: c.ayudaTexto,
    secT,
  };
}

/** «Número de causa» del formulario (si existe, reemplaza al campo general «Nº de causa o referencia»). */
export const esCausa = (f: CampoW) => f.k === 'causa' || f.t === 'causa' || /número de causa/i.test(f.l || '');

/** Cómo se lee el valor de un campo: listas unidas con comas; los montos guardados como número, con separadores («38.420,00»). */
export function valorCampo(f: CampoW, v: unknown): string {
  if (typeof v === 'number' && soloDe(f) === 'money') return usdTx(v) || '0,00';
  return Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v);
}

/** Tipo de dato de un campo (por su tipo o por su rótulo). */
export function soloDe(f: CampoW): string {
  if (f.t === 'money') return 'money';
  if (f.t === 'number') return /d[ií]as|término|plazo|cantidad|número/i.test(f.l) ? 'num' : 'money';
  if (f.t === 'causa') return 'causa';
  if (!f.t || f.t === 'text' || (f.t === 'select' && f.otro)) {
    return /número de causa/i.test(f.l) ? 'causa' : /suministro|cuenta/i.test(f.l) ? 'numg' : /fiscal a cargo|juez|nombre|abogad|patrocin|perito/i.test(f.l) ? 'alpha' : '';
  }
  return '';
}

/** Mensaje de error del campo. */
export function errorDe(f: CampoW): string {
  const s = soloDe(f);
  if (f.t === 'causa' || s === 'causa') return 'Use el formato 00000-0000-00000.';
  return s ? (f.req ? 'Campo obligatorio. ' : '') + MSG_SOLO[s] : 'Campo obligatorio.';
}

/** ¿El valor no sirve? (obligatorio vacío, Nº de causa mal escrito o caracteres no permitidos). */
export function campoInvalido(f: CampoW, v: unknown): boolean {
  const s = String(v ?? '').trim();
  if (f.req && !s) return true;
  if ((f.t === 'causa' || soloDe(f) === 'causa') && s && !/^\d{5}-\d{4}-\d{5}$/.test(s)) return true;
  return s !== 'N/A' && !(f.lista && f.opts.includes(s)) && soloInvalido(soloDe(f), s);
}

/** Ancho del campo en el asistente: hasta 4 por fila (textos largos y opciones múltiples, 2). */
export const anchoAsistente = (f: CampoW) => (['textarea', 'multi', 'file'].includes(f.t) ? 'c6' : 'c3');

/** Un campo dinámico (texto, lista, lista con «Otro», fecha, opciones múltiples, casilla…). La casilla «Sí» lleva el estilo de
 * «.fld>label» del prototipo (allí la etiqueta es hija directa del campo). */
@Component({
  selector: 'sp-campo',
  imports: [SelOtro, Solo, Icono],
  host: { style: 'display:contents' },
  template: `
    @let f = campo();
    @switch (tipo()) {
      @case ('selotro') {
        <sp-sel-otro [ops]="f.opts" [otro]="f.otro" [na]="!f.req" [ph]="f.ph || 'Escriba aquí'" [etiqueta]="f.l" [solo]="solo()" [(valor)]="valor" />
      }
      @case ('select') {
        <select class="sel" [attr.aria-label]="f.l" (change)="valor.set($any($event.target).value)">
          <option value="">Seleccione…</option>
          @for (o of opcionesNa(); track o) { <option [value]="o" [selected]="valor() === o">{{ o }}</option> }
        </select>
      }
      @case ('user') {
        <select class="sel" [attr.aria-label]="f.l" (change)="valor.set($any($event.target).value)">
          <option value="">Seleccione…</option>
          @for (u of cat.activos(); track u.id) { <option [value]="u.nombreCorto" [selected]="valor() === u.nombreCorto">{{ u.nombreCorto }}</option> }
        </select>
      }
      @case ('textarea') { <textarea class="ta" [attr.aria-label]="f.l" [placeholder]="f.ph || ''" [value]="valor()" (input)="valor.set($any($event.target).value)"></textarea> }
      @case ('multi') {
        <div class="row wrap">
          @for (o of f.opts; track o) {
            <label class="chk small"><input type="checkbox" [value]="o" [checked]="marcados().includes(o)" (change)="marcar(o, $any($event.target).checked)" />{{ o }}</label>
          }
        </div>
      }
      @case ('check') { <label class="chk" style="font-size:12px;font-weight:550;color:var(--text-2);display:flex;gap:6px"><input type="checkbox" [checked]="!!valor()" (change)="valor.set($any($event.target).checked ? 'Sí' : '')" /> Sí</label> }
      @case ('file') { <div class="dropzone small" style="padding:10px"><svg spIc="clip"></svg> Adjuntar documento</div> }
      @default {
        <input [class]="'inp' + (f.t === 'causa' ? ' mono' : '')" [type]="f.t === 'date' ? 'date' : f.t === 'datetime' ? 'datetime-local' : 'text'"
               [attr.aria-label]="f.l" [spSolo]="solo()" [value]="valor()" [placeholder]="placeholder()" (input)="valor.set($any($event.target).value)" />
      }
    }
  `,
})
export class CampoDinamico {
  protected readonly cat = inject(CatalogoServicio);
  readonly campo = input.required<CampoW>();
  readonly valor = model('');
  protected readonly solo = computed(() => soloDe(this.campo()));
  protected readonly tipo = computed(() => {
    const f = this.campo();
    return f.t === 'select' && (f.lista || f.otro) ? 'selotro' : f.t;
  });
  protected readonly opcionesNa = computed(() => {
    const f = this.campo();
    return [...f.opts, ...(!f.req && !f.opts.includes('N/A') ? ['N/A'] : [])];
  });
  protected readonly marcados = computed(() => (this.valor() || '').split(', ').filter(Boolean));
  protected readonly placeholder = computed(() => {
    const f = this.campo();
    return f.ph || (f.t === 'causa' ? '00000-0000-00000' : f.t === 'money' ? 'USD 0,00' : '');
  });

  protected marcar(o: string, si: boolean): void {
    const m = this.marcados().filter(x => x !== o);
    if (si) {
      m.push(o);
    }
    this.valor.set(this.campo().opts.filter(x => m.includes(x)).join(', '));
  }
}
