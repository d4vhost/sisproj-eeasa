import { Component, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AvisosCapa } from './nucleo/ui/avisos-capa';
import { Capas, Dialogos } from './nucleo/ui/dialogos';
import { MenuFlotante, Menus } from './nucleo/ui/menu';
import { aplicarEscala } from './nucleo/ventanas/escala';

/** Raíz: #stage > #frame > #view (pantalla) + #ovroot (ventanas emergentes) + avisos, como el prototipo. */
@Component({
  selector: 'sp-root',
  imports: [RouterOutlet, Capas, AvisosCapa, MenuFlotante],
  host: { '(document:keydown)': 'tecla($event)', '(window:resize)': 'escala()', '(document:mousedown)': 'menus.cerrarSiFuera($event.target)' },
  template: `
    <div id="stage">
      <div id="frame">
        <div id="view" style="height:100%"><router-outlet /></div>
        <div spCapas></div>
        <div spAvisosCapa></div>
        <sp-menu-flotante />
      </div>
    </div>
  `,
})
export class App {
  private readonly dialogos = inject(Dialogos);
  protected readonly menus = inject(Menus);

  constructor() {
    aplicarEscala();
    const raiz = document.documentElement.style;
    raiz.setProperty('--logo', `url("${new URL('img/logo-eeasa.png', document.baseURI).href}")`);
    raiz.setProperty('--fondo', `url("${new URL('img/fondo-corte-columnas-doradas.jpg', document.baseURI).href}")`);
    // tema SISSOL solo dentro del sistema (no en el ingreso)
    inject(Router)
      .events.pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(e => document.body.classList.toggle('sis', !(e as NavigationEnd).urlAfterRedirects.startsWith('/login')));
  }

  protected escala(): void {
    aplicarEscala();
  }

  protected tecla(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      this.menus.cerrar();
      this.dialogos.cerrarUltima();
    }
  }
}
