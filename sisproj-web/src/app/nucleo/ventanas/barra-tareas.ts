import { Component, effect, inject } from '@angular/core';
import { Dialogos } from '../ui/dialogos';
import { Icono } from '../ui/icono';
import { Ventanas } from './ventanas';

/** Barra de abajo: las ventanas minimizadas, en el orden en que se minimizaron (clic = restaurar; × = cerrar). */
@Component({
  selector: 'footer[spBarraTareas]',
  imports: [Icono],
  host: { class: 'tkb', id: 'tkbar', 'aria-label': 'Ventanas minimizadas', '(wheel)': 'rueda($event)' },
  template: `
    @for (v of vs.minimizadas(); track v.clave) {
      <div class="tk" [attr.data-k]="v.clave" [title]="'Restaurar: ' + v.titulo()" (click)="vs.restaurar(v, $any($event.currentTarget))">
        <svg [spIc]="v.icono"></svg><span class="tk-t">{{ v.titulo() }}</span>
        <span class="tk-x" title="Cerrar" aria-label="Cerrar" (click)="$event.stopPropagation(); vs.cerrar(v)"><svg spIc="x"></svg></span>
      </div>
    }
    @for (d of dl.minimizados(); track d.id) {
      <div class="tk" [attr.data-k]="'dlg' + d.id" [title]="'Restaurar: ' + d.titulo()" (click)="d.min.set(false)">
        <svg [spIc]="d.opciones.icono || 'file'"></svg><span class="tk-t">{{ d.titulo() }}</span>
        <span class="tk-x" title="Cerrar" aria-label="Cerrar" (click)="$event.stopPropagation(); d.intentarCerrar()"><svg spIc="x"></svg></span>
      </div>
    }
  `,
})
export class BarraTareas {
  protected readonly vs = inject(Ventanas);
  protected readonly dl = inject(Dialogos);

  constructor() {
    effect(() => document.body.classList.toggle('tkon', this.vs.minimizadas().length + this.dl.minimizados().length > 0));
  }

  protected rueda(e: WheelEvent): void {
    const b = e.currentTarget as HTMLElement;
    if (b.scrollWidth <= b.clientWidth) {
      return;
    }
    e.preventDefault();
    b.scrollLeft += e.deltaY || e.deltaX;
  }
}
