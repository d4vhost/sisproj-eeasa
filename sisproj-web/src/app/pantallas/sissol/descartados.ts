import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { mensajeError } from '../../nucleo/api/http';
import { TramiteFila } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { fd, pl, rel } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador } from '../../nucleo/ui/presentacion';
import { Solo } from '../../nucleo/ui/solo';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { VistaTramite } from './vista-tramite';

const POR_PAGINA = 10;

/**
 * Trámites sissol descartados (no requieren seguimiento). Misma ventana que Pendientes: buscador por número de trámite,
 * 10 filas fijas y el último descartado primero. Doble clic: el trámite con sus adjuntos; «Volver a pendientes» lo reactiva.
 */
@Component({
  selector: 'sp-descartados',
  imports: [Icono, Paginador, Solo, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page pend wcen' },
  template: `
    <div class="ph"><div><h1>Trámites sissol descartados</h1></div><span spWinCtl></span></div>
    <section class="pnl">
      <div class="toolbar">
        <div class="inp-ic" style="flex:1 1 auto;width:auto">
          <svg spIc="search"></svg>
          <input class="inp mono" spSolo="numg" placeholder="Buscar por número de trámite…" aria-label="Buscar por número de trámite" autocomplete="off"
                 [value]="q()" (input)="buscar($any($event.target).value)" />
        </div>
      </div>
      <div class="tbl-wrap">
        <table class="tbl compact dash-tbl pend-tbl">
          <colgroup><col style="width:190px" /><col class="hide-sm" style="width:260px" /><col /><col class="hide-sm" style="width:250px" /><col class="hide-sm" style="width:120px" /><col style="width:162px" /></colgroup>
          <thead><tr><th>Trámite · N. Oficio</th><th class="hide-sm">Solicitante – Nombre</th><th>Asunto</th><th class="hide-sm">Motivo del descarte</th><th class="hide-sm">Fecha</th><th>Acciones</th></tr></thead>
          <tbody>
            @for (s of filas(); track s.emtrId) {
              <tr [class.sel]="sel() === s.emtrId" (click)="sel.set(s.emtrId)" (dblclick)="ver(s, $event)">
                <td><div class="mono b" style="color:var(--brand-700)">{{ s.numeroTramite }}</div><div class="sub2 mono ellipsis">{{ s.numeroOficio || 'Sin N. Oficio' }}</div></td>
                <td class="hide-sm"><div class="clamp2" [title]="s.solicitante || ''">{{ s.solicitante }}</div></td>
                <td><div class="ellipsis" [title]="s.asunto || ''">{{ s.asunto }}</div><div class="sub2 row gap4"><svg spIc="clip"></svg>{{ pl(s.numAdjuntos, 'adjunto') }}</div></td>
                <td class="hide-sm">
                  <div class="ellipsis" [title]="motivoCompleto(s)">{{ s.motivo || '—' }}</div>
                  @if (quien(s)) { <div class="sub2 ellipsis">{{ quien(s) }}</div> }
                </td>
                <td class="nowrap hide-sm">{{ rel(s.fechaIngreso) }}<div class="sub2">{{ s.fechaIngreso?.slice(11, 16) }}</div></td>
                <td><button type="button" class="btn xs" [disabled]="trabajando() === s.emtrId" (click)="volver(s, $event)"><svg spIc="undo"></svg>Volver a pendientes</button></td>
              </tr>
            }
            @for (x of vacias(); track $index) { <tr class="vac"><td></td><td></td><td></td><td></td><td></td><td></td></tr> }
          </tbody>
        </table>
      </div>
      <sp-paginador [pagina]="pagina()" [tamano]="10" [total]="total()" que="trámites" singular="trámite"
                    [vacio]="q() ? 'Ningún trámite coincide con «' + q() + '»' : 'Sin trámites descartados'" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
    </section>
  `,
})
export class Descartados {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(SissolApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly cont = inject(Contadores);

  protected readonly q = signal('');
  protected readonly pagina = signal(1);
  protected readonly sel = signal<number | null>(null);
  protected readonly trabajando = signal<number | null>(null);
  protected readonly filas = signal<TramiteFila[]>([]);
  protected readonly total = signal(0);
  protected readonly vacias = computed(() => Array(Math.max(0, POR_PAGINA - this.filas().length)));
  private t: ReturnType<typeof setTimeout> | undefined;

  protected readonly rel = rel;
  protected readonly pl = pl;

  constructor() {
    effect(() => {
      this.pagina();
      this.cont.pendientes();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
  }

  async cargar(): Promise<void> {
    try {
      const p = await this.api.descartados(this.q(), this.pagina(), POR_PAGINA);
      this.filas.set(p.contenido);
      this.total.set(p.total);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron leer los trámites descartados'));
    }
  }

  protected buscar(v: string): void {
    this.q.set(v.trim());
    clearTimeout(this.t);
    this.t = setTimeout(() => (this.pagina() !== 1 ? this.pagina.set(1) : void this.cargar()), 200);
  }

  protected quien(s: TramiteFila): string {
    return [s.descartadoPor ?? '', s.fechaDescarte ? fd(s.fechaDescarte) : ''].filter(Boolean).join(' · ');
  }

  protected motivoCompleto(s: TramiteFila): string {
    return [s.motivo, s.comentario].filter(Boolean).join(' · ');
  }

  protected ver(s: TramiteFila, e: MouseEvent): void {
    if ((e.target as HTMLElement).closest('a,button,input,select')) {
      return;
    }
    getSelection()?.removeAllRanges();
    this.dialogos.abrir(VistaTramite, { emtrId: s.emtrId }, { pestana: 'Trámite ' + s.numeroTramite, icono: 'inbox' });
  }

  protected async volver(s: TramiteFila, e: Event): Promise<void> {
    e.stopPropagation();
    this.trabajando.set(s.emtrId);
    try {
      await this.api.reactivar(s.emtrId);
      this.avisos.ok('Trámite devuelto', `${s.numeroTramite} · ${s.estadoCalculado === 'EN TRAMITE' ? 'Pendientes › Trámites sissol por clasificar' : 'Bandeja sissol › Sin vincular'}`);
      this.cont.refrescar();
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo devolver el trámite'));
    } finally {
      this.trabajando.set(null);
    }
  }
}
