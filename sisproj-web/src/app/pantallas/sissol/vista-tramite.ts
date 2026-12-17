import { Component, computed, inject, signal } from '@angular/core';
import { mensajeError } from '../../nucleo/api/http';
import { DocumentoSissol, FichaTramite } from '../../nucleo/api/modelos';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { fdt } from '../../nucleo/formato/formato';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { FuenteDocumento, Visor } from '../../nucleo/ui/visor';
import { Descartar } from './descartar';

export interface DatosVistaTramite {
  emtrId: number;
  /** Al pie, «Descartar» (Pendientes, Bandeja sissol). */
  descartar?: boolean;
  /** Al pie, «Desvincular trámite» (documentos del expediente). */
  desvincular?: boolean;
  /** Al pie, un botón para elegir este trámite (Crear o vincular). */
  usar?: string;
}

/** Respuesta: 'usar' o 'desvincular' (lo hace quien abrió la vista); el descarte se resuelve aquí mismo. */
export type RespuestaVistaTramite = 'usar' | 'desvincular' | undefined;

/**
 * Vista previa de un trámite de sissol: a la izquierda la ficha con los campos de sissol (Tarea, Estado, Anterior/actual…),
 * a la derecha el adjunto elegido. Solo muestra; el trámite se elige en su fila.
 */
@Component({
  selector: 'sp-vista-tramite',
  imports: [MdlH, Icono, Visor],
  host: { class: 'mdl xl alto vis2 mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH><span titulo>Trámite <span class="mono">{{ f()?.tramite?.numeroTramite || '…' }}</span></span></div>
    <div class="mdl-b">
      @if (f(); as f) {
        <div class="row" style="align-items:flex-start;gap:16px;flex-wrap:wrap">
          <div class="sis-ficha vis-izq">
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Tarea:</span><span class="sf-v mono">{{ f.tramite.tareaVigente ?? '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">Estado:</span><span class="sf-v">{{ f.tramite.estadoTarea || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">Anterior/actual:</span><span class="sf-v mono">{{ f.tramite.anteriorActual || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">F. Asignación:</span><span class="sf-v">{{ fdt(f.tramite.fechaAsignacion) }}</span></div>
              <div class="sf-row"><span class="sf-k">F. Recepción:</span><span class="sf-v">{{ fdt(f.tramite.fechaRecepcion) }}</span></div>
            </div>
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Trámite:</span><span class="sf-v mono b">{{ f.tramite.numeroTramite }}</span></div>
              <div class="sf-row"><span class="sf-k">Fecha:</span><span class="sf-v">{{ fdt(f.tramite.fechaIngreso) }}</span></div>
              <div class="sf-row"><span class="sf-k">N. Oficio:</span><span class="sf-v mono">{{ f.tramite.numeroOficio || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">Entrada:</span><span class="sf-v">{{ f.tramite.tipoEntrada || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">Documento:</span><span class="sf-v">{{ f.tramite.tipoDocumento || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">Agencia:</span><span class="sf-v">{{ f.tramite.agencia || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">Asunto:</span><span class="sf-v">{{ f.tramite.asunto }}</span></div>
              <div class="sf-row"><span class="sf-k">Proceso:</span><span class="sf-v">{{ f.tramite.procesoSissol || '—' }}</span></div>
            </div>
            <div class="sf-sec"><div class="sf-row"><span class="sf-k">Solicitante – Nombre:</span><span class="sf-v">{{ f.tramite.solicitante || '—' }}</span></div></div>
            <div class="sf-sec">
              <div class="sf-k mb4">Sumilla / Comentarios:</div>
              @if (f.sumillas.length) {
                <ul class="sf-list">@for (s of f.sumillas; track $index) {<li><span class="mono">{{ (s.usuario || '').toLowerCase() }}</span>: {{ s.sumilla }}</li>}</ul>
              } @else {
                <div class="small muted">Sin sumillas.</div>
              }
            </div>
            <div class="sf-sec">
              <div class="sf-k mb4">Adjuntos:</div>
              @if (f.adjuntos.length) {
                <ol class="sf-list sf-adj">
                  @for (x of f.adjuntos; track x.etadId) {
                    <li class="click" [class.pv-on]="sel()?.etadId === x.etadId" (click)="sel.set(x)">{{ x.nombre }} <span class="muted">· {{ fdt(x.fechaRegistro) }}</span></li>
                  }
                </ol>
              } @else {
                <div class="small muted">Sin adjuntos.</div>
              }
            </div>
          </div>
          <div class="pnl vis-der">
            @if (sel(); as x) {
              <div class="pnl-h"><h3><svg spIc="eye"></svg>{{ x.nombre }}</h3></div>
            }
            <sp-visor [fuente]="fuente()" />
          </div>
        </div>
      } @else if (error()) {
        <div class="alert bad"><svg spIc="xcircle"></svg><div>{{ error() }}</div></div>
      } @else {
        <div class="small muted"><span class="spin"></span> Consultando sissol…</div>
      }
    </div>
    @if (d.datos.descartar || d.datos.desvincular || d.datos.usar) {
      <div class="mdl-f">
        <span class="sp"></span>
        @if (d.datos.descartar && f()?.tramite?.vinculacion === 'Sin vincular') {
          <button type="button" class="btn" (click)="descartar()"><svg spIc="ban"></svg>Descartar</button>
        }
        @if (d.datos.desvincular) {
          <button type="button" class="btn" (click)="d.cerrar('desvincular')"><svg spIc="link"></svg>Desvincular trámite</button>
        }
        @if (d.datos.usar) {
          <button type="button" class="btn pri" (click)="d.cerrar('usar')"><svg spIc="check"></svg>{{ d.datos.usar }}</button>
        }
      </div>
    }
  `,
})
export class VistaTramite {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosVistaTramite, RespuestaVistaTramite>;
  private readonly api = inject(SissolApi);
  private readonly dialogos = inject(Dialogos);
  protected readonly f = signal<FichaTramite | null>(null);
  protected readonly error = signal('');
  protected readonly sel = signal<DocumentoSissol | null>(null);
  protected readonly fdt = fdt;
  protected readonly fuente = computed<FuenteDocumento | null>(() => {
    const x = this.sel();
    return x ? { nombre: x.nombre, cargar: () => this.api.documento(x.emtrId, x.etadId) } : null;
  });

  constructor() {
    this.api.ficha(this.d.datos.emtrId).then(
      f => {
        this.f.set(f);
        this.sel.set(f.adjuntos[0] ?? null);
        this.d.titulo.set('Trámite ' + f.tramite.numeroTramite);
      },
      e => this.error.set(mensajeError(e, 'No se pudo consultar el trámite en sissol.')),
    );
  }

  protected descartar(): void {
    const t = this.f()!.tramite;
    this.d.cerrar();
    this.dialogos.abrir(Descartar, { tramites: [{ emtrId: t.emtrId, numero: t.numeroTramite, asunto: t.asunto }], rapido: true });
  }
}
