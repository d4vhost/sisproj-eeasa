import { Component, inject } from '@angular/core';
import { Avisos } from './avisos';
import { Icono } from './icono';

/** Avisos flotantes con el diseño de «Notificaciones» de la SISSOL y una × para quitarlos. */
@Component({
  selector: 'div[spAvisosCapa]',
  imports: [Icono],
  host: { class: 'toasts', id: 'toasts', 'aria-live': 'polite' },
  template: `
    @for (a of av.lista(); track a.id) {
      <div class="toast tn" [class]="'toast tn ' + a.tipo" [attr.role]="a.tipo === 'bad' ? 'alert' : 'status'" (mouseenter)="av.pausar(a.id)" (mouseleave)="av.reanudar(a.id)">
        <div class="dk-noti-h">Notificaciones<button type="button" title="Cerrar" aria-label="Cerrar" (click)="av.quitar(a.id)"><svg spIc="x"></svg></button></div>
        <div class="dk-noti-b">
          <span class="dk-noti-i">
            @switch (a.tipo) {
              @case ('ok') { <svg spIc="check"></svg> }
              @case ('bad') { <svg spIc="x"></svg> }
              @case ('info') { i }
              @default { ! }
            }
          </span>
          <div class="tc"><div class="tt">{{ a.titulo }}</div>@if (a.detalle) {<div class="ts">{{ a.detalle }}</div>}</div>
        </div>
      </div>
    }
  `,
})
export class AvisosCapa {
  protected readonly av = inject(Avisos);
}
