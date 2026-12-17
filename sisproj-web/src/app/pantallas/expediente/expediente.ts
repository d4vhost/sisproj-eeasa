import { Component, computed, effect, inject, untracked } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { dd, fd, pl } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Venc, Vacio, Who, claseEstado } from '../../nucleo/ui/presentacion';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { Sesion } from '../../nucleo/sesion/sesion';
import { TabActuaciones } from './actuaciones';
import { ALIAS, ExpedienteCtx, PESTANAS, Pestana } from './contexto';
import { TabDatos } from './datos';
import { CambiosSinGuardar } from './dialogos-exp';
import { TabDocumentos } from './documentos';
import { imprimirExpediente } from './impresion';
import { LineaTiempo } from './linea-tiempo';
import { TabResolucion } from './resolucion';
import { TabResumen } from './resumen';

const PRIO: Record<string, string> = { Urgente: 'bad', Alta: 'warn', Media: 'neu', Baja: 'outline' };

/**
 * Expediente abierto (ventana «.xwin»): encabezado fijo (proceso, estado, prioridad, asunto, Nº de causa, responsable, apertura y
 * próxima actividad), 6 pestañas y, al pie, el único «Guardar cambios» de lo editado en «Datos y partes».
 */
@Component({
  selector: 'sp-expediente',
  imports: [Icono, Who, Venc, Vacio, WinCtl, TabResumen, TabDatos, TabDocumentos, TabActuaciones, LineaTiempo, TabResolucion],
  hostDirectives: [VentanaHost],
  providers: [ExpedienteCtx],
  host: { class: 'xwin' },
  template: `
    @if (x.det(); as d) {
      @let e = d.resumen;
      <div class="dh">
        <div class="dh-top"><span class="dh-tt">Expediente: <b class="mono">{{ e.codigo }}</b></span><span class="sp"></span><span spWinCtl></span></div>
        <div class="dh-bar">
          <span class="mtag box"><i [style.background]="x.proceso()?.color"></i>{{ x.proceso()?.nombre }}</span>
          <span [class]="'bdg ' + claseEstado(e.estado)">{{ e.estado }}</span>
          @if (PRIO[e.prioridad]) { <span [class]="'bdg nodot ' + PRIO[e.prioridad]">{{ e.prioridad }}</span> }
          @if (!d.editable && !d.puedeReabrir) { <span class="bdg outline nodot" title="Solo el responsable, colaboradores o la dirección pueden editar"><svg spIc="lock"></svg>Solo lectura</span> }
          <span class="sp"></span>
          <div class="dh-acts">
            <button type="button" class="btn sm" title="Imprimir el expediente completo, con toda su información" (click)="imprimir()"><svg spIc="printer"></svg>Imprimir expediente</button>
          </div>
        </div>
        <h1>{{ e.asunto }}</h1>
        <div class="dh-meta m4 dh-m5">
          <div><div class="k">{{ x.campoCausa() ? 'Número de causa' : 'Nº de causa o referencia' }}</div><div class="v mono" [title]="e.numCausa || ''">{{ e.numCausa || 'Pendiente de asignar' }}</div></div>
          <div><div class="k">Responsable</div><div class="v"><span [spWho]="e.responsableId"></span></div></div>
          <div><div class="k">Fecha de apertura</div><div class="v">{{ fd(e.fechaApertura) }}<span class="muted" style="font-weight:500"> · hace {{ hace() }} d</span></div></div>
          <div>
            <div class="k">Próxima actividad</div>
            <div class="v row" style="flex-wrap:nowrap;gap:10px;min-width:0" [title]="e.proximaActividad || ''">
              @if (e.proximaFecha && !x.archivado()) {
                <span class="ellipsis">{{ e.proximaActividad }}<span class="muted" style="font-weight:500"> · {{ fd(e.proximaFecha) }}{{ e.proximaHora ? ' ' + e.proximaHora : '' }}</span></span>
                <span class="nowrap" style="flex:none"><span [spVenc]="e.proximaFecha"></span></span>
              } @else {
                <span class="venc none">Sin plazos</span>
              }
            </div>
          </div>
        </div>
        @if (x.archivado()) {
          <div class="dh-alert ok"><svg spIc="archive"></svg><span><b>Expediente archivado.</b></span></div>
        } @else if (x.vencidas().length; as n) {
          @let v = x.vencidas()[0];
          <div class="dh-alert bad">
            <svg spIc="alert"></svg>
            <span><b>{{ n }} actividad{{ n > 1 ? 'es' : '' }} vencida{{ n > 1 ? 's' : '' }}:</b> {{ v.descripcion }} ({{ fd(v.fechaLimite) }}{{ v.hora ? ' ' + v.hora : '' }})</span>
            <a href="" style="margin-left:auto;font-weight:600" (click)="ir('actuaciones', $event)">Ver plazos</a>
          </div>
        }
        <div class="tabs" role="tablist">
          @for (t of PESTANAS; track t[0]) {
            <a class="tab" [class.on]="x.pestana() === t[0]" role="tab" href="" style="text-decoration:none" [attr.aria-selected]="x.pestana() === t[0]"
               [title]="t[3] + (t[0] === 'actuaciones' && x.pendientesAct().length ? ' · ' + pl(x.pendientesAct().length, 'plazo pendiente', 'plazos pendientes') : '')"
               (click)="ir(t[0], $event)">{{ rotulo(t[0], t[1]) }}@if (cuenta(t[0]); as n) {<span class="n" [class.red]="t[0] === 'actuaciones' && x.vencidas().length">{{ n }}</span>}</a>
          }
        </div>
      </div>
      <div class="page" id="dtab" style="padding-top:14px">
        @switch (x.pestana()) {
          @case ('resumen') { <sp-xp-resumen /> }
          @case ('datos') { <sp-xp-datos /> }
          @case ('docs') { <sp-xp-documentos /> }
          @case ('actuaciones') { <sp-xp-actuaciones /> }
          @case ('historial') { <sp-linea-tiempo id="tl-host" class="xf xf-sc" [eventos]="d.historial" [codigo]="e.codigo" [proxima]="proxima()" [documentos]="d.documentos" [tramites]="d.tramites" /> }
          @case ('resolucion') { <sp-xp-resolucion /> }
        }
      </div>
      @if (x.activo()) {
        <div class="xw-foot">
          <div class="xw-st">
            @if (x.pendientes().length) {
              <span class="xw-pend"><svg spIc="alert"></svg><span>Cambios sin guardar en <b>Datos y partes</b>: {{ x.pendientes().join(', ') }}</span></span>
            } @else {
              <span class="muted">Sin cambios pendientes</span>
            }
          </div>
          <span class="sp"></span>
          <button type="button" class="btn" title="Guarda los cambios hechos en el expediente" [disabled]="!x.pendientes().length || x.guardando()" (click)="x.guardar()">
            <svg spIc="save"></svg>Guardar cambios
          </button>
        </div>
      }
    } @else {
      <div class="dh"><div class="dh-top"><span class="dh-tt">Expediente: <b class="mono">{{ x.codigo() }}</b></span><span class="sp"></span><span spWinCtl></span></div></div>
      <div class="page" id="dtab" style="padding-top:14px">
        @if (x.error()) {
          <sp-vacio icono="alert" titulo="No se pudo abrir el expediente" [texto]="x.error()" />
        } @else {
          <div class="sp-vmsg" style="padding:40px;text-align:center"><span class="spin"></span> Cargando expediente…</div>
        }
      </div>
    }
  `,
})
export class ExpedientePantalla {
  protected readonly x = inject(ExpedienteCtx);
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly cat = inject(CatalogoServicio);
  private readonly sesion = inject(Sesion);
  private readonly dialogos = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  protected readonly PESTANAS = PESTANAS;
  protected readonly PRIO = PRIO;
  protected readonly fd = fd;
  protected readonly pl = pl;
  protected readonly claseEstado = claseEstado;
  protected readonly hace = computed(() => Math.max(0, -dd(this.x.e()?.fechaApertura ?? '')));
  /** Próxima actividad (evento futuro al inicio de la línea de tiempo). */
  protected readonly proxima = computed(() => {
    const e = this.x.e();
    return e?.proximaFecha && !this.x.archivado() ? { fecha: e.proximaFecha, hora: e.proximaHora, titulo: e.proximaActividad ?? '', tipo: e.proximaTipo ?? '' } : null;
  });

  constructor() {
    // cada entrada por enlace: el expediente y la pestaña (?tab=, ?edit=1 → Datos y partes, ?hl= resalta una actividad)
    effect(() => {
      const r = this.v.ruta();
      untracked(() => {
        const cod = r.args[0] ?? '';
        const tq = ALIAS[r.q['tab']] ?? r.q['tab'];
        const nuevo = cod !== this.x.codigo();
        const tab: Pestana = r.q['edit'] ? 'datos' : PESTANAS.some(t => t[0] === tq) ? (tq as Pestana) : nuevo ? 'resumen' : this.x.pestana();
        this.x.resaltar.set(r.q['hl'] ? +r.q['hl'] : null);
        if (nuevo) {
          this.x.codigo.set(cod);
          this.x.det.set(null);
          void this.x.cargar();
        }
        this.x.pestana.set(tab);
        if (r.q['tab'] !== tab || Object.keys(r.q).length > 1) {
          this.vs.actualizarHref(this.v, { tab });
        }
      });
    });
    // la pestaña elegida queda en la dirección de la ventana (#/expediente/X?tab=docs)
    effect(() => {
      const t = this.x.pestana();
      untracked(() => {
        if (this.x.codigo() && this.v.ruta().q['tab'] !== t) {
          this.vs.actualizarHref(this.v, { tab: t });
        }
      });
    });
    // al volver al frente se vuelve a leer (otra ventana pudo cambiarlo)
    let frente = false;
    effect(() => {
      const f = this.vs.actual() === this.v.clave;
      if (f && !frente && untracked(() => !!this.x.det())) {
        void this.x.cargar();
      }
      frente = f;
    });
    this.v.antesDeCerrar = () => this.antesDeCerrar();
  }

  protected rotulo(k: Pestana, l: string): string {
    return k === 'resolucion' && this.x.esFis() ? 'Reparación y resolución' : l;
  }

  protected cuenta(k: Pestana): number | null {
    const d = this.x.det();
    if (!d) return null;
    if (k === 'docs') return d.tramites.length + this.x.externos().length;
    if (k === 'actuaciones') return this.x.pendientesAct().length || null;
    return null;
  }

  protected ir(t: Pestana, ev?: Event): void {
    ev?.preventDefault();
    this.x.pestana.set(t);
  }

  protected imprimir(): void {
    const d = this.x.det();
    if (d) {
      imprimirExpediente(d, this.cat, this.sesion.perfil(), () => this.avisos.error('No se pudo abrir la impresión', 'Intente de nuevo'));
    }
  }

  /** Al cerrar con cambios sin guardar: se pregunta (seguir editando, descartar o guardar y cerrar). */
  private async antesDeCerrar(): Promise<boolean> {
    const p = this.x.pendientes();
    if (!p.length) return true;
    const r = await this.dialogos.abrir<'seg' | 'des' | 'gua'>(CambiosSinGuardar, { codigo: this.x.codigo(), secciones: p }, { fija: true, icono: 'alert' }).resultado;
    if (r === 'des') {
      this.x.descartar();
      return true;
    }
    if (r === 'gua') {
      return this.x.guardar();
    }
    this.vs.enfocar(this.v);
    this.ir('datos');
    return false;
  }
}
