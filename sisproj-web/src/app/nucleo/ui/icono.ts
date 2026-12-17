import { Directive, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ICONOS } from './iconos-datos';

/** Ícono SVG del prototipo: <svg spIc="folder"></svg> (clase «i», trazo lineal). */
@Directive({
  selector: 'svg[spIc]',
  host: { class: 'i', viewBox: '0 0 24 24', 'aria-hidden': 'true', '[innerHTML]': 'html()' },
})
export class Icono {
  private readonly san = inject(DomSanitizer);
  readonly spIc = input.required<string>();
  protected readonly html = computed<SafeHtml>(() => this.san.bypassSecurityTrustHtml(ICONOS[this.spIc()] ?? ICONOS['dot'] ?? ''));
}
