import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ActividadDto } from '../../nucleo/api/modelos';
import { fd, fdl } from '../../nucleo/formato/formato';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Venc, Who } from '../../nucleo/ui/presentacion';
import { CumplirActividad } from './cumplir';
import { ProgramarActividad } from './programar';
import { ESTADOS_AG, estadoAg } from './tipos';

export interface DatosActividad {
  actividad: ActividadDto;
  /** Después de reprogramar o registrar el cumplimiento (true si cambió). */
  alCambiar?: (cambio: boolean) => void;
}

/**
 * Detalle de una actividad de la Agenda (clic en el calendario o doble clic en la lista): fecha límite, cómputo, responsable,
 * recordatorios, lugar y expediente. Pendiente: «Reprogramar» y «Registrar cumplimiento»; cumplida: solo «Cerrar».
 */
@Component({
  selector: 'sp-detalle-actividad',
  imports: [MdlH, Icono, Venc, Who],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="a.descripcion"><div class="sub">{{ a.tipo }} · <span class="mono">{{ a.expediente }}</span></div></div>
    <div class="mdl-b">
      <div class="row mb16">
        <span [class]="'bdg ' + est.b">{{ est.t }}</span>
        @if (!cumplida) { <span [spVenc]="a.fechaLimite"></span> }
      </div>
      <dl class="dl two">
        <div><dt>Fecha límite (registrada expresamente)</dt><dd><b>{{ fdl(a.fechaLimite) }}</b>{{ a.hora ? ', ' + a.hora : '' }}</dd></div>
        <div><dt>Referencia de cómputo</dt><dd>{{ a.computo || 'Fecha expresa' }}</dd></div>
        <div><dt>Responsable</dt><dd><span [spWho]="a.responsableId"></span></dd></div>
        <div><dt>Recordatorios</dt><dd>{{ recordatorios }}</dd></div>
        @if (a.lugar) { <div style="grid-column:1/-1"><dt>Lugar</dt><dd>{{ a.lugar }}</dd></div> }
        <div style="grid-column:1/-1"><dt>Expediente</dt><dd><a class="mono b" href="" (click)="$event.preventDefault(); irExpediente(false)">{{ a.expediente }}</a> · {{ a.asuntoExpediente }}</dd></div>
      </dl>
      @if (cumplida) {
        <div class="alert ok mt12"><svg spIc="checkcircle"></svg><div class="small">Cumplida el {{ fd(a.fechaCumplida) }}.</div></div>
      }
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="irExpediente(true)"><svg spIc="folder"></svg>Ir al expediente</button>
      <span class="sp"></span>
      @if (!cumplida) {
        <button type="button" class="btn" (click)="reprogramar()"><svg spIc="calendar"></svg>Reprogramar</button>
        <button type="button" class="btn pri" (click)="cumplir()"><svg spIc="check"></svg>Registrar cumplimiento</button>
      } @else {
        <button type="button" class="btn" (click)="d.cerrar()">Cerrar</button>
      }
    </div>
  `,
})
export class DetalleActividad {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosActividad, boolean>;
  private readonly dialogos = inject(Dialogos);
  private readonly router = inject(Router);
  protected readonly a = this.d.datos.actividad;
  protected readonly est = ESTADOS_AG[estadoAg(this.a)];
  protected readonly cumplida = estadoAg(this.a) === 'cumplida';
  /** «3 d, 1 d antes · correo corporativo», como el prototipo. */
  protected readonly recordatorios = this.a.recordatorios.length
    ? [...this.a.recordatorios].sort((x, y) => y - x).map(r => r + ' d').join(', ') + ' antes · correo corporativo'
    : 'Sin recordatorios';
  protected readonly fd = fd;
  protected readonly fdl = fdl;

  /** El botón lleva a «Actuaciones y plazos»; el código, al expediente. */
  protected irExpediente(plazos: boolean): void {
    this.d.cerrar();
    void this.router.navigateByUrl('/expediente/' + this.a.expediente + (plazos ? '?tab=plazos' : ''));
  }

  protected async reprogramar(): Promise<void> {
    this.d.cerrar();
    const r = await this.dialogos.abrir<ActividadDto>(ProgramarActividad, { editar: this.a }, { pestana: 'Reprogramar actividad', icono: 'calendar' }).resultado;
    this.d.datos.alCambiar?.(!!r);
  }

  protected async cumplir(): Promise<void> {
    this.d.cerrar();
    const r = await this.dialogos.abrir<ActividadDto>(CumplirActividad, this.a, { pestana: 'Registrar cumplimiento', icono: 'check' }).resultado;
    this.d.datos.alCambiar?.(!!r);
  }
}
