import { Component, computed, inject, input, output } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExternoDto, Proceso, TramiteFila } from '../../nucleo/api/modelos';
import { fd } from '../../nucleo/formato/formato';
import { Icono } from '../../nucleo/ui/icono';

/** Un dato de la fila (rótulo arriba, valor abajo, recortado con su texto completo al pasar el ratón). */
@Component({
  selector: 'div[spWzIt]',
  host: { '[class]': "'wz-si ' + cls()" },
  template: `<div class="k">{{ k() }}</div><div class="v" [title]="v()">{{ v() }}</div>`,
})
export class WzIt {
  readonly k = input.required<string>();
  readonly v = input.required<string>();
  readonly cls = input('');
}

const hora = (s?: string | null) => (s && s.length > 15 ? s.slice(11, 16) : '');

/**
 * Trámite sissol en una sola fila (el elemento es la propia fila), sin tabla; el ojo abre la vista previa.
 * pick = encontrado en la búsqueda (clic = usarlo); cambiable = «Cambiar de trámite» (paso 1, ya elegido).
 */
@Component({
  selector: 'div[spFilaTramite]',
  imports: [WzIt, Icono],
  host: {
    class: 'pnl wz-sisrow', '[class.p1]': 'p1()', '[class.pick]': 'pick()', '[attr.tabindex]': 'pick() ? 0 : null',
    '[attr.title]': "pick() ? 'Clic para usar este trámite' : null", '(click)': 'pick() && usar.emit()', '(keydown.enter)': 'pick() && usar.emit()',
  },
  template: `
    @let x = t();
    <div spWzIt k="Trámite" [v]="x.numeroTramite" cls="mono b"></div>
    <div spWzIt k="Fecha" [v]="fecha()"></div>
    <div spWzIt k="N. Oficio" [v]="x.numeroOficio || '—'" cls="mono ofi"></div>
    <div spWzIt k="Asunto" [v]="x.asunto || ''" cls="grow"></div>
    <div spWzIt k="Solicitante · Nombre" [v]="x.solicitante || '—'" cls="sol"></div>
    <div spWzIt k="Adjuntos" [v]="'' + x.numAdjuntos"></div>
    <div class="wz-sa">
      <button type="button" class="btn sm icon ghost" title="Vista previa: datos y documentos del trámite" aria-label="Vista previa: datos y documentos del trámite"
              (click)="$event.stopPropagation(); ver.emit()"><svg spIc="eye"></svg></button>
      @if (cambiable()) {
        <button type="button" class="btn sm icon ghost" title="Cambiar de trámite" aria-label="Cambiar de trámite" (click)="cambiar.emit()"><svg spIc="undo"></svg></button>
      }
    </div>
  `,
})
export class FilaTramite {
  readonly t = input.required<TramiteFila>();
  readonly p1 = input(false);
  readonly pick = input(false);
  readonly cambiable = input(false);
  readonly ver = output<void>();
  readonly cambiar = output<void>();
  readonly usar = output<void>();
  protected readonly fecha = computed(() => `${fd(this.t().fechaIngreso)} ${hora(this.t().fechaIngreso)}`);
}

/** Documento externo ya registrado, en una sola fila (el elemento es la propia fila). */
@Component({
  selector: 'div[spFilaExterno]',
  imports: [WzIt, Icono],
  host: { class: 'pnl wz-sisrow' },
  template: `
    @let c = d();
    <div spWzIt k="Nº de oficio" [v]="c.numOficio || '—'" cls="mono b ofi"></div>
    <div spWzIt k="Fecha de recepción" [v]="fecha()"></div>
    <div spWzIt k="Remitente" [v]="c.remitente" cls="sol"></div>
    <div spWzIt k="Asunto" [v]="c.asunto" cls="grow"></div>
    <div spWzIt k="Adjuntos" [v]="'' + c.adjuntos.length"></div>
    <div class="wz-sa">
      <button type="button" class="btn sm icon ghost" title="Vista previa del documento y sus adjuntos" aria-label="Vista previa del documento y sus adjuntos" (click)="ver.emit()"><svg spIc="eye"></svg></button>
      @if (quitable()) {
        <button type="button" class="btn sm icon ghost" title="Quitar este documento" aria-label="Quitar este documento" (click)="quitar.emit()"><svg spIc="undo"></svg></button>
      }
    </div>
  `,
})
export class FilaExterno {
  readonly d = input.required<ExternoDto>();
  readonly quitable = input(false);
  readonly ver = output<void>();
  readonly quitar = output<void>();
  protected readonly fecha = computed(() => `${fd(this.d().fechaRecepcion)} ${hora(this.d().fechaRecepcion)}`);
}

/** Clasificación elegida en el paso 1 (pasos 2 a 5, siempre arriba), en una sola fila. */
@Component({
  selector: 'div[spFilaClasificacion]',
  imports: [WzIt, Icono],
  host: { class: 'pnl wz-sisrow wz-clas' },
  template: `
    @if (p(); as p) {
      <span class="icn" [style.background]="(p.color || '#20315F') + '1A'" [style.color]="p.color || '#20315F'"><svg [spIc]="p.icono || 'folder'"></svg></span>
      <div spWzIt k="Proceso jurídico" [v]="p.numero + ' · ' + p.nombre" cls="proc"></div>
      @for (x of datos(); track x[0]) { <div spWzIt [k]="x[0]" [v]="x[1]" cls="grow"></div> }
    }
  `,
})
export class FilaClasificacion {
  private readonly cat = inject(CatalogoServicio);
  readonly proceso = input<string>('');
  readonly grupo = input<number | null>(null);
  readonly subproceso = input<number | null>(null);
  readonly categoria = input<number | null>(null);
  readonly seguimiento = input('');
  protected readonly p = computed<Proceso | undefined>(() => this.cat.proceso(this.proceso()));
  protected readonly datos = computed(() => textosClasificacion(this.cat, this.proceso(), this.grupo(), this.subproceso(), this.categoria(), this.seguimiento()));
}

/** Rótulo del «seguimiento» que se elige (solo estos tipos se eligen en la clasificación). */
const SEG_SELECCIONABLE: Record<string, string> = { Causales: 'Causal', 'Etapas de seguimiento': 'Etapa de seguimiento', 'Estados de seguimiento': 'Estado de seguimiento' };

export function etiquetaSeguimiento(tipo?: string | null): string | null {
  return (tipo && SEG_SELECCIONABLE[tipo]) || null;
}

/** «1.1.1» de una categoría (posición dentro de su subproceso). */
export function codigoCategoria(cat: CatalogoServicio, subproceso?: number | null, categoria?: number | null): string {
  const s = cat.subproceso(subproceso);
  const i = s ? s.categorias.findIndex(c => c.id === categoria) : -1;
  return s && i >= 0 ? `${s.codigo}.${i + 1}` : '';
}

/** [rótulo, valor] de Grupo, Subproceso, Categoría específica y seguimiento. */
export function textosClasificacion(cat: CatalogoServicio, _p: string, g: number | null, s: number | null, c: number | null, seg: string): [string, string][] {
  const out: [string, string][] = [];
  const gr = cat.grupo(g);
  if (gr) out.push(['Grupo', `${gr.codigo}. ${gr.nombre}`]);
  const sp = cat.subproceso(s);
  if (sp) out.push(['Subproceso', `${sp.codigo}. ${sp.nombre}`]);
  const ca = cat.categoria(c);
  if (ca) out.push(['Categoría específica', `${codigoCategoria(cat, s, c)}. ${ca.nombre}`]);
  const et = etiquetaSeguimiento(sp?.seguimientoTipo);
  if (seg && et) out.push([et, seg]);
  return out;
}
