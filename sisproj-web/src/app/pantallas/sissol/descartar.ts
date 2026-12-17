import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { mensajeError } from '../../nucleo/api/http';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';

export const MOTIVOS_DESCARTE = [
  'Comunicación informativa',
  'Copia informativa',
  'Comunicación comercial / informativa',
  'No corresponde a Asesoría Jurídica',
  'Duplicado de otro trámite',
];

export interface DatosDescartar {
  tramites: { emtrId: number; numero: string; asunto?: string }[];
  /** Descarte rápido (Pendientes): el motivo «No corresponde a Asesoría Jurídica» ya elegido. */
  rapido?: boolean;
}

/** Descartar trámites sissol que no requieren seguimiento (quedan en Trámites › Trámites sissol descartados). */
@Component({
  selector: 'sp-descartar',
  imports: [FormsModule, MdlH, Icono],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="titulo" [sub]="sub"></div>
    <div class="mdl-b">
      <div class="fld mb12" [class.invalid]="falta()">
        <label for="ns-m">Motivo <span class="req">*</span></label>
        <select class="sel" id="ns-m" name="motivo" [(ngModel)]="motivo" (change)="falta.set(false)">
          @if (!d.datos.rapido) { <option value="">Seleccione…</option> }
          @for (m of motivos; track m) { <option [value]="m">{{ m }}</option> }
        </select>
        <div class="err"><svg spIc="alert"></svg>Seleccione un motivo.</div>
      </div>
      <div class="fld"><label for="ns-c">Comentario</label><textarea class="ta" id="ns-c" name="comentario" style="min-height:60px" [(ngModel)]="comentario"></textarea></div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar(false)">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="enviando()" (click)="descartar()"><svg spIc="ban"></svg>Descartar</button>
    </div>
  `,
})
export class Descartar {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosDescartar, boolean>;
  private readonly api = inject(SissolApi);
  private readonly avisos = inject(Avisos);
  private readonly cont = inject(Contadores);
  protected readonly motivos = MOTIVOS_DESCARTE;
  protected motivo = this.d.datos.rapido ? 'No corresponde a Asesoría Jurídica' : '';
  protected comentario = '';
  protected readonly falta = signal(false);
  protected readonly enviando = signal(false);
  protected readonly titulo = this.d.datos.tramites.length > 1 ? `Descartar ${this.d.datos.tramites.length} trámites` : 'Descartar trámite';
  protected readonly sub = this.d.datos.tramites.length === 1 ? `Trámite ${this.d.datos.tramites[0].numero} · ${this.d.datos.tramites[0].asunto ?? ''}` : '';

  protected async descartar(): Promise<void> {
    if (!this.motivo) {
      this.falta.set(true);
      return;
    }
    this.enviando.set(true);
    try {
      const ids = this.d.datos.tramites.map(t => t.emtrId);
      await this.api.descartar(ids, this.motivo, this.comentario.trim() || undefined);
      this.avisos.ok(ids.length > 1 ? `${ids.length} trámites descartados` : 'Trámite descartado', 'Queda en Trámites › Trámites sissol descartados');
      this.cont.refrescar();
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo descartar'));
    } finally {
      this.enviando.set(false);
    }
  }
}
