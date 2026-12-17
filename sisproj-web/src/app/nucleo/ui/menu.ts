import { Component, ElementRef, Injectable, afterRenderEffect, inject, signal } from '@angular/core';
import { rectUI, zoomUI } from '../ventanas/escala';
import { Icono } from './icono';

export type ItemMenu =
  | '-'
  | { h: string }
  | { texto: string; icono?: string; clase?: string; deshabilitado?: boolean; accion: () => void }
  | { html: string };

interface MenuAbierto {
  ancla: HTMLElement;
  items: ItemMenu[];
  derecha?: boolean;
  arriba?: boolean;
  ancho?: number;
}

/** Menú flotante (⋮, usuario, exportar…), como openMenu del prototipo. */
@Injectable({ providedIn: 'root' })
export class Menus {
  readonly abierto = signal<MenuAbierto | null>(null);

  abrir(ancla: HTMLElement, items: ItemMenu[], o: { derecha?: boolean; arriba?: boolean; ancho?: number } = {}): void {
    const a = this.abierto();
    if (a && a.ancla === ancla) {
      this.cerrar();
      return;
    }
    this.abierto.set({ ancla, items, ...o });
  }

  cerrar(): void {
    this.abierto.set(null);
  }

  /** Clic en cualquier otro lado: se cierra (el ancla lo maneja su propio clic). */
  cerrarSiFuera(t: EventTarget | null): void {
    const a = this.abierto();
    if (a && !(t instanceof Node && a.ancla.contains(t))) {
      this.cerrar();
    }
  }
}

@Component({
  selector: 'sp-menu-flotante',
  imports: [Icono],
  template: `
    @if (m.abierto(); as a) {
      <div class="menu" [style.min-width.px]="a.ancho || null" [style.visibility]="listo() ? 'visible' : 'hidden'" (mousedown)="$event.stopPropagation()">
        @for (it of a.items; track $index) {
          @if (it === '-') {
            <hr />
          } @else if (esTitulo(it)) {
            <div class="mh">{{ it.h }}</div>
          } @else if (esHtml(it)) {
            <div [innerHTML]="it.html"></div>
          } @else {
            <button type="button" [class]="it.clase || ''" [disabled]="it.deshabilitado" (click)="elegir(it.accion)">
              @if (it.icono) { <svg [spIc]="it.icono"></svg> }<span>{{ it.texto }}</span>
            </button>
          }
        }
      </div>
    }
  `,
})
export class MenuFlotante {
  protected readonly m = inject(Menus);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly listo = signal(false);

  constructor() {
    afterRenderEffect(() => {
      const a = this.m.abierto();
      this.listo.set(false);
      if (!a) {
        return;
      }
      const menu = this.el.querySelector<HTMLElement>('.menu');
      if (!menu) {
        return;
      }
      const Z = zoomUI();
      const r = rectUI(a.ancla.getBoundingClientRect(), Z);
      const W = innerWidth / Z;
      const H = innerHeight / Z;
      const mw = menu.offsetWidth;
      const mh = menu.offsetHeight;
      let left = a.derecha ? r.right - mw : r.left;
      let top = a.arriba ? r.top - mh - 8 : r.bottom + 6;
      left = Math.max(8, Math.min(left, W - mw - 8));
      top = Math.max(8, Math.min(top, H - mh - 8));
      menu.style.left = left + 'px';
      menu.style.top = top + 'px';
      this.listo.set(true);
    });
  }

  protected esTitulo(it: ItemMenu): it is { h: string } {
    return typeof it === 'object' && 'h' in it;
  }

  protected esHtml(it: ItemMenu): it is { html: string } {
    return typeof it === 'object' && 'html' in it;
  }

  protected elegir(fn: () => void): void {
    this.m.cerrar();
    fn();
  }
}
