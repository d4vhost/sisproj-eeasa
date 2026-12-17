import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ActividadesApi } from '../../nucleo/api/actividades.api';
import { mensajeError } from '../../nucleo/api/http';
import { ActividadDto, TramiteFila } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { dd, fd, pl, rel } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador } from '../../nucleo/ui/presentacion';
import { Solo } from '../../nucleo/ui/solo';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { ElegirTramite } from './elegir-tramite';

const POR_PAGINA = 10;

/**
 * «Pendientes»: una sección a la vez, como en la SISSOL. Las dos tablas tienen siempre 10 filas del mismo alto;
 * un clic marca la fila y el doble clic lleva al trámite (abrir en la bandeja o descartar) o a la actividad del expediente.
 */
@Component({
  selector: 'sp-pendientes',
  imports: [RouterLink, Icono, Paginador, Solo, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page pend wcen' },
  template: `
    <div class="ph"><div><h1>Pendientes</h1></div><span spWinCtl></span></div>
    <section class="pnl">
      <div class="tabs" style="padding:0 8px">
        <button type="button" class="tab" [class.on]="tab() === 'sis'" (click)="tab.set('sis')">Trámites sissol por clasificar<span class="n">{{ cont.pendientes().porClasificar }}</span></button>
        <button type="button" class="tab" [class.on]="tab() === 'aten'" (click)="tab.set('aten')">Requiere atención<span class="n">{{ cont.pendientes().atencion }}</span></button>
      </div>
      @if (tab() === 'sis') {
        <div class="toolbar">
          <div class="inp-ic" style="flex:1 1 auto;width:auto">
            <svg spIc="search"></svg>
            <input class="inp mono" spSolo="numg" [value]="q()" placeholder="Buscar por número de trámite…" aria-label="Buscar por número de trámite…" autocomplete="off" (input)="buscar($any($event.target).value)" />
          </div>
          <a class="btn" routerLink="/sissol" [queryParams]="{ f: 'Sin vincular' }"><svg spIc="inbox"></svg>Abrir bandeja sissol</a>
        </div>
        <div class="tbl-wrap">
          <table class="tbl compact dash-tbl pend-tbl">
            <colgroup><col style="width:190px" /><col class="hide-sm" style="width:320px" /><col /><col class="hide-sm" style="width:130px" /></colgroup>
            <thead><tr><th>Trámite · N. Oficio</th><th class="hide-sm">Solicitante – Nombre</th><th>Asunto</th><th class="hide-sm">Fecha</th></tr></thead>
            <tbody>
              @for (s of tramites(); track s.emtrId) {
                <tr [class.sel]="sel() === 's' + s.emtrId" (click)="sel.set('s' + s.emtrId)" (dblclick)="elegir(s)">
                  <td><div class="mono b" style="color:var(--brand-700)">{{ s.numeroTramite }}</div><div class="sub2 mono ellipsis">{{ s.numeroOficio || 'Sin N. Oficio' }}</div></td>
                  <td class="hide-sm"><div class="clamp2" [title]="s.solicitante || ''">{{ s.solicitante }}</div></td>
                  <td>
                    <div class="ellipsis" [title]="s.asunto || ''">{{ s.asunto }}</div>
                    <div class="sub2 row gap4"><svg spIc="clip"></svg>{{ s.numAdjuntos }} adjunto{{ s.numAdjuntos !== 1 ? 's' : '' }}</div>
                  </td>
                  <td class="nowrap hide-sm">{{ rel(s.fechaIngreso) }}<div class="sub2">{{ s.fechaIngreso?.slice(11, 16) }}</div></td>
                </tr>
              }
              @for (x of vaciasSis(); track $index) { <tr class="vac"><td></td><td></td><td></td><td></td></tr> }
            </tbody>
          </table>
        </div>
        <sp-paginador [pagina]="pagSis()" [tamano]="10" [total]="totalSis()" que="trámites" singular="trámite"
                      [vacio]="q() ? 'Ningún trámite coincide con «' + q() + '»' : 'Sin trámites por clasificar'"
                      (cambiar)="pagSis.set($event)" (actualizar)="cargarSis()" />
      } @else {
        <div class="toolbar">
          <span class="small muted">Actividades vencidas, de hoy y de los próximos 7 días</span><span class="sp"></span>
          <a class="btn" routerLink="/agenda"><svg spIc="calendar"></svg>Abrir agenda</a>
        </div>
        <div class="tbl-wrap">
          <table class="tbl compact dash-tbl pend-tbl">
            <colgroup><col style="width:120px" /><col /><col style="width:340px" /><col class="hide-sm" style="width:150px" /></colgroup>
            <thead><tr><th>Faltan</th><th>Actividad</th><th>Expediente</th><th class="hide-sm">Fecha límite</th></tr></thead>
            <tbody>
              @for (a of actividades(); track a.id) {
                <tr [class.sel]="sel() === 'a' + a.id" title="Doble clic para ir a la actividad en el expediente" (click)="sel.set('a' + a.id)" (dblclick)="irActividad(a)">
                  <td class="nowrap">
                    @let n = dias(a);
                    @if (n < 0) { <b>Vencida</b><div class="sub2">hace {{ pl(-n, 'día') }}</div> }
                    @else if (n === 0) { <b>Hoy</b><div class="sub2">vence hoy</div> }
                    @else { <b>{{ pl(n, 'día') }}</b><div class="sub2">por vencer</div> }
                  </td>
                  <td><div class="ellipsis" [title]="a.descripcion">{{ a.descripcion }}</div><div class="sub2">{{ a.tipo }}</div></td>
                  <td><div class="mono b nowrap">{{ a.expediente }}</div><div class="sub2 ellipsis" [title]="a.asuntoExpediente || ''">{{ a.asuntoExpediente }}</div></td>
                  <td class="nowrap hide-sm">{{ fd(a.fechaLimite) }}<div class="sub2">{{ a.hora || 'Sin hora' }}</div></td>
                </tr>
              }
              @for (x of vaciasAten(); track $index) { <tr class="vac"><td></td><td></td><td></td><td></td></tr> }
            </tbody>
          </table>
        </div>
        <sp-paginador [pagina]="pagAten()" [tamano]="10" [total]="totalAten()" que="actividades" singular="actividad"
                      vacio="No hay actividades vencidas ni próximas a vencer" (cambiar)="pagAten.set($event)" (actualizar)="cargarAten()" />
      }
    </section>
  `,
})
export class Pendientes {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly sissol = inject(SissolApi);
  private readonly acts = inject(ActividadesApi);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  protected readonly cont = inject(Contadores);

  protected readonly tab = signal<'sis' | 'aten'>(this.v.ruta().q['tab'] === 'aten' ? 'aten' : 'sis');
  protected readonly q = signal('');
  protected readonly sel = signal('');
  protected readonly pagSis = signal(1);
  protected readonly pagAten = signal(1);
  protected readonly tramites = signal<TramiteFila[]>([]);
  protected readonly totalSis = signal(0);
  protected readonly actividades = signal<ActividadDto[]>([]);
  protected readonly totalAten = signal(0);
  protected readonly vaciasSis = computed(() => Array(Math.max(0, POR_PAGINA - this.tramites().length)));
  protected readonly vaciasAten = computed(() => Array(Math.max(0, POR_PAGINA - this.actividades().length)));
  private t: ReturnType<typeof setTimeout> | undefined;

  protected readonly rel = rel;
  protected readonly fd = fd;
  protected readonly pl = pl;

  constructor() {
    // se lee al cambiar de página y, estando al frente, cuando cambian los contadores (se descartó un trámite, se cumplió una actividad…)
    effect(() => {
      this.pagSis();
      this.cont.pendientes();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargarSis());
      }
    });
    effect(() => {
      this.pagAten();
      this.cont.pendientes();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargarAten());
      }
    });
  }

  protected buscar(v: string): void {
    this.q.set(v.trim());
    clearTimeout(this.t);
    this.t = setTimeout(() => {
      if (this.pagSis() !== 1) {
        this.pagSis.set(1);
      } else {
        void this.cargarSis();
      }
    }, 200);
  }

  async cargarSis(): Promise<void> {
    try {
      const p = await this.sissol.porClasificar(this.q(), this.pagSis(), POR_PAGINA);
      this.tramites.set(p.contenido);
      this.totalSis.set(p.total);
      if (p.pagina !== this.pagSis() && p.total) {
        this.pagSis.set(p.pagina);
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron leer los trámites de sissol'));
    }
  }

  async cargarAten(): Promise<void> {
    try {
      const p = await this.acts.atencion(this.pagAten(), POR_PAGINA);
      this.actividades.set(p.contenido);
      this.totalAten.set(p.total);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron leer las actividades'));
    }
  }

  protected dias(a: ActividadDto): number {
    return dd(a.fechaLimite);
  }

  protected elegir(s: TramiteFila): void {
    getSelection()?.removeAllRanges();
    this.dialogos.abrir<boolean>(ElegirTramite, s).resultado.then(r => {
      if (r) {
        void this.cargarSis();
      }
    });
  }

  protected irActividad(a: ActividadDto): void {
    getSelection()?.removeAllRanges();
    void this.router.navigate(['/expediente', a.expediente], { queryParams: { tab: 'plazos', hl: a.id } });
  }
}
