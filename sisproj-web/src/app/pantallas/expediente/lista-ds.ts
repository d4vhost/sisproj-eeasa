import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { normalizar } from '../../nucleo/formato/formato';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador } from '../../nucleo/ui/presentacion';

/** Celda en dos líneas: el dato y, debajo, su detalle en gris (sin negrilla, recortadas con «…»). */
export interface CeldaDs {
  a: string;
  /** Clase del dato (code, t-bad…) o, con «bdg», se dibuja como etiqueta. */
  ac?: string;
  bdg?: string;
  b?: string;
  /** Ícono en medio del detalle (clip, file…) y lo que va después. */
  bi?: string;
  b2?: string;
  bc?: string;
  t?: string;
}

export interface FilaDs {
  id: number | string;
  celdas: CeldaDs[];
  /** Texto en que se busca. */
  hay: string;
  cls?: string;
  titulo: string;
}

const MIN = 5;
const BAJA = 3;

/**
 * Lista paginada de «Documentos adjuntos» y «Actuaciones y plazos»: buscador arriba, filas por página según el alto de la
 * ventana (5 o las que quepan; en pantallas bajas al menos 3), filas vacías hasta llenar la hoja y el paginador de la SISSOL.
 * Sin botones en las filas: el doble clic abre el detalle.
 */
@Component({
  selector: 'section[spListaDs]',
  imports: [Icono, Paginador],
  host: { class: 'pnl xf-tp ds-pnl' },
  template: `
    <div class="pnl-h">
      <h3><svg [spIc]="icono()"></svg>{{ titulo() }}<span class="n">{{ n() }}</span></h3>
      @if (boton()) { <div class="acts"><button type="button" class="btn sm" [disabled]="botonOff()" (click)="accion.emit()"><svg [spIc]="botonIcono()"></svg>{{ boton() }}</button></div> }
    </div>
    <div class="toolbar">
      <div class="inp-ic" style="flex:1 1 auto;width:auto"><svg spIc="search"></svg>
        <input class="inp" [value]="q()" [placeholder]="ph()" [attr.aria-label]="ph()" autocomplete="off" (input)="buscar($any($event.target).value)" />
      </div>
    </div>
    <div class="ds-lst">
      <div class="tbl-wrap">
        <table [class]="'tbl compact ds-tbl ' + cls()">
          <colgroup>@for (c of columnas(); track $index) { <col [style.width.px]="c[1] || null" /> }</colgroup>
          <thead><tr>@for (c of columnas(); track $index) { <th>{{ c[0] }}</th> }</tr></thead>
          <tbody>
            @for (f of vista(); track f.id) {
              <tr [class]="f.cls || ''" [class.blink]="f.id === resaltar()" [title]="f.titulo" (dblclick)="abrir.emit(f.id)">
                @for (c of f.celdas; track $index) {
                  <td>
                    <div class="ellipsis" [title]="c.t || ''">@if (c.bdg) {<span [class]="'bdg nodot ' + c.bdg">{{ c.a }}</span>} @else if (c.ac) {<span [class]="c.ac">{{ c.a }}</span>} @else { {{ c.a }} }</div>
                    <div class="sub2 ellipsis"><span [class]="c.bc || ''">{{ c.b }}</span>@if (c.bi) {<svg [spIc]="c.bi"></svg>}{{ c.b2 }}</div>
                  </td>
                }
              </tr>
            }
            @if (!lista().length) {
              <tr class="ds-vac">
                <td [attr.colspan]="columnas().length"><div>{{ q().trim() ? 'Ningún registro coincide con «' + q().trim() + '».' : nada() }}</div><div class="sub2"></div></td>
              </tr>
            }
            @for (r of relleno(); track $index) {
              <tr class="ds-fill" aria-hidden="true">
                @for (c of columnas(); track $index) { <td><div></div><div class="sub2"></div></td> }
              </tr>
            }
          </tbody>
        </table>
      </div>
      <sp-paginador [pagina]="pagina()" [tamano]="porPagina()" [total]="lista().length" [que]="plural()" [singular]="singular()" [vacio]="'Sin ' + plural()"
                    (cambiar)="pagina.set($event)" (actualizar)="actualizar.emit()" />
    </div>
  `,
})
export class ListaDs {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly titulo = input('');
  readonly icono = input('file');
  readonly n = input(0);
  readonly boton = input('');
  readonly botonIcono = input('plus');
  readonly botonOff = input(false);
  readonly ph = input('Buscar…');
  readonly nada = input('Sin registros.');
  readonly singular = input('registro');
  readonly plural = input('registros');
  readonly cls = input('');
  readonly columnas = input<[string, number?][]>([]);
  readonly filas = input<FilaDs[]>([]);
  readonly resaltar = input<number | string | null>(null);
  readonly accion = output<void>();
  readonly abrir = output<number | string>();
  readonly actualizar = output<void>();

  protected readonly q = signal('');
  protected readonly pagina = signal(1);
  protected readonly porPagina = signal(MIN);
  protected readonly lista = computed(() => {
    const t = normalizar(this.q());
    return t ? this.filas().filter(f => normalizar(f.hay).includes(t)) : this.filas();
  });
  protected readonly vista = computed(() => {
    const per = this.porPagina();
    const pags = Math.max(1, Math.ceil(this.lista().length / per));
    const p = Math.min(Math.max(1, this.pagina()), pags);
    return this.lista().slice((p - 1) * per, p * per);
  });
  protected readonly relleno = computed(() => Array.from({ length: Math.max(0, this.porPagina() - this.vista().length - (this.lista().length ? 0 : 1)) }));

  constructor() {
    // la actividad recién programada: la lista se abre en la página donde está
    effect(() => {
      const r = this.resaltar();
      if (r == null) return;
      const i = this.lista().findIndex(f => f.id === r);
      if (i >= 0) untracked(() => this.pagina.set(Math.floor(i / this.porPagina()) + 1));
    });
    const ro = new ResizeObserver(() => this.ajustar());
    ro.observe(this.el);
    inject(DestroyRef).onDestroy(() => ro.disconnect());
    afterRenderEffect(() => {
      this.vista();
      this.ajustar();
    });
  }

  protected buscar(v: string): void {
    this.q.set(v);
    this.pagina.set(1);
  }

  /** Filas por página: las que caben completas; todas se estiran un poco para llenar el recuadro hasta el paginador. */
  private ajustar(): void {
    const w = this.el.querySelector<HTMLElement>('.tbl-wrap');
    const th = this.el.querySelector<HTMLElement>('thead');
    const filas = Array.from(this.el.querySelectorAll<HTMLElement>('tbody>tr'));
    if (!w || !th || !filas.length) return;
    filas.forEach(r => (r.style.height = ''));
    const nat = Math.max(...filas.map(r => r.offsetHeight));
    const alto = w.clientHeight - th.offsetHeight;
    if (!nat || alto <= 0) return;
    const n = Math.max(BAJA, Math.floor(alto / nat));
    if (n !== this.porPagina()) {
      const primero = (this.pagina() - 1) * this.porPagina();
      this.porPagina.set(n);
      this.pagina.set(Math.floor(primero / n) + 1);
      return;
    }
    const h = n * nat <= alto ? Math.floor(alto / n) : 0;
    filas.forEach(r => (r.style.height = h ? h + 'px' : ''));
  }
}
