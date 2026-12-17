import { Component, inject, signal } from '@angular/core';
import { ActividadesApi } from '../../nucleo/api/actividades.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { ActividadDto } from '../../nucleo/api/modelos';
import { fdl, hoyIso } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { ArchivoCargado, Carga } from '../../nucleo/ui/carga';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { MEDIOS_CUMPLIMIENTO, avisosTx, estadoPlazo } from './tipos';
import { ProgramarActividad } from './programar';

/** Registrar el cumplimiento de una actividad: fecha, medio, observaciones y comprobante (se cancelan sus recordatorios). */
@Component({
  selector: 'sp-cumplir-actividad',
  imports: [MdlH, Icono, Carga],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Registrar cumplimiento"><div class="sub">{{ a.descripcion }} · <span class="mono">{{ a.expediente }}</span></div></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c6" [class.invalid]="falta()">
          <label for="cu-f">Fecha de cumplimiento <span class="req">*</span></label>
          <input class="inp" type="date" id="cu-f" [value]="fecha" (input)="fecha = $any($event.target).value; falta.set(false)" />
          <div class="err"><svg spIc="alert"></svg>Indique la fecha.</div>
        </div>
        <div class="fld c6">
          <label for="cu-m">Medio de cumplimiento</label>
          <select class="sel" id="cu-m" (change)="medio = $any($event.target).value">@for (m of MEDIOS; track m) {<option [value]="m">{{ m }}</option>}</select>
        </div>
        <div class="fld c12"><label for="cu-o">Observaciones</label><textarea class="ta" id="cu-o" placeholder="Detalle breve de lo realizado" (input)="obs = $any($event.target).value"></textarea></div>
        <div class="fld c12">
          <label>Comprobante</label>
          <sp-carga texto="Arrastre el comprobante" [uno]="true" [sinTipo]="true" [(archivos)]="comprobante" />
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="enviando()" (click)="registrar()">@if (enviando()) {<span class="spin"></span>} @else {<svg spIc="check"></svg>}Registrar cumplimiento</button>
    </div>
  `,
})
export class CumplirActividad {
  protected readonly d = inject(DIALOGO) as DialogoRef<ActividadDto, ActividadDto>;
  private readonly api = inject(ActividadesApi);
  private readonly avisos = inject(Avisos);
  protected readonly a = this.d.datos;
  protected readonly MEDIOS = MEDIOS_CUMPLIMIENTO;
  protected readonly comprobante = signal<ArchivoCargado[]>([]);
  protected readonly falta = signal(false);
  protected readonly enviando = signal(false);
  protected fecha = hoyIso();
  protected medio = MEDIOS_CUMPLIMIENTO[0];
  protected obs = '';

  protected async registrar(): Promise<void> {
    if (!this.fecha) {
      this.falta.set(true);
      return;
    }
    this.enviando.set(true);
    try {
      const r = await this.api.cumplir(this.a.id, { fecha: this.fecha, medio: this.medio, observacion: this.obs.trim() || undefined }, this.comprobante()[0]?.file ?? null);
      this.avisos.ok('Cumplimiento registrado', 'Se canceló el recordatorio programado');
      this.d.cerrar(r);
    } catch (e) {
      this.avisos.error('No se registró el cumplimiento', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}

export interface DatosPlazo {
  actividad: ActividadDto;
  /** Se puede editar (responsable, colaborador o dirección, y el expediente no está archivado). */
  editable: boolean;
  /** Después de cumplir, reprogramar, reabrir o eliminar (true si cambió). */
  alCambiar?: (cambio: boolean) => void;
}

/**
 * Detalle del plazo (doble clic en «Plazos y actividades»): si se puede editar, marcarlo como cumplido (fecha, medio y
 * observaciones) o como no cumplido, reprogramarlo o eliminarlo. Responde true si algo cambió.
 */
@Component({
  selector: 'sp-detalle-plazo',
  imports: [MdlH, Icono],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="a.descripcion"><div class="sub">{{ a.tipo }} · <span class="mono">{{ a.expediente }}</span></div></div>
    <div class="mdl-b">
      <dl class="dl two">
        <div><dt>Estado</dt><dd [class.t-bad]="est.mal">{{ est.t }}</dd></div>
        <div><dt>Fecha límite</dt><dd>{{ fdl(a.fechaLimite) }}{{ a.hora ? ', ' + a.hora : '' }}</dd></div>
        <div><dt>Tipo</dt><dd>{{ a.tipo }}</dd></div>
        <div><dt>Responsable</dt><dd>{{ cat.nombreCorto(a.responsableId) }}</dd></div>
        <div><dt>Cómputo del plazo</dt><dd>{{ a.computo || '—' }}</dd></div>
        <div><dt>Recordatorios</dt><dd>{{ a.recordatorios.length ? avisosTx(a.recordatorios) : 'Sin recordatorios' }}</dd></div>
        @if (a.lugar) { <div style="grid-column:1/-1"><dt>Lugar</dt><dd>{{ a.lugar }}</dd></div> }
        @if (cumplida && a.medioCumplimiento) { <div><dt>Medio de cumplimiento</dt><dd>{{ a.medioCumplimiento }}</dd></div> }
        @if (cumplida && a.observacion) { <div style="grid-column:1/-1"><dt>Observaciones del cumplimiento</dt><dd>{{ a.observacion }}</dd></div> }
      </dl>
    </div>
    <div class="mdl-f">
      @if (d.datos.editable) {
        <button type="button" class="btn" [disabled]="enviando()" (click)="eliminar()"><svg spIc="trash"></svg>Eliminar</button>
        <span class="sp"></span>
        @if (cumplida) {
          <button type="button" class="btn" [disabled]="enviando()" (click)="noCumplida()"><svg spIc="undo"></svg>Marcar como no cumplida</button>
        } @else {
          <button type="button" class="btn" (click)="reprogramar()"><svg spIc="calendar"></svg>Reprogramar</button>
          <button type="button" class="btn" (click)="cumplir()"><svg spIc="check"></svg>Marcar como cumplida</button>
        }
      } @else {
        <span class="sp"></span>
        <button type="button" class="btn" (click)="d.cerrar()">Cerrar</button>
      }
    </div>
  `,
})
export class DetallePlazo {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosPlazo, boolean>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ActividadesApi);
  private readonly dialogos = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  protected readonly a = this.d.datos.actividad;
  protected readonly cumplida = this.a.estado === 'CUMPLIDA';
  protected readonly est = estadoPlazo(this.a);
  protected readonly enviando = signal(false);
  protected readonly fdl = fdl;
  protected readonly avisosTx = avisosTx;

  protected async cumplir(): Promise<void> {
    this.d.cerrar();
    const r = await this.dialogos.abrir<ActividadDto>(CumplirActividad, this.a, { pestana: 'Registrar cumplimiento', icono: 'check' }).resultado;
    this.d.datos.alCambiar?.(!!r);
  }

  protected async reprogramar(): Promise<void> {
    this.d.cerrar();
    const r = await this.dialogos.abrir<ActividadDto>(ProgramarActividad, { editar: this.a }, { pestana: 'Reprogramar actividad', icono: 'calendar' }).resultado;
    this.d.datos.alCambiar?.(!!r);
  }

  protected async noCumplida(): Promise<void> {
    this.enviando.set(true);
    try {
      await this.api.reabrir(this.a.id);
      this.avisos.ok('Actividad marcada como no cumplida', this.a.descripcion);
      this.d.cerrar(true);
      this.d.datos.alCambiar?.(true);
    } catch (e) {
      this.avisos.error('No se cambió la actividad', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }

  protected async eliminar(): Promise<void> {
    const ok = await this.dialogos.confirmar({ titulo: 'Eliminar actividad', mensaje: `Se eliminará «${this.a.descripcion}» y sus recordatorios.`, ok: 'Eliminar', peligro: true });
    if (!ok) return;
    this.enviando.set(true);
    try {
      await this.api.eliminar(this.a.id);
      this.avisos.ok('Actividad eliminada');
      this.d.cerrar(true);
      this.d.datos.alCambiar?.(true);
    } catch (e) {
      this.avisos.error('No se eliminó la actividad', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}
