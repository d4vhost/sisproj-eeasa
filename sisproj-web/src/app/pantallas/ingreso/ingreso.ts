import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthApi } from '../../nucleo/api/auth.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { fdt } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Sesion } from '../../nucleo/sesion/sesion';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { RecuperarClave } from './recuperar-clave';

/** Pantalla de ingreso (fondo de la Corte, logo de EEASA y la frase de Ulpiano). */
@Component({
  selector: 'sp-ingreso',
  imports: [FormsModule, Icono],
  template: `
    <div class="lg">
      <img class="dk-logo lg-logo" src="img/logo-eeasa.png" alt="EEASA" />
      <blockquote class="lg-frase">«La justicia es la constante y perpetua voluntad de dar a cada uno su derecho.»<cite>Ulpiano</cite></blockquote>
      <div class="lg-card">
        <div class="lg-wb">
          <h4 class="lg-t">EEASA SISPROJ</h4>
          <h6 class="lg-b">Bienvenido</h6>
          @if (error()) {
            <div class="alert bad" role="alert" style="margin-bottom:14px;text-align:left">
              <svg spIc="xcircle"></svg>
              <div><div class="at">No se pudo iniciar sesión</div><div class="small">{{ error() }}</div></div>
            </div>
          }
          <form novalidate (submit)="ingresar($event)">
            <div class="lg-f" [class.invalid]="faltaU()">
              <svg spIc="user"></svg>
              <input id="lg-u" name="usuario" type="text" autocomplete="username" [(ngModel)]="usuario" (input)="faltaU.set(false)" />
              <label for="lg-u">Usuario</label>
              <div class="err">Ingrese su usuario.</div>
            </div>
            <div class="lg-f" [class.invalid]="faltaP()">
              <svg spIc="lock"></svg>
              <input id="lg-p" name="clave" [type]="ver() ? 'text' : 'password'" autocomplete="current-password" [(ngModel)]="clave" (input)="faltaP.set(false)" />
              <label for="lg-p">Contraseña</label>
              <button type="button" class="lg-eye" [attr.aria-label]="ver() ? 'Ocultar contraseña' : 'Mostrar contraseña'" (click)="ver.set(!ver())"><svg spIc="eye"></svg></button>
              <div class="err">Ingrese su contraseña.</div>
            </div>
            <div class="lg-go">
              <button class="lg-btn" type="submit" [disabled]="enviando()">
                @if (enviando()) { <span class="spin"></span>Verificando… } @else { <svg spIc="check"></svg>Ingresar }
              </button>
            </div>
          </form>
          <div class="lg-demo"><a href="#" (click)="recuperar($event)">¿Olvidó su contraseña?</a><span class="sp"></span></div>
        </div>
      </div>
    </div>
  `,
})
export class Ingreso {
  private readonly api = inject(AuthApi);
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoServicio);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly ventanas = inject(Ventanas);

  protected usuario = '';
  protected clave = '';
  protected readonly ver = signal(false);
  protected readonly faltaU = signal(false);
  protected readonly faltaP = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal('');

  constructor() {
    document.body.classList.remove('sis', 'wmax', 'tkon');
    this.ventanas.cerrarTodo();
    this.dialogos.cerrarTodas();
    this.catalogo.olvidar();
  }

  protected async ingresar(e: Event): Promise<void> {
    e.preventDefault();
    this.error.set('');
    this.faltaU.set(!this.usuario.trim());
    this.faltaP.set(!this.clave);
    if (this.faltaU() || this.faltaP()) {
      return;
    }
    this.enviando.set(true);
    try {
      const r = await this.api.ingresar(this.usuario.trim(), this.clave);
      this.sesion.iniciar(r.token, r.expiraEnMs, { ...r.usuario, cambiarClave: !!(r.cambiarClave ?? r.usuario.cambiarClave) });
      await this.catalogo.cargar(true);
      await this.router.navigateByUrl('/dashboard');
      const saludo = /a$/i.test(r.usuario.nombre.split(' ')[0]) ? 'Bienvenida' : 'Bienvenido';
      this.avisos.ok(`${saludo}, ${r.usuario.nombreCorto}`, r.ingresoAnterior ? `Último ingreso: ${fdt(r.ingresoAnterior)}` : 'Primer ingreso al sistema');
    } catch (x) {
      this.error.set(mensajeError(x, 'Usuario o contraseña incorrectos.'));
      this.clave = '';
    } finally {
      this.enviando.set(false);
    }
  }

  protected recuperar(e: Event): void {
    e.preventDefault();
    this.dialogos.abrir(RecuperarClave, this.usuario.trim());
  }
}
