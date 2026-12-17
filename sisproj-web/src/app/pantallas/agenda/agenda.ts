import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActividadesApi } from '../../nucleo/api/actividades.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { ActividadDto } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { MESL, fdLarga, fdl, hoyIso, iso, pd, rel } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Vacio } from '../../nucleo/ui/presentacion';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { DetalleActividad } from './actividad';
import { ProgramarActividad } from './programar';
import { ESTADOS_AG, EstadoAg, TIPOS_ACTIVIDAD, estadoAg } from './tipos';

type Filtro = 'todas' | 'pendientes' | 'proximas' | 'vencidas' | 'cumplidas';
const DE_FILTRO: Record<Exclude<Filtro, 'todas'>, EstadoAg> = { pendientes: 'pendiente', proximas: 'proxima', vencidas: 'vencida', cumplidas: 'cumplida' };
const SOLO: Record<Exclude<Filtro, 'todas'>, string> = { pendientes: 'pendientes', proximas: 'próximas', vencidas: 'vencidas', cumplidas: 'cumplidas' };
const GRUPOS: [EstadoAg, string][] = [['vencida', 'Vencidas'], ['proxima', 'Próximas (3 días)'], ['pendiente', 'Pendientes'], ['cumplida', 'Cumplidas']];
const DOW = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const OTRO = { c: '#646464', i: 'calendar' };

interface Celda {
  k: string;
  n: number;
  out: boolean;
  wk: boolean;
  feriado?: string;
  hoy: boolean;
  l: ActividadDto[];
}

const porHora = (a: ActividadDto, b: ActividadDto) => (a.hora || '99').localeCompare(b.hora || '99');

/**
 * General › Agenda y vencimientos: las actividades de las que la persona es responsable, en el mes (con el día elegido a la
 * derecha y «Programar actividad» para ese día) o en lista agrupada por estado. Clic (mes) o doble clic (lista): el detalle.
 * «?f=vencidas|proximas» abre la lista con ese filtro (el chip «Solo …» lo quita).
 */
@Component({
  selector: 'sp-agenda',
  imports: [RouterLink, Icono, Vacio, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page ag-page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">General</div>
        <h1>Agenda y vencimientos</h1>
        <div class="sub">Audiencias, comparecencias, escritos, respuestas y vencimientos administrativos de sus expedientes.</div>
      </div>
      <span spWinCtl></span>
    </div>
    <section class="pnl">
      <div class="toolbar">
        <div class="seg">
          <button type="button" [class.on]="vista() === 'mes'" (click)="vista.set('mes')"><svg spIc="calendar"></svg>Mes</button>
          <button type="button" [class.on]="vista() === 'lista'" (click)="vista.set('lista')"><svg spIc="list"></svg>Lista</button>
        </div>
        @if (vista() === 'mes') {
          <div class="btn-group">
            <button type="button" class="btn icon" aria-label="Mes anterior" (click)="mover(-1)"><svg spIc="chevL"></svg></button>
            <button type="button" class="btn" (click)="mover(0)">Hoy</button>
            <button type="button" class="btn icon" aria-label="Mes siguiente" (click)="mover(1)"><svg spIc="chevR"></svg></button>
          </div>
          <b style="font-size:15px;min-width:150px;text-transform:capitalize">{{ tituloMes() }}</b>
        }
        <span class="sp"></span>
        @if (filtro() !== 'todas') {
          <button type="button" class="chip" title="Quitar el filtro y ver todas" (click)="filtro.set('todas')">Solo {{ textoFiltro() }}<svg spIc="x"></svg></button>
        }
      </div>
      @if (vista() === 'mes') {
        <div class="grid ag-area" id="ag-grid" [style.--wk]="semanas()">
          <div class="ag-cal">
            <div class="cal fit">
              @for (d of dow; track d) { <div class="dow">{{ d }}</div> }
              @for (c of celdas(); track c.k) {
                <div class="day" [class.out]="c.out" [class.wk]="c.wk" [class.hol]="!!c.feriado" [class.today]="c.hoy" [class.sel]="c.k === dia()" (click)="dia.set(c.k)">
                  <div class="dn"><span>{{ c.n }}</span>@if (c.feriado) {<span class="hl" [title]="c.feriado">{{ c.feriado }}</span>}</div>
                  @for (a of c.l.slice(0, 2); track a.id) {
                    <div [class]="'ev st-' + (estado(a) === 'pendiente' ? '' : estado(a))" [style.border-color]="tipo(a).c" [title]="a.descripcion" (click)="$event.stopPropagation(); ver(a)">
                      <span class="t">{{ a.hora || '··:··' }}</span>{{ a.descripcion }}
                    </div>
                  }
                  @if (c.l.length > 2) { <div class="more-ev">+{{ c.l.length - 2 }} más</div> }
                </div>
              }
            </div>
          </div>
          <aside class="hide-md ag-side">
            <div class="pnl-h"><h3>{{ fdLarga(dia()) }}</h3></div>
            <div class="ag-side-b">
              @if (feriados().get(dia()); as f) {
                <div class="alert warn" style="margin:10px 14px;padding:8px 10px">
                  <svg spIc="info"></svg><div class="small"><b>Feriado:</b> {{ f }}. Si un plazo vence este día, regístrelo expresamente según la ley aplicable.</div>
                </div>
              }
              @for (a of delDia(); track a.id) {
                <div class="li click" (click)="ver(a)">
                  <div class="icn" [style.background]="tipo(a).c + '1A'" [style.color]="tipo(a).c"><svg [spIc]="tipo(a).i"></svg></div>
                  <div class="grow">
                    <div class="ttl">{{ a.descripcion }}</div>
                    <div class="meta"><span>{{ a.hora || 'Sin hora' }}</span><span class="mono">{{ a.expediente }}</span></div>
                    <div class="mt4"><span [class]="'bdg ' + E[estado(a)].b">{{ E[estado(a)].t }}</span></div>
                  </div>
                </div>
              } @empty {
                @if (cargado()) { <sp-vacio icono="calendar" titulo="Sin actividades este día" /> }
              }
            </div>
            <div class="pnl-f"><span class="sp"></span><button type="button" class="btn" (click)="programar()"><svg spIc="plus"></svg>Programar actividad</button></div>
          </aside>
        </div>
      } @else {
        <div class="ag-area" [style.--wk]="semanas()">
          @if (filtradas().length) {
            <div class="tbl-wrap">
              <table class="tbl cards ag-tbl">
                <thead><tr><th>Fecha límite</th><th>Tipo</th><th>Actividad</th><th>Expediente</th><th>Asunto del expediente</th><th>Ante</th><th>Cómputo</th><th>Estado</th></tr></thead>
                <tbody>
                  @for (g of grupos(); track g.k) {
                    <tr>
                      <td colspan="8" style="background:var(--surface-2);font-size:11.5px;font-weight:650;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding:7px 12px">
                        <span class="lg-dot" style="display:inline-block;margin-right:6px" [style.background]="E[g.k].c"></span>{{ g.t }} · {{ g.l.length }}
                      </td>
                    </tr>
                    @for (a of g.l; track a.id) {
                      <tr title="Doble clic para ver la actividad" (dblclick)="ver(a)">
                        <td class="nowrap"><b>{{ fdl(a.fechaLimite) }}</b><div class="sub2">{{ a.hora || 'Sin hora' }} · {{ rel(a.fechaLimite) }}</div></td>
                        <td class="hm nowrap">{{ a.tipo }}</td>
                        <td><div class="clamp2" [style]="g.k === 'cumplida' ? 'text-decoration:line-through;color:var(--muted)' : ''">{{ a.descripcion }}</div></td>
                        <td class="hm nowrap"><a class="mono" [routerLink]="'/expediente/' + a.expediente" [queryParams]="{ tab: 'plazos' }">{{ a.expediente }}</a></td>
                        <td class="hm"><div class="clamp2">{{ a.asuntoExpediente || '—' }}</div></td>
                        <td class="hm"><div class="clamp2">{{ a.ante || '—' }}</div>@if (a.lugar) {<div class="sub2 clamp2">{{ a.lugar }}</div>}</td>
                        <td class="hm small muted nowrap">{{ a.computo || 'Fecha expresa' }}</td>
                        <td class="nowrap"><span [class]="'bdg ' + E[g.k].b">{{ E[g.k].t }}</span></td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          } @else if (cargado()) {
            <sp-vacio icono="calendar" titulo="No hay actividades con estos filtros" />
          }
        </div>
      }
    </section>
  `,
})
export class AgendaPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(ActividadesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly cont = inject(Contadores);
  private readonly cat = inject(CatalogoServicio);
  protected readonly dow = DOW;
  protected readonly E = ESTADOS_AG;
  protected readonly fdl = fdl;
  protected readonly fdLarga = fdLarga;
  protected readonly rel = rel;
  protected readonly estado = estadoAg;

  protected readonly vista = signal<'mes' | 'lista'>('mes');
  protected readonly filtro = signal<Filtro>('todas');
  /** Meses desde el actual (0 = este mes). */
  private readonly mes = signal(0);
  protected readonly dia = signal(hoyIso());
  private readonly todas = signal<ActividadDto[]>([]);
  protected readonly cargado = signal(false);

  protected readonly feriados = computed(() => new Map((this.cat.datos()?.feriados ?? []).map(f => [f.fecha, f.nombre] as [string, string])));
  private readonly primero = computed(() => {
    const h = pd(hoyIso());
    return new Date(h.getFullYear(), h.getMonth() + this.mes(), 1);
  });
  protected readonly tituloMes = computed(() => `${MESL[this.primero().getMonth()]} ${this.primero().getFullYear()}`);
  /** Semanas del mes a la vista: fijan el alto del calendario; la lista usa ese mismo alto y se desplaza por dentro. */
  protected readonly semanas = computed(() => {
    const f = this.primero();
    const off = (f.getDay() + 6) % 7;
    return Math.ceil((off + new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate()) / 7);
  });
  private readonly inicio = computed(() => {
    const f = this.primero();
    return new Date(f.getFullYear(), f.getMonth(), 1 - ((f.getDay() + 6) % 7));
  });
  /** Lo que se pide al servidor: un año atrás y uno adelante, ampliado si el mes a la vista queda fuera. */
  private readonly rango = computed(() => {
    const h = pd(hoyIso());
    const d = iso(new Date(Math.min(this.inicio().getTime(), new Date(h.getFullYear() - 1, h.getMonth(), h.getDate()).getTime())));
    const finMes = new Date(this.inicio().getFullYear(), this.inicio().getMonth(), this.inicio().getDate() + this.semanas() * 7 - 1);
    const hh = iso(new Date(Math.max(finMes.getTime(), new Date(h.getFullYear() + 1, h.getMonth(), h.getDate()).getTime())));
    return d + '|' + hh;
  });
  protected readonly textoFiltro = computed(() => {
    const f = this.filtro();
    return f === 'todas' ? '' : SOLO[f];
  });
  protected readonly filtradas = computed(() => {
    const f = this.filtro();
    return f === 'todas' ? this.todas() : this.todas().filter(a => estadoAg(a) === DE_FILTRO[f]);
  });
  protected readonly celdas = computed<Celda[]>(() => {
    const ini = this.inicio();
    const mes = this.primero().getMonth();
    const hoy = hoyIso();
    const porDia = new Map<string, ActividadDto[]>();
    for (const a of this.filtradas()) {
      porDia.set(a.fechaLimite, [...(porDia.get(a.fechaLimite) ?? []), a]);
    }
    return Array.from({ length: this.semanas() * 7 }, (_, i) => {
      const d = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i);
      const k = iso(d);
      return { k, n: d.getDate(), out: d.getMonth() !== mes, wk: d.getDay() === 0 || d.getDay() === 6, feriado: this.feriados().get(k), hoy: k === hoy, l: [...(porDia.get(k) ?? [])].sort(porHora) };
    });
  });
  protected readonly delDia = computed(() => this.filtradas().filter(a => a.fechaLimite === this.dia()).sort(porHora));
  protected readonly grupos = computed(() => {
    const l = [...this.filtradas()].sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite) || (a.hora || '').localeCompare(b.hora || ''));
    return GRUPOS.map(([k, t]) => ({ k, t, l: l.filter(a => estadoAg(a) === k) })).filter(g => g.l.length);
  });

  private pedido = 0;

  constructor() {
    // «?f=vencidas|proximas» (enlaces de otras pantallas): la lista con ese filtro; luego la dirección queda limpia
    effect(() => {
      const f = this.v.ruta().q['f'];
      if (!f) return;
      untracked(() => {
        this.vista.set('lista');
        this.filtro.set(f === 'vencidas' || f === 'proximas' ? f : 'todas');
        this.vs.actualizarHref(this.v, {});
      });
    });
    effect(() => {
      const r = this.rango();
      this.cont.pendientes();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar(r));
      }
    });
  }

  private async cargar(r = this.rango()): Promise<void> {
    const n = ++this.pedido;
    const [d, h] = r.split('|');
    try {
      const l = await this.api.agenda(d, h, 'todas');
      if (n !== this.pedido) return;
      this.todas.set(l);
      this.cargado.set(true);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer la agenda'));
    }
  }

  protected tipo(a: ActividadDto): { c: string; i: string } {
    return TIPOS_ACTIVIDAD[a.tipo] ?? OTRO;
  }

  /** −1 / +1: mes anterior o siguiente (el día elegido se mantiene); 0: este mes y hoy. */
  protected mover(n: number): void {
    if (n === 0) {
      this.mes.set(0);
      this.dia.set(hoyIso());
    } else {
      this.mes.update(m => m + n);
    }
  }

  private cambio = (c: boolean): void => {
    if (c) {
      this.cont.refrescar();
      void this.cargar();
    }
  };

  protected ver(a: ActividadDto): void {
    this.dialogos.abrir(DetalleActividad, { actividad: a, alCambiar: this.cambio }, { pestana: a.descripcion, icono: 'calendar' });
  }

  protected async programar(): Promise<void> {
    const r = await this.dialogos.abrir<ActividadDto>(ProgramarActividad, { fecha: this.dia() }, { pestana: 'Programar actividad', icono: 'calendar' }).resultado;
    this.cambio(!!r);
  }
}
