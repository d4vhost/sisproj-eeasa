import { Component, computed, inject, input } from '@angular/core';
import { VENTANA } from './modelo';
import { Ventanas } from './ventanas';

/** Botones de la ventana de la SISSOL: minimizar «_», maximizar «□» / restaurar y cerrar «×». */
@Component({
  selector: 'span[spWinCtl]',
  host: { class: 'win-ctl', 'data-win': 'page' },
  template: `
    <button type="button" title="Minimizar" aria-label="Minimizar" (click)="vs.minimizar(v)"><i class="xt x-min" aria-hidden="true"></i></button>
    <button type="button" [title]="max() ? 'Restaurar' : 'Maximizar'" aria-label="Maximizar" (click)="vs.alternarMax(v)">
      <i class="xt" [class.x-res]="max()" [class.x-max]="!max()" aria-hidden="true"></i>
    </button>
    @if (cerrar()) {
      <button type="button" class="cl" title="Cerrar" aria-label="Cerrar" (click)="vs.cerrar(v)"><i class="xt x-cls" aria-hidden="true"></i></button>
    }
  `,
})
export class WinCtl {
  protected readonly v = inject(VENTANA);
  protected readonly vs = inject(Ventanas);
  readonly cerrar = input(true);
  protected readonly max = computed(() => this.vs.maximizada() === this.v.clave);
}

/** Minimizar y maximizar un recuadro con tabla dentro de la ventana (como los paneles de la SISSOL). */
@Component({
  selector: 'span[spPnlCtl]',
  host: { class: 'win-ctl', 'data-win': 'pnl' },
  template: `
    <button type="button" title="Minimizar" aria-label="Minimizar" (click)="min($event)"><i class="xt x-min" aria-hidden="true"></i></button>
    <button type="button" [title]="maxi ? 'Restaurar' : 'Maximizar'" aria-label="Maximizar" (click)="max($event)">
      <i class="xt" [class.x-res]="maxi" [class.x-max]="!maxi" aria-hidden="true"></i>
    </button>
  `,
})
export class PnlCtl {
  protected maxi = false;

  protected min(e: Event): void {
    const p = (e.currentTarget as HTMLElement).closest('.pnl');
    if (!p) {
      return;
    }
    const on = p.classList.toggle('wmin');
    if (on && p.classList.contains('wmax')) {
      p.classList.remove('wmax');
      this.maxi = false;
    }
  }

  protected max(e: Event): void {
    const p = (e.currentTarget as HTMLElement).closest('.pnl');
    if (!p) {
      return;
    }
    this.maxi = p.classList.toggle('wmax');
    p.classList.remove('wmin');
  }
}
