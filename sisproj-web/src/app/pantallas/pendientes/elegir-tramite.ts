import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TramiteFila } from '../../nucleo/api/modelos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Descartar, DatosDescartar } from '../sissol/descartar';

/** Doble clic en «Trámites sissol por clasificar»: abrirlo en la bandeja sissol o descartarlo. */
@Component({
  selector: 'sp-elegir-tramite',
  imports: [MdlH, Icono],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [sub]="t.asunto || ''"><span titulo>Trámite <span class="mono">{{ t.numeroTramite }}</span></span></div>
    <div class="mdl-b"><div class="small">¿Desea abrir este trámite en la bandeja sissol o descartarlo?</div></div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="descartar()"><svg spIc="ban"></svg>Descartar</button>
      <button type="button" class="btn" (click)="abrir()"><svg spIc="inbox"></svg>Abrir bandeja sissol</button>
    </div>
  `,
})
export class ElegirTramite {
  protected readonly d = inject(DIALOGO) as DialogoRef<TramiteFila, boolean>;
  private readonly router = inject(Router);
  private readonly dialogos = inject(Dialogos);
  protected readonly t = this.d.datos;

  protected abrir(): void {
    this.d.cerrar(false);
    void this.router.navigate(['/sissol'], { queryParams: { hl: this.t.emtrId } });
  }

  protected descartar(): void {
    this.d.cerrar(false);
    const datos: DatosDescartar = { tramites: [{ emtrId: this.t.emtrId, numero: this.t.numeroTramite, asunto: this.t.asunto }], rapido: true };
    void this.dialogos.abrir<boolean>(Descartar, datos).resultado;
  }
}
