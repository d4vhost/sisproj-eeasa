import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthApi } from '../../nucleo/api/auth.api';
import { DIALOGO, DialogoRef, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';

/** «¿Olvidó su contraseña?»: avisa a la administración para que restablezca el acceso (no revela si la cuenta existe). */
@Component({
  selector: 'sp-recuperar-clave',
  imports: [FormsModule, MdlH, Icono],
  host: { class: 'mdl sm', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Recuperar contraseña" [ventana]="false"></div>
    <div class="mdl-b">
      <div class="fld" [class.invalid]="falta()">
        <label for="rc-m">Usuario o correo institucional</label>
        <input class="inp" id="rc-m" name="dato" [(ngModel)]="dato" placeholder="usuario@eeasa.com.ec" (input)="falta.set(false)" />
      </div>
      @if (listo()) {
        <div class="alert ok mt12"><svg spIc="checkcircle"></svg><div>Si la cuenta existe, la Administración del sistema recibirá su solicitud y le enviará las instrucciones.</div></div>
      }
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cerrar</button>
      <button type="button" class="btn pri" [disabled]="enviando() || listo()" (click)="enviar()">
        @if (enviando()) { <span class="spin"></span>Procesando… } @else { Enviar solicitud }
      </button>
    </div>
  `,
})
export class RecuperarClave {
  protected readonly d = inject(DIALOGO) as DialogoRef<string>;
  private readonly api = inject(AuthApi);
  protected dato = this.d.datos || '';
  protected readonly falta = signal(false);
  protected readonly enviando = signal(false);
  protected readonly listo = signal(false);

  protected async enviar(): Promise<void> {
    if (!this.dato.trim()) {
      this.falta.set(true);
      return;
    }
    this.enviando.set(true);
    try {
      await this.api.recuperar(this.dato.trim());
    } catch {
      // la respuesta es la misma exista o no la cuenta
    }
    this.enviando.set(false);
    this.listo.set(true);
  }
}
