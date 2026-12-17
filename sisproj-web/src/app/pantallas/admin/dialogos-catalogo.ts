import { Component, ElementRef, afterNextRender, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { mensajeError } from '../../nucleo/api/http';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';

export interface DatosNombre {
  titulo: string;
  sub?: string;
  etiqueta: string;
  valor?: string;
  /** Guarda el nombre; si el servidor lo rechaza, el mensaje queda bajo el campo y la ventana sigue abierta. */
  guardar: (v: string) => Promise<unknown>;
}

/** Un nombre (agregar grupo, nuevo subproceso, renombrar, nueva categoría): como nameModal del prototipo. Enter guarda. */
@Component({
  selector: 'sp-nombre-dlg',
  imports: [FormsModule, MdlH, Icono],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="o.titulo" [sub]="o.sub ?? ''"></div>
    <div class="mdl-b">
      <div class="fld" [class.invalid]="error()">
        <label for="nm-v">{{ o.etiqueta }} <span class="req">*</span></label>
        <input class="inp" id="nm-v" maxlength="200" [(ngModel)]="valor" (input)="error.set('')" (keydown.enter)="guardar()" />
        <div class="err"><svg spIc="alert"></svg>{{ error() }}</div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="guardando()" (click)="guardar()">Guardar</button>
    </div>
  `,
})
export class NombreDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosNombre, string>;
  protected readonly o = this.d.datos;
  protected valor = this.o.valor ?? '';
  protected readonly error = signal('');
  protected readonly guardando = signal(false);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => el.querySelector<HTMLInputElement>('#nm-v')?.focus());
  }

  protected async guardar(): Promise<void> {
    const v = this.valor.trim().replace(/\s+/g, ' ');
    if (!v) {
      this.error.set('Indique un nombre.');
      return;
    }
    if (this.guardando()) return;
    this.guardando.set(true);
    try {
      await this.o.guardar(v);
      this.d.cerrar(v);
    } catch (e) {
      this.error.set(mensajeError(e, 'No se pudo guardar'));
    } finally {
      this.guardando.set(false);
    }
  }
}

/** Etapas del proceso: una por línea, en orden (al menos dos). */
@Component({
  selector: 'sp-etapas-dlg',
  imports: [FormsModule, MdlH],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Editar etapas del proceso" [sub]="o.modulo"></div>
    <div class="mdl-b">
      <div class="fld">
        <label for="st-t">Etapas (una por línea, en orden)</label>
        <textarea class="ta" id="st-t" style="min-height:160px" [(ngModel)]="texto"></textarea>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="guardando()" (click)="guardar()">Guardar</button>
    </div>
  `,
})
export class EtapasDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ modulo: string; etapas: string[]; guardar: (l: string[]) => Promise<unknown> }, string[]>;
  private readonly avisos = inject(Avisos);
  protected readonly o = this.d.datos;
  protected texto = this.o.etapas.join('\n');
  protected readonly guardando = signal(false);

  protected async guardar(): Promise<void> {
    const l = this.texto.split('\n').map(x => x.trim()).filter(Boolean);
    if (l.length < 2) {
      this.avisos.mostrar('Indique al menos dos etapas', 'warn');
      return;
    }
    this.guardando.set(true);
    try {
      await this.o.guardar(l);
      this.d.cerrar(l);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron guardar las etapas'));
    } finally {
      this.guardando.set(false);
    }
  }
}

/** Listas de selección › Agregar varias opciones: una por línea (las repetidas se omiten en el servidor). */
@Component({
  selector: 'sp-varias-dlg',
  imports: [FormsModule, MdlH, Icono],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Agregar varias opciones" [sub]="o.lista"></div>
    <div class="mdl-b">
      <div class="fld">
        <label for="lb-t">Una opción por línea</label>
        <textarea class="ta" id="lb-t" style="min-height:180px" placeholder="Copie y pegue la lista aquí" [(ngModel)]="texto"></textarea>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="guardando()" (click)="guardar()"><svg spIc="plus"></svg>Agregar</button>
    </div>
  `,
})
export class VariasDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ lista: string; guardar: (l: string[]) => Promise<unknown> }, string[]>;
  private readonly avisos = inject(Avisos);
  protected readonly o = this.d.datos;
  protected texto = '';
  protected readonly guardando = signal(false);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => el.querySelector<HTMLTextAreaElement>('#lb-t')?.focus());
  }

  protected async guardar(): Promise<void> {
    const l = this.texto.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    this.guardando.set(true);
    try {
      await this.o.guardar(l);
      this.d.cerrar(l);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron agregar las opciones'));
    } finally {
      this.guardando.set(false);
    }
  }
}
