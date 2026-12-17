import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExternosApi } from '../../nucleo/api/externos.api';
import { mensajeError } from '../../nucleo/api/http';
import { ArchivoDto, ExternoDto } from '../../nucleo/api/modelos';
import { fd, iconoDoc } from '../../nucleo/formato/formato';
import { DIALOGO, DialogoRef, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Copiar, Who } from '../../nucleo/ui/presentacion';
import { FuenteDocumento, Visor } from '../../nucleo/ui/visor';

export interface DatosVistaExterno {
  codigo: string;
  /** Solo para ver: sin «Vincular a expediente» ni «Crear expediente». */
  soloVer?: boolean;
}

/** Respuesta: 'vincular' o 'crear' (lo resuelve quien abrió la vista). */
export type RespuestaVistaExterno = 'vincular' | 'crear' | undefined;

/**
 * Documento externo: a la izquierda sus datos y adjuntos, a la derecha el adjunto elegido. Se cierra con la × de arriba;
 * abajo solo van las acciones (si está sin vincular).
 */
@Component({
  selector: 'sp-documento-externo',
  imports: [RouterLink, MdlH, Icono, Copiar, Who, Visor],
  host: { class: 'mdl xl cor vis2 mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Documento externo" [sub]="sub()"></div>
    <div class="mdl-b">
      @if (c(); as c) {
        <div class="row" style="align-items:flex-start;gap:16px;flex-wrap:wrap">
          <div class="vis-izq">
            <dl class="dl">
              <div><dt>Nº de oficio</dt><dd><span class="cpv"><span class="mono b">{{ c.numOficio || '—' }}</span><button spCopiar [spCopiar]="c.numOficio" etiqueta="Nº de oficio"></button></span></dd></div>
              <div><dt>Remitente</dt><dd>{{ c.remitente }}</dd></div>
              <div><dt>Correo del remitente</dt><dd class="mono">{{ c.correoRemitente || '—' }}</dd></div>
              <div><dt>Asunto</dt><dd>{{ c.asunto }}</dd></div>
              <div><dt>Registrado por</dt><dd><span [spWho]="c.registradoPor"></span></dd></div>
              @if (c.expediente) {
                <div><dt>Expediente</dt><dd><a class="mono" [routerLink]="['/expediente', c.expediente]" [queryParams]="{ tab: 'docs' }" (click)="d.cerrar()">{{ c.expediente }}</a>@if (c.relacion) { · {{ c.relacion }} }</dd></div>
              }
            </dl>
            <div class="small b mt12 mb8">Adjuntos <span class="bdg dashed nodot">{{ c.adjuntos.length }}</span></div>
            <div class="pnl">
              @for (a of c.adjuntos; track a.id) {
                <div class="li click" style="align-items:center;padding:8px 12px" [class.pv-on]="sel()?.id === a.id" (click)="sel.set(a)">
                  <div [class]="'icn ' + iconoDoc(a.nombre)[0]" style="width:26px;height:26px"><svg [spIc]="iconoDoc(a.nombre)[1]"></svg></div>
                  <div class="grow small b ellipsis">{{ a.nombre }}</div><svg spIc="eye"></svg>
                </div>
              } @empty {
                <div class="small muted" style="padding:10px 12px">Sin adjuntos.</div>
              }
            </div>
          </div>
          <div class="pnl vis-der">
            @if (sel(); as a) { <div class="pnl-h"><h3><svg spIc="eye"></svg>{{ a.nombre }}</h3></div> }
            <sp-visor [fuente]="fuente()" />
          </div>
        </div>
      } @else if (error()) {
        <div class="alert bad"><svg spIc="xcircle"></svg><div>{{ error() }}</div></div>
      } @else {
        <div class="small muted"><span class="spin"></span> Cargando…</div>
      }
    </div>
    @if (c()?.estado === 'SIN_VINCULAR' && !d.datos.soloVer) {
      <div class="mdl-f">
        <span class="sp"></span>
        <button type="button" class="btn" (click)="d.cerrar('vincular')"><svg spIc="link"></svg>Vincular a expediente</button>
        <button type="button" class="btn pri" (click)="d.cerrar('crear')"><svg spIc="plus"></svg>Crear expediente</button>
      </div>
    }
  `,
})
export class DocumentoExterno {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosVistaExterno, RespuestaVistaExterno>;
  private readonly api = inject(ExternosApi);
  protected readonly c = signal<ExternoDto | null>(null);
  protected readonly error = signal('');
  protected readonly sel = signal<ArchivoDto | null>(null);
  protected readonly iconoDoc = iconoDoc;
  protected readonly sub = computed(() => {
    const c = this.c();
    return c ? `${c.remitente} · ${fd(c.fechaRecepcion)} ${c.fechaRecepcion.slice(11, 16)}` : '';
  });
  protected readonly fuente = computed<FuenteDocumento | null>(() => {
    const a = this.sel();
    const c = this.c();
    return a && c ? { nombre: a.nombre, cargar: () => this.api.adjunto(c.codigo, a.id) } : null;
  });

  constructor() {
    this.api.detalle(this.d.datos.codigo).then(
      c => {
        this.c.set(c);
        this.sel.set(c.adjuntos[0] ?? null);
        this.d.titulo.set('Documento externo · ' + (c.numOficio || c.remitente));
      },
      e => this.error.set(mensajeError(e, 'No se pudo leer el documento externo.')),
    );
  }
}
