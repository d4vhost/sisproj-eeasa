import { Component, computed, inject, input, output } from '@angular/core';
import { CatalogoServicio } from '../api/catalogo';
import { dd, iniciales, pl } from '../formato/formato';
import { Avisos } from './avisos';
import { Icono } from './icono';

/* Clases de las insignias (las mismas del prototipo). */
const EST: Record<string, string> = { 'En trámite': 'info', Pendiente: 'warn', 'En espera de resolución': 'vio', Suspendido: 'neu', Resuelto: 'ok', Archivado: 'outline' };
const PRIO: Record<string, string> = { Urgente: 'bad', Alta: 'warn', Media: 'neu', Baja: 'outline' };
const SISEC: Record<string, string> = { 'EN TRAMITE': 'info', 'SIN TAREAS PENDIENTES': 'neu', ANULADO: 'bad' };
const VINC: Record<string, string> = { 'Sin vincular': 'warn', Vinculado: 'ok', 'En revisión': 'info', 'No requiere seguimiento': 'neu' };

export const claseEstado = (e?: string | null) => EST[e ?? ''] ?? 'neu';
export const clasePrioridad = (p?: string | null) => PRIO[p ?? ''] ?? 'neu';
export const claseSissol = (e?: string | null) => SISEC[e ?? ''] ?? 'neu';
export const claseVinculacion = (e?: string | null) => VINC[e ?? ''] ?? 'neu';

/** Plazo: «Vencido hace 2 d» · «Vence hoy» · «En 3 días». */
export function vence(s?: string | null): { c: string; t: string } {
  if (!s) {
    return { c: 'none', t: 'Sin plazos' };
  }
  const n = dd(s);
  if (n < 0) {
    return { c: 'bad', t: `Vencido hace ${-n} d` };
  }
  if (n === 0) {
    return { c: 'bad', t: 'Vence hoy' };
  }
  return { c: n <= 3 ? 'warn' : 'ok', t: n <= 3 ? `En ${n} día${n > 1 ? 's' : ''}` : `En ${n} días` };
}

/** Avatar con las iniciales y el color de la persona. */
@Component({
  selector: 'span[spAv]',
  host: { class: 'av', '[style.background]': 'color()', '[title]': 'nombre()' },
  template: `@if (u()) { {{ ini() }} } @else { <svg spIc="bolt"></svg> }`,
  imports: [Icono],
})
export class Avatar {
  private readonly cat = inject(CatalogoServicio);
  readonly spAv = input<number | null | undefined>(null);
  protected readonly u = computed(() => this.cat.usuario(this.spAv()));
  protected readonly color = computed(() => this.u()?.color || '#666666');
  protected readonly nombre = computed(() => this.u()?.nombre ?? 'sissol (automático)');
  protected readonly ini = computed(() => iniciales(this.u()?.nombreCorto));
}

/** Persona: avatar y nombre corto. Sin id = «sissol (automático)». */
@Component({
  selector: 'span[spWho]',
  imports: [Avatar],
  host: { class: 'who' },
  template: `<span [spAv]="spWho()" [class]="'av ' + tam()"></span><span class="n">{{ nombre() }}</span>`,
})
export class Who {
  private readonly cat = inject(CatalogoServicio);
  readonly spWho = input<number | null | undefined>(null);
  readonly tam = input('sm');
  protected readonly nombre = computed(() => (this.spWho() ? this.cat.nombreCorto(this.spWho()) : 'sissol (automático)'));
}

/** Estado vacío. */
@Component({
  selector: 'sp-vacio',
  imports: [Icono],
  template: `<div class="empty"><div class="ei"><svg [spIc]="icono()"></svg></div><h4>{{ titulo() }}</h4>@if (texto()) {<p>{{ texto() }}</p>}<ng-content /></div>`,
})
export class Vacio {
  readonly icono = input('search');
  readonly titulo = input('Sin resultados');
  readonly texto = input('');
}

/** Paginador de la SISSOL (ExtJS): primera, anterior, «Página n de N», siguiente, última, actualizar. */
@Component({
  selector: 'sp-paginador',
  host: { class: 'pager xpager' },
  template: `
    <div class="xpg">
      <button type="button" class="xb f" [disabled]="pagina() <= 1" title="Primera página" (click)="ir(1)"></button>
      <button type="button" class="xb p" [disabled]="pagina() <= 1" title="Página anterior" (click)="ir(pagina() - 1)"></button>
      <i class="xs"></i><span>Página</span>
      <input class="xin" [value]="pagina()" inputmode="numeric" aria-label="Página" (keydown.enter)="escrita($event)" (input)="soloNumeros($event)" />
      <span>de {{ paginas() }}</span><i class="xs"></i>
      <button type="button" class="xb n" [disabled]="pagina() >= paginas()" title="Página siguiente" (click)="ir(pagina() + 1)"></button>
      <button type="button" class="xb l" [disabled]="pagina() >= paginas()" title="Última página" (click)="ir(paginas())"></button>
      <i class="xs"></i>
      <button type="button" class="xb r" title="Actualizar" (click)="actualizar.emit()"></button>
    </div>
    <span>{{ texto() }}</span>
  `,
})
export class Paginador {
  readonly pagina = input(1);
  readonly tamano = input(10);
  readonly total = input(0);
  readonly que = input('registros');
  readonly singular = input('');
  readonly vacio = input('');
  readonly cambiar = output<number>();
  readonly actualizar = output<void>();
  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / Math.max(1, this.tamano()))));
  protected readonly texto = computed(() => {
    const n = this.total();
    if (!n) {
      return this.vacio() || `Sin ${this.que()}`;
    }
    const p = this.pagina();
    const t = this.tamano();
    const que = n === 1 && this.singular() ? this.singular() : this.que();
    return `Mostrando ${(p - 1) * t + 1}–${Math.min(p * t, n)} de ${n} ${que}`;
  });

  protected ir(p: number): void {
    const x = Math.min(this.paginas(), Math.max(1, p));
    if (x !== this.pagina()) {
      this.cambiar.emit(x);
    }
  }

  protected escrita(e: Event): void {
    e.preventDefault();
    this.ir(Number((e.target as HTMLInputElement).value) || 1);
  }

  protected soloNumeros(e: Event): void {
    const i = e.target as HTMLInputElement;
    i.value = i.value.replace(/\D/g, '');
  }
}

/** «3 días» */
export { pl };

/** Botón pequeño para copiar un número junto al dato (Nº de trámite, N. Oficio…). */
@Component({
  selector: 'button[spCopiar]',
  imports: [Icono],
  host: { type: 'button', class: 'cpb', '[title]': "'Copiar ' + etiqueta()", '[attr.aria-label]': "'Copiar ' + etiqueta()", '(click)': 'copiar($event)' },
  template: `<svg spIc="copy"></svg>`,
})
export class Copiar {
  private readonly avisos = inject(Avisos);
  readonly spCopiar = input<string | null | undefined>('');
  readonly etiqueta = input('Número');

  protected copiar(e: Event): void {
    e.stopPropagation();
    const t = String(this.spCopiar() ?? '');
    void navigator.clipboard?.writeText(t).catch(() => undefined);
    this.avisos.ok(`${this.etiqueta()} copiado`, t);
  }
}

/** Plazo con su punto de color: «Vencido hace 2 d», «Vence hoy», «En 3 días». */
@Component({
  selector: 'span[spVenc]',
  host: { '[class]': "'venc ' + v().c" },
  template: `@if (v().c !== 'none') { <i class="d"></i> }{{ v().t }}`,
})
export class Venc {
  readonly spVenc = input<string | null | undefined>(null);
  protected readonly v = computed(() => vence(this.spVenc()));
}
