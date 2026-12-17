import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Sesion } from '../../nucleo/sesion/sesion';
import { Icono } from '../../nucleo/ui/icono';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';

/** La dirección no existe en el SISPROJ. */
@Component({
  selector: 'sp-no-encontrado',
  imports: [RouterLink, Icono, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph"><div><h1>No encontrado</h1></div><span spWinCtl></span></div>
    <div class="pnl">
      <div class="empty">
        <div class="ei"><svg spIc="search"></svg></div>
        <h4>Pantalla no encontrada</h4>
        <p>La dirección solicitada no existe en el SISPROJ.</p>
        <a class="btn pri" routerLink="/dashboard">Volver al panel</a>
      </div>
    </div>
  `,
})
export class NoEncontrado {}

/** Sección exclusiva del rol Administrador. */
@Component({
  selector: 'sp-denegado',
  imports: [RouterLink, Icono, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph"><div><h1>Acceso restringido</h1></div><span spWinCtl></span></div>
    <div class="pnl">
      <div class="empty">
        <div class="ei"><svg spIc="lock"></svg></div>
        <h4>Acceso restringido</h4>
        <p>Esta sección es exclusiva del rol <b>Administrador</b>. Su rol actual es <b>{{ rol() }}</b>; solicite el acceso a la Dirección de Asesoría Jurídica.</p>
        <div class="row" style="justify-content:center"><a class="btn" routerLink="/dashboard">Volver al panel</a></div>
      </div>
    </div>
  `,
})
export class Denegado {
  private readonly sesion = inject(Sesion);
  protected readonly v = inject(VENTANA);
  protected readonly rol = computed(() => this.sesion.perfil()?.rolNombre || 'Usuario jurídico');
}
