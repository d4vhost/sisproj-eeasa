import { Component, ElementRef, Injector, afterNextRender, computed, inject } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { VENTANA, Ventana } from './modelo';
import { Ventanas } from './ventanas';
import { zoomUI } from './escala';

/** Escritorio (#content): las ventanas abiertas, cada una con su pantalla viva. */
@Component({
  selector: 'main[spEscritorio]',
  imports: [NgComponentOutlet],
  host: { class: 'content', id: 'content', '[class.stk]': 'false', '[class.sp-hay]': 'vs.lista().length > 0' },
  template: `
    @if (!vs.frente()) {
      <ng-content />
    }
    @for (v of vs.lista(); track v.clave) {
      @if (v.componente) {
        <ng-container *ngComponentOutlet="v.componente; injector: inyector(v)" />
      }
    }
  `,
})
export class Escritorio {
  protected readonly vs = inject(Ventanas);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly inyectores = new WeakMap<Ventana, Injector>();
  protected readonly vacio = computed(() => this.vs.lista().length === 0);

  constructor() {
    afterNextRender(() => {
      const medir = () => {
        const z = zoomUI();
        this.vs.escritorio.set({ ancho: this.el.clientWidth || innerWidth / z, alto: this.el.clientHeight || innerHeight / z });
      };
      medir();
      const ro = new ResizeObserver(() => medir());
      ro.observe(this.el);
    });
  }

  protected inyector(v: Ventana): Injector {
    let i = this.inyectores.get(v);
    if (!i) {
      i = Injector.create({ providers: [{ provide: VENTANA, useValue: v }], parent: this.injector });
      this.inyectores.set(v, i);
    }
    return i;
  }
}
