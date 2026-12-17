import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthApi } from '../nucleo/api/auth.api';
import { mensajeError } from '../nucleo/api/http';
import { Sesion } from '../nucleo/sesion/sesion';
import { Avisos } from '../nucleo/ui/avisos';
import { DIALOGO, MdlH } from '../nucleo/ui/dialogos';
import { Icono } from '../nucleo/ui/icono';

/**
 * Cambiar la contraseña propia (mínimo 8 caracteres, con letras y números). Con { obligatoria: true } (contraseña temporal, recién
 * registrada o restablecida por el administrador) no se puede cerrar ni cancelar hasta cambiarla.
 */
@Component({
  selector: 'sp-cambiar-clave',
  imports: [FormsModule, MdlH, Icono],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Cambiar contraseña" [cerrable]="!obligatoria"></div>
    <div class="mdl-b">
      @if (obligatoria) {
        <div class="alert warn mb12"><svg spIc="key"></svg><div>Ingresó con una contraseña temporal. Cámbiela para continuar.</div></div>
      }
      @if (error()) { <div class="alert bad mb12"><svg spIc="xcircle"></svg><div>{{ error() }}</div></div> }
      <div class="fld mb12" [class.invalid]="enviado() && !actual">
        <label for="cc-a">Contraseña actual <span class="req">*</span></label>
        <input class="inp" id="cc-a" name="actual" type="password" autocomplete="current-password" [(ngModel)]="actual" />
        <div class="err"><svg spIc="alert"></svg>Ingrese su contraseña actual.</div>
      </div>
      <div class="fld mb12" [class.invalid]="enviado() && !valida()">
        <label for="cc-n">Contraseña nueva <span class="req">*</span></label>
        <input class="inp" id="cc-n" name="nueva" type="password" autocomplete="new-password" [(ngModel)]="nueva" />
        <div class="hint">Mínimo 8 caracteres, con letras y números.</div>
        <div class="err"><svg spIc="alert"></svg>Mínimo 8 caracteres, con letras y números.</div>
      </div>
      <div class="fld" [class.invalid]="enviado() && nueva !== repetida">
        <label for="cc-r">Repita la contraseña nueva <span class="req">*</span></label>
        <input class="inp" id="cc-r" name="repetida" type="password" autocomplete="new-password" [(ngModel)]="repetida" />
        <div class="err"><svg spIc="alert"></svg>Las contraseñas no coinciden.</div>
      </div>
    </div>
    <div class="mdl-f">
      @if (!obligatoria) { <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button> }
      <button type="button" class="btn pri" [disabled]="guardando()" (click)="guardar()"><svg spIc="check"></svg>Guardar</button>
    </div>
  `,
})
export class CambiarClave {
  protected readonly d = inject(DIALOGO);
  private readonly api = inject(AuthApi);
  private readonly avisos = inject(Avisos);
  private readonly sesion = inject(Sesion);
  protected readonly obligatoria = !!(this.d.datos as { obligatoria?: boolean } | undefined)?.obligatoria;
  protected actual = '';
  protected nueva = '';
  protected repetida = '';
  protected readonly enviado = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal('');

  constructor() {
    if (this.obligatoria) {
      this.d.antesDeCerrar = () => false; // ni Escape ni clic fuera
    }
  }

  protected valida(): boolean {
    return this.nueva.length >= 8 && /[A-Za-z]/.test(this.nueva) && /\d/.test(this.nueva);
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    this.error.set('');
    if (!this.actual || !this.valida() || this.nueva !== this.repetida) {
      return;
    }
    this.guardando.set(true);
    try {
      await this.api.cambiarClave(this.actual, this.nueva);
      const p = this.sesion.perfil();
      if (p?.cambiarClave) {
        this.sesion.actualizarPerfil({ ...p, cambiarClave: false });
      }
      this.avisos.ok('Contraseña actualizada');
      this.d.cerrar();
    } catch (e) {
      this.error.set(mensajeError(e, 'No se pudo cambiar la contraseña'));
    } finally {
      this.guardando.set(false);
    }
  }
}
