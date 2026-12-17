import { Component, ElementRef, computed, inject, input, model, output, signal } from '@angular/core';
import { CatalogoServicio } from '../api/catalogo';
import { Solo } from './solo';

const OTRO = '__otro';

/**
 * Selector de una lista administrable con «Otro (escribir)…» (selOtro del prototipo): el valor vive en el campo de texto,
 * oculto mientras se elige de la lista. Sin «otro», un valor que no está en la lista se muestra igual como opción elegida.
 * Al elegir, avisa el dato extra del elemento (correo del remitente, identificación de la parte) para completar otro campo.
 */
@Component({
  selector: 'sp-sel-otro',
  imports: [Solo],
  host: { class: 'so', style: 'display:block' },
  template: `
    <select [class]="'sel so-sel' + (sm() ? ' sm' : '')" [attr.aria-label]="etiqueta()" [attr.id]="idSel() || null" [disabled]="deshabilitado()" (change)="elegir($any($event.target).value)">
      <option value="">Seleccione…</option>
      @for (i of opciones(); track i.v) { <option [value]="i.v" [selected]="!enOtro() && i.v === valor()">{{ i.v }}</option> }
      @if (escritoSinOtro()) { <option [value]="valor()" selected>{{ valor() }}</option> }
      @if (permiteOtro()) { <option [value]="otroV" [selected]="enOtro()">Otro (escribir)…</option> }
    </select>
    @if (enOtro()) {
      <input [class]="'inp so-in' + (sm() ? ' sm' : '') + (malo() ? ' bad' : '')" [value]="valor()" [placeholder]="ph()" [spSolo]="solo()"
             [attr.aria-label]="etiqueta()" (input)="escribir($any($event.target).value)" />
    }
  `,
})
export class SelOtro {
  private readonly cat = inject(CatalogoServicio);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Id de la lista administrable (remitentes, partes, roles…). */
  readonly lista = input<string | null>(null);
  /** Opciones fijas (sin lista). */
  readonly ops = input<string[] | null>(null);
  /** Forzar o quitar «Otro» (por defecto, lo que diga la lista). */
  readonly otro = input<boolean | null>(null);
  /** Selector opcional: «N/A» al final. */
  readonly na = input(false);
  readonly sm = input(false);
  readonly ph = input('Escriba aquí');
  readonly etiqueta = input('Seleccione');
  readonly solo = input('');
  readonly malo = input(false);
  readonly idSel = input('');
  readonly deshabilitado = input(false);
  readonly valor = model('');
  /** Elegido de la lista: valor y su dato extra. */
  readonly elegido = output<{ valor: string; extra?: string }>();

  protected readonly otroV = OTRO;
  /** Se eligió «Otro (escribir)…» (aunque aún no se escriba nada). */
  private readonly otroPedido = signal(false);

  protected readonly opciones = computed(() => {
    const l = this.lista();
    const it = l ? this.cat.items(l).map(i => ({ v: i.valor, x: i.extra ?? undefined })) : (this.ops() ?? []).map(v => ({ v, x: undefined as string | undefined }));
    if (this.na() && !it.some(i => i.v === 'N/A')) {
      it.push({ v: 'N/A', x: undefined });
    }
    return it;
  });
  protected readonly permiteOtro = computed(() => {
    const o = this.otro();
    if (o !== null) {
      return o;
    }
    const l = this.lista();
    return !!l && this.cat.permiteOtro(l);
  });
  private readonly enLista = computed(() => this.opciones().some(i => i.v === this.valor()));
  protected readonly enOtro = computed(() => this.permiteOtro() && (this.otroPedido() || (!!this.valor() && !this.enLista())));
  protected readonly escritoSinOtro = computed(() => !this.permiteOtro() && !!this.valor() && !this.enLista());

  protected elegir(v: string): void {
    if (v === OTRO) {
      this.otroPedido.set(true);
      this.valor.set('');
      setTimeout(() => this.el.querySelector<HTMLInputElement>('.so-in')?.focus(), 0);
      return;
    }
    this.otroPedido.set(false);
    this.valor.set(v);
    this.elegido.emit({ valor: v, extra: this.opciones().find(i => i.v === v)?.x });
  }

  protected escribir(v: string): void {
    this.otroPedido.set(true);
    this.valor.set(v);
  }
}
