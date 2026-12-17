import { Component, input } from '@angular/core';
import { CorreoAviso } from '../../nucleo/api/modelos';

/**
 * Correo automático tal como llega (De, Para, CC, Asunto y la ficha con logotipo): mailCardHTML del prototipo. Se usa en
 * Notificaciones › Preferencias y en Administración › Configuración de alertas: <div class="mail" spCorreo [c]="correo"></div>.
 */
@Component({
  selector: 'div[spCorreo]',
  template: `
    <div class="mail-h">
      <span class="k">De:</span><span>{{ c().de }}</span>
      <span class="k">Para:</span><span>@for (p of c().para; track $index) {@if ($index) {<br />}{{ p }}}</span>
      @if (c().cc) { <span class="k">CC:</span><span>{{ c().cc }}</span> }
      <span class="k">Asunto:</span><span><b>{{ c().asunto }}</b></span>
    </div>
    <div class="mail-body">
      <div class="mail-card">
        <div class="top">
          <div class="logo"><img class="logo-img" src="img/logo-eeasa.png" alt="Logotipo" /></div>
          <div><div class="t1">SISPROJ · EEASA</div><div class="t2">Asesoría Jurídica · Sistema de Procesos Jurídicos</div></div>
        </div>
        <div class="tit" [class.urg]="c().urgente">{{ c().titulo }}</div>
        <div class="in">
          <p>{{ c().saludo }}</p>
          <p>{{ c().intro }}</p>
          <table>
            @for (f of c().filas; track f.k) {
              <tr>
                <td>{{ f.k }}</td>
                <td>@if (f.negrita) {<b [style.color]="f.rojo ? '#E50000' : null">{{ f.v }}</b>} @else {{{ f.v }}}{{ f.resto ?? '' }}@for (l of f.lineas; track $index) {<br />{{ l }}}</td>
              </tr>
            }
          </table>
          <p>{{ c().cierre }}</p>
          <span class="cta">{{ c().boton }}</span>
        </div>
        <div class="foot">Mensaje automático del SISPROJ de la EEASA · no responda a este correo.</div>
      </div>
    </div>
  `,
})
export class CorreoVista {
  readonly c = input.required<CorreoAviso>();
}
