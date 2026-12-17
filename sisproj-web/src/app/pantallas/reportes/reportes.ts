import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { EnvioReporte, ReportePagos, ReporteResumen } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { ReportesApi } from '../../nucleo/api/reportes.api';
import { MESL, dinero, fd, hoyIso, iso, pl } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { PnlCtl, WinCtl } from '../../nucleo/ventanas/win-ctl';
import { DatosEnvio, DatosExportar, DetalleVentana, EstadoReporte, ExportarDialogo, PagosVentana, ProgramarEnvio, rpFechas } from './ventanas';

/** Colores de los estados (los del prototipo). */
const COLOR_ESTADO: Record<string, string> = {
  'En trámite': '#2C6DA0', Pendiente: '#FF9C00', 'En espera de resolución': '#9400BF', Suspendido: '#999999', Resuelto: '#58AA00', Archivado: '#444444',
};
const TRIM = ['Primer', 'Segundo', 'Tercer', 'Cuarto'];

interface Periodo {
  id: string;
  t: string;
  desde: string;
  hasta: string;
}

/** Períodos que se pueden elegir: lo que va del año, el último trimestre completo, el mes actual y el año anterior. */
function periodos(hoy = hoyIso()): Periodo[] {
  const [y, m] = hoy.split('-').map(Number);
  const may = (s: string) => s[0].toUpperCase() + s.slice(1);
  const q = Math.floor((m - 1) / 3); // trimestre actual (0..3); el último completo es el anterior
  const qy = q === 0 ? y - 1 : y, qi = q === 0 ? 3 : q - 1;
  return [
    { id: 'anio', t: m === 1 ? `Enero ${y}` : `Enero – ${MESL[m - 1]} ${y}`, desde: `${y}-01-01`, hasta: hoy },
    { id: 'trim', t: `${TRIM[qi]} trimestre ${qy}`, desde: iso(new Date(qy, qi * 3, 1)), hasta: iso(new Date(qy, qi * 3 + 3, 0)) },
    { id: 'mes', t: `${may(MESL[m - 1])} ${y}`, desde: `${hoy.slice(0, 7)}-01`, hasta: hoy },
    { id: 'ant', t: `Año ${y - 1}`, desde: `${y - 1}-01-01`, hasta: `${y - 1}-12-31` },
  ];
}

/** Lo que se recuerda mientras la sesión esté abierta (como el prototipo: ST.rp). */
const recuerdo = { per: 'anio', proceso: '', pd: '', ph: '' };

/**
 * Consultas › Reportes jurídicos: indicadores de gestión para la Dirección y la Gerencia. Período y módulo arriba; seis recuadros
 * de cifras; por módulo, por estado y resultado; reparación integral; procesos pagados entre fechas y detalle (con sus ventanas);
 * «Programar envío» y «Exportar reporte» (Excel, CSV o el reporte mensual en PDF).
 */
@Component({
  selector: 'sp-reportes',
  imports: [Icono, PnlCtl, RouterLink, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page rp-page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Consultas</div>
        <h1>Reportes jurídicos</h1>
        <div class="sub">Indicadores de gestión para la Dirección y la Gerencia.</div>
      </div>
      <span spWinCtl></span>
    </div>
    <div class="toolbar rp-bar">
      <label class="small b" for="rp-p">Período</label>
      <select class="sel sm" id="rp-p" style="width:190px" (change)="per.set($any($event.target).value)">
        @for (p of periodos; track p.id) {<option [value]="p.id" [selected]="per() === p.id">{{ p.t }}</option>}
      </select>
      <label class="small b" for="rp-m">Módulo</label>
      <select class="sel sm" id="rp-m" style="width:170px" (change)="proceso.set($any($event.target).value)">
        <option value="">Todos los módulos</option>
        @for (p of cat.procesos(); track p.id) {<option [value]="p.id" [selected]="proceso() === p.id">{{ p.nombre }}</option>}
      </select>
      <span class="sp"></span>
      <button type="button" class="btn" (click)="programar()"><svg spIc="mail"></svg>{{ envio()?.programado ? 'Envío programado' : 'Programar envío' }}</button>
      <button type="button" class="btn" (click)="exportar()"><svg spIc="download"></svg>Exportar reporte</button>
    </div>
    <div id="rp-body">
    @if (r(); as r) {
      <div class="kpis rp-kpis">
        <div class="kpi rp-kpi"><div class="k"><svg spIc="folder"></svg>Expedientes</div><div class="v">{{ r.expedientes }}</div><div class="s">Registrados en el período</div></div>
        <div class="kpi rp-kpi"><div class="k"><svg spIc="clock"></svg>Activos</div><div class="v">{{ r.activos }}</div><div class="s">{{ r.expedientes ? pct(r.activos, r.expedientes) + '% del total' : 'Sin expedientes' }}</div></div>
        <div class="kpi rp-kpi"><div class="k"><svg spIc="checkcircle"></svg>Finalizados</div><div class="v">{{ r.finalizados }}</div><div class="s">Resueltos y archivados</div></div>
        <div class="kpi rp-kpi"><div class="k"><svg spIc="gavel"></svg>Resultado favorable</div><div class="v">{{ r.favorable != null ? r.favorable + ' %' : '—' }}</div><div class="s">{{ r.favorable != null ? 'De los finalizados' : 'Sin resultados registrados' }}</div></div>
        <div class="kpi rp-kpi" [class.bad]="r.vencidas > 0"><div class="k"><svg spIc="alarm"></svg>Actividades vencidas</div><div class="v">{{ r.vencidas }}</div><div class="s">Hoy, sin cumplir</div></div>
        <div class="kpi rp-kpi"><div class="k"><svg spIc="inbox"></svg>sissol sin seguimiento</div><div class="v">{{ r.sissolSinVincular }}</div><div class="s">Sin vincular</div></div>
      </div>
      <div class="rp-grid">
        <section class="pnl rp-fill">
          <div class="pnl-h"><h3>Expedientes por módulo</h3>
            <div class="acts"><span class="legend"><span><i class="lg-dot" style="background:#2C6DA0"></i>Activos</span><span><i class="lg-dot" style="background:#B7D7F3"></i>Finalizados</span></span></div>
          </div>
          <div class="pnl-b">
            @for (x of r.porProceso; track x.procesoId) {
              <div class="hbar" [style.opacity]="proceso() && proceso() !== x.procesoId ? 0.35 : null">
                <span class="row"><i style="width:8px;height:8px;border-radius:2px" [style.background]="cat.proceso(x.procesoId)?.color"></i>{{ x.nombre }}</span>
                <div class="tr"><i [style.width.%]="(x.activos / maxModulo()) * 100" style="background:#2C6DA0" [title]="'Activos: ' + x.activos"></i><i [style.width.%]="(x.finalizados / maxModulo()) * 100" style="background:#B7D7F3" [title]="'Finalizados: ' + x.finalizados"></i></div>
                <b class="right">{{ x.total }}</b>
              </div>
            }
          </div>
        </section>
        <section class="pnl rp-est">
          <div class="pnl-h"><h3>Expedientes por estado</h3><span spPnlCtl></span></div>
          <div class="pnl-b">
            <div class="stackbar mb12">@for (e of r.porEstado; track e.k) {<i [style.width.%]="totalEstados() ? (e.n / totalEstados()) * 100 : 0" [style.background]="color(e.k)" [title]="e.k + ': ' + e.n"></i>}</div>
            <table class="tbl dense">
              <tbody>
                @for (e of r.porEstado; track e.k) {
                  <tr><td style="width:20px"><i class="lg-dot" style="display:inline-block" [style.background]="color(e.k)"></i></td><td>{{ e.k }}</td><td class="right b">{{ e.n }}</td><td class="right muted" style="width:60px">{{ pct(e.n, totalEstados()) }} %</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
        <section class="pnl rp-fill">
          <div class="pnl-h"><h3>Resultado de los procesos finalizados</h3></div>
          <div class="pnl-b">
            @for (x of r.resultados; track x.k) {
              <div class="hbar"><span>{{ x.k }}</span><div class="tr"><i [style.width.%]="(x.n / r.conResultado) * 100" style="background:#2C6DA0" [title]="x.k + ': ' + x.n"></i></div><b class="right">{{ x.n }}</b></div>
            } @empty {
              <div class="small muted">Ningún proceso finalizado en el período tiene resultado registrado.</div>
            }
            @if (r.conResultado) {<div class="xs muted rp-nota">Sobre {{ pl(r.conResultado, 'proceso', 'procesos') }} con resolución registrada.</div>}
          </div>
        </section>
        <section class="pnl rp-fill">
          <div class="pnl-h"><h3>Reparación integral</h3>
            <div class="acts"><span class="legend"><span><i class="lg-dot" style="background:#2C6DA0"></i>Recuperado</span><span><i class="lg-dot" style="background:#B7D7F3"></i>Saldo</span></span></div>
          </div>
          <div class="pnl-b">
            <div class="rep-sum mb12">
              <div><div class="k">Monto fijado</div><div class="v">{{ dinero(r.reparacion.fijado) }}</div></div>
              <div><div class="k">Valor recuperado</div><div class="v">{{ dinero(r.reparacion.recuperado) }}</div></div>
              <div><div class="k">Saldo pendiente</div><div class="v">{{ dinero(r.reparacion.saldo) }}</div></div>
            </div>
            @for (x of r.reparacion.filas; track x.codigo) {
              <div class="hbar usd">
                <span class="mono small" [title]="x.asunto"><a class="nowrap" [routerLink]="'/expediente/' + x.codigo">{{ x.codigo }}</a></span>
                <div class="tr"><i [style.width.%]="(min(x.pagado, x.fijado || x.pagado) / maxRep()) * 100" style="background:#2C6DA0" [title]="'Recuperado: ' + dinero(x.pagado)"></i><i [style.width.%]="(x.saldo / maxRep()) * 100" style="background:#B7D7F3" [title]="'Saldo: ' + dinero(x.saldo)"></i></div>
                <b class="right small nowrap">{{ dinero(x.pagado) }}</b>
              </div>
            } @empty {
              <div class="small muted">Ningún expediente de Fiscalía tiene monto de reparación integral registrado.</div>
            }
            <div class="xs muted rp-nota">{{ pl(r.reparacion.filas.length, 'proceso', 'procesos') }} de Fiscalía a favor de la EEASA · {{ r.reparacion.fijado ? pct(r.reparacion.recuperado, r.reparacion.fijado) : 0 }} % recuperado.</div>
          </div>
        </section>
        <section class="pnl rp-res">
          <div class="pnl-h"><h3><svg spIc="dollar"></svg>Procesos pagados entre fechas</h3></div>
          <div class="pnl-b rp-kv">
            <div><span>Período</span><b>{{ rpFechas(pd(), ph()) }}</b></div>
            <div><span>Pagos registrados</span><b>{{ pagos()?.pagos ?? 0 }}</b></div>
            <div><span>Procesos pagados</span><b>{{ pagos()?.procesos ?? 0 }}</b></div>
            <div><span>Total recuperado</span><b>{{ dinero(pagos()?.total ?? 0) }}</b></div>
            <div><span>Último pago</span><b>{{ pagos()?.ultimoFecha ? fd(pagos()!.ultimoFecha) + ' · ' + pagos()!.ultimoCodigo : '—' }}</b></div>
          </div>
          <div class="pnl-f"><span class="sp"></span><button type="button" class="btn" (click)="revisarPagos()"><svg spIc="eye"></svg>Revisar pagos</button></div>
        </section>
        <section class="pnl rp-res">
          <div class="pnl-h"><h3><svg spIc="rows"></svg>Detalle de expedientes y trámites</h3></div>
          <div class="pnl-b rp-kv">
            <div><span>Módulo</span><b>{{ modulo() }}</b></div>
            <div><span>Expedientes</span><b>{{ r.detalleExpedientes }}</b></div>
            <div><span>Trámites sissol sin vincular</span><b>{{ r.detalleSissol }}</b></div>
            <div><span>Con actividades pendientes</span><b>{{ r.conPendientes }}</b></div>
            <div><span>Con actividades vencidas</span><b [class.rp-bad]="r.conVencidas > 0">{{ r.conVencidas }}</b></div>
          </div>
          <div class="pnl-f"><span class="sp"></span><button type="button" class="btn" [disabled]="!registros()" (click)="revisarDetalle()"><svg spIc="eye"></svg>Revisar detalle</button></div>
        </section>
      </div>
    }
    </div>
  `,
})
export class ReportesPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(ReportesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly cont = inject(Contadores);
  protected readonly cat = inject(CatalogoServicio);
  protected readonly periodos = periodos();
  protected readonly fd = fd;
  protected readonly pl = pl;
  protected readonly dinero = dinero;
  protected readonly rpFechas = rpFechas;
  protected readonly min = Math.min;

  protected readonly per = signal(this.periodos.some(p => p.id === recuerdo.per) ? recuerdo.per : 'anio');
  protected readonly proceso = signal(recuerdo.proceso);
  protected readonly pd = signal(recuerdo.pd || `${hoyIso().slice(0, 4)}-01-01`);
  protected readonly ph = signal(recuerdo.ph || hoyIso());
  protected readonly r = signal<ReporteResumen | null>(null);
  protected readonly pagos = signal<ReportePagos | null>(null);
  protected readonly envio = signal<EnvioReporte | null>(null);

  protected readonly modulo = computed(() => (this.proceso() ? (this.cat.proceso(this.proceso())?.nombre ?? this.proceso()) : 'Todos los módulos'));
  protected readonly maxModulo = computed(() => Math.max(1, ...(this.r()?.porProceso ?? []).map(x => x.total)));
  protected readonly totalEstados = computed(() => (this.r()?.porEstado ?? []).reduce((s, x) => s + x.n, 0));
  protected readonly maxRep = computed(() => Math.max(1, ...(this.r()?.reparacion.filas ?? []).map(x => Math.max(x.fijado, x.pagado))));
  protected readonly registros = computed(() => (this.r()?.detalleExpedientes ?? 0) + (this.r()?.detalleSissol ?? 0));

  /** Lo que comparten las ventanas de la pantalla. */
  private readonly estado: EstadoReporte = { proceso: () => this.proceso(), modulo: () => this.modulo(), pd: this.pd, ph: this.ph };
  private pedido = 0;
  private pedidoPagos = 0;

  constructor() {
    effect(() => {
      recuerdo.per = this.per();
      recuerdo.proceso = this.proceso();
      recuerdo.pd = this.pd();
      recuerdo.ph = this.ph();
    });
    // indicadores: al cambiar el período o el módulo, al volver al frente y cuando cambian los contadores
    effect(() => {
      this.per();
      this.proceso();
      this.cont.pendientes();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
    // resumen de «Procesos pagados entre fechas» (las fechas se cambian en su ventana)
    effect(() => {
      this.pd();
      this.ph();
      this.cont.pendientes();
      untracked(() => void this.cargarPagos());
    });
    this.api.envio().then(e => this.envio.set(e), () => undefined);
  }

  async cargar(): Promise<void> {
    const n = ++this.pedido;
    const p = this.periodos.find(x => x.id === this.per())!;
    try {
      const r = await this.api.resumen(p.desde, p.hasta, this.proceso());
      if (n === this.pedido) this.r.set(r);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron leer los reportes'));
    }
  }

  private async cargarPagos(): Promise<void> {
    const n = ++this.pedidoPagos;
    try {
      const r = await this.api.pagos(this.pd(), this.ph(), 1, 1);
      if (n === this.pedidoPagos) this.pagos.set(r);
    } catch {
      /* el recuadro queda en cero; la ventana muestra el error */
    }
  }

  protected pct(a: number, t: number): number {
    return t ? Math.round((a / t) * 100) : 0;
  }

  protected color(estado: string): string {
    return COLOR_ESTADO[estado] ?? '#999999';
  }

  protected revisarPagos(): void {
    this.dialogos.abrir(PagosVentana, this.estado, { pestana: 'Procesos pagados', icono: 'dollar' });
  }

  protected revisarDetalle(): void {
    this.dialogos.abrir(DetalleVentana, this.estado, { pestana: 'Detalle de expedientes', icono: 'rows' });
  }

  protected exportar(): void {
    const d: DatosExportar = { ...this.estado, registros: this.registros() };
    this.dialogos.abrir(ExportarDialogo, d, { pestana: 'Exportar reporte', icono: 'download' });
  }

  protected async programar(): Promise<void> {
    let e = this.envio();
    if (!e) {
      try {
        e = await this.api.envio();
        this.envio.set(e);
      } catch (x) {
        this.avisos.error(mensajeError(x, 'No se pudo leer el envío programado'));
        return;
      }
    }
    const d: DatosEnvio = { ...this.estado, registros: this.registros(), envio: e };
    const r = await this.dialogos.abrir<EnvioReporte | null>(ProgramarEnvio, d, { pestana: 'Programar envío', icono: 'mail' }).resultado;
    if (r === null) {
      this.envio.set({ ...e, programado: false });
    } else if (r) {
      this.envio.set(r);
    }
  }
}
