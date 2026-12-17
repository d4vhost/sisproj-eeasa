import { Component, ElementRef, afterNextRender, computed, effect, inject, Injector, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { mensajeError } from '../../nucleo/api/http';
import { BandejaSissol, TramiteFila } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { fd } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Copiar, Paginador, Vacio, claseVinculacion } from '../../nucleo/ui/presentacion';
import { Solo } from '../../nucleo/ui/solo';
import { Sesion } from '../../nucleo/sesion/sesion';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { VistaTramite } from './vista-tramite';

const FILTROS = ['Todos', 'Sin vincular', 'Vinculado', 'No requiere seguimiento'];
const NOMBRE_PESTANA: Record<string, string> = { Vinculado: 'Vinculados' };
const POR_PAGINA = 10;
/** Columna de la tabla → orden del API. */
const ORDEN: Record<string, string> = { num: 'num', d: 'fecha', rem: 'solicitante', est: 'estado', st: 'vinculacion' };

const capital = (s?: string | null) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');

/**
 * Bandeja de trámites sissol (VW_JUR_TRAMITE, solo los trámites del alcance del usuario). Las pestañas son la clasificación
 * jurídica (dato del SISPROJ); el «Estado» es el de la tarea en sissol. Doble clic: abre el expediente vinculado.
 */
@Component({
  selector: 'sp-bandeja-sissol',
  imports: [RouterLink, Icono, Copiar, Paginador, Vacio, Solo, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page wcen wide' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">General</div>
        <h1>Bandeja de trámites sissol</h1>
        <div class="sub">
          @if (sesion.esAdmin()) {
            Trámites de sissol de Asesoría Jurídica.
          } @else {
            Trámites de sissol asignados a <b>{{ sesion.perfil()?.nombre }}</b> (<span class="mono">{{ datos()?.usuarioSissol || sesion.perfil()?.usuarioSissol }}</span>).
          }
          Los expedientes se crean o vinculan en <a routerLink="/nuevo">Crear o vincular expediente</a>.
        </div>
      </div>
      <span spWinCtl></span>
    </div>
    <section class="pnl">
      <div class="tabs" style="padding:0 8px">
        @for (f of filtros; track f) {
          <button type="button" class="tab" [class.on]="filtro() === f" (click)="elegirFiltro(f)">
            {{ nombrePestana(f) }}<span class="n" [class.red]="f === 'Sin vincular' && conteo(f) > 0">{{ conteo(f) }}</span>
          </button>
        }
      </div>
      <div class="toolbar">
        <div class="inp-ic" style="flex:1 1 auto;width:auto">
          <svg spIc="search"></svg>
          <input class="inp mono" spSolo="numg" placeholder="Buscar por número de trámite…" autocomplete="off" aria-label="Buscar por número de trámite"
                 [value]="q()" (input)="buscar($any($event.target).value)" />
        </div>
        <select class="sel" style="width:210px" aria-label="Estado de la tarea en sissol" [value]="estado()" (change)="elegirEstado($any($event.target).value)">
          <option value="">Todo estado</option>
          @for (e of datos()?.estados ?? []; track e) { <option [value]="e" [selected]="estado() === e">{{ e }}</option> }
        </select>
      </div>
      @if (filas().length) {
        <div class="tbl-wrap">
          <table class="tbl cards">
            <thead>
              <tr>
                @for (c of columnas; track c.k) {
                  @if (c.k) {
                    <th class="sort" [class]="'sort ' + (c.cls || '')" [class.sorted]="orden() === c.k" (click)="ordenar(c.k)">
                      {{ c.l }}<span class="si"><svg [spIc]="orden() === c.k ? (dir() > 0 ? 'chevU' : 'chevD') : 'sort'"></svg></span>
                    </th>
                  } @else {
                    <th>{{ c.l }}</th>
                  }
                }
              </tr>
            </thead>
            <tbody>
              @for (x of filas(); track x.emtrId) {
                <tr [class.dim]="x.vinculacion === 'No requiere seguimiento'" [class.sel]="sel() === x.emtrId" [class.blink]="resaltar() === x.emtrId"
                    [attr.data-id]="x.emtrId" [title]="x.expedientes.length ? 'Doble clic para abrir el expediente ' + x.expedientes[0] : 'Aún no tiene expediente'"
                    (click)="sel.set(x.emtrId)" (dblclick)="abrir(x, $event)">
                  <td class="nowrap"><span class="cpv"><span class="code">{{ x.numeroTramite }}</span><button spCopiar [spCopiar]="x.numeroTramite" etiqueta="Nº de trámite"></button></span></td>
                  <td class="nowrap">{{ fd(x.fechaIngreso) }}<div class="sub2">{{ x.fechaIngreso?.slice(11, 16) }}</div></td>
                  <td class="hm" style="max-width:200px">
                    <div class="clamp2">{{ x.solicitante }}</div>
                    <div class="sub2">{{ entrada(x) }}{{ x.agencia ? ' · ' + capital(x.agencia) : '' }}</div>
                  </td>
                  <td style="min-width:220px;max-width:360px">
                    <div class="clamp2">{{ x.asunto }}</div>
                    <div class="sub2">{{ x.procesoSissol ? capital(x.procesoSissol) + ' · ' : '' }}{{ x.numAdjuntos }} adjunto{{ x.numAdjuntos !== 1 ? 's' : '' }}</div>
                    @if (x.motivo) { <div class="sub2">Motivo: {{ x.motivo }}</div> }
                    <div class="sub2 mob-only">{{ x.solicitante }} · {{ fd(x.fechaIngreso) }}</div>
                  </td>
                  <td class="hm small">{{ x.estadoTarea }}<div class="sub2 mono">{{ x.anteriorActual }}</div></td>
                  <td>
                    <span [class]="'bdg ' + claseVinculacion(x.vinculacion)">{{ x.vinculacion }}</span>
                    @if (x.expedientes.length) {
                      <div class="sub2"><a class="mono" [routerLink]="['/expediente', x.expedientes[0]]">{{ x.expedientes[0] }}</a></div>
                    } @else if (x.sugerido && x.vinculacion !== 'Vinculado') {
                      <div class="sub2" [title]="x.sugeridoPorque || ''">Posible: <a class="mono" [routerLink]="['/expediente', x.sugerido]">{{ x.sugerido }}</a></div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="total()" que="trámites" singular="trámite" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
      } @else if (cargado()) {
        <sp-vacio [icono]="q() ? 'search' : 'inbox'" [titulo]="q() ? 'Ningún trámite con el número «' + q() + '»' : 'No hay trámites con estos filtros'">
          <button type="button" class="btn" (click)="limpiar()">Limpiar filtros</button>
        </sp-vacio>
      }
    </section>
  `,
})
export class BandejaSissolPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(SissolApi);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly cont = inject(Contadores);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly sesion = inject(Sesion);

  protected readonly filtros = FILTROS;
  protected readonly porPagina = POR_PAGINA;
  protected readonly columnas = [
    { k: 'num', l: 'N. Trámite' },
    { k: 'd', l: 'Fecha' },
    { k: 'rem', l: 'Solicitante – Nombre', cls: 'hm' },
    { k: '', l: 'Asunto' },
    { k: 'est', l: 'Estado · Anterior/actual', cls: 'hm' },
    { k: 'st', l: 'Vinculación jurídica' },
  ];
  protected readonly filtro = signal('Todos');
  protected readonly q = signal('');
  protected readonly estado = signal('');
  protected readonly orden = signal('d');
  protected readonly dir = signal(-1);
  protected readonly pagina = signal(1);
  protected readonly sel = signal<number | null>(null);
  protected readonly resaltar = signal<number | null>(null);
  protected readonly datos = signal<BandejaSissol | null>(null);
  protected readonly cargado = signal(false);
  protected readonly filas = computed(() => this.datos()?.pagina.contenido ?? []);
  protected readonly total = computed(() => this.datos()?.pagina.total ?? 0);
  /** Trámite al que se pidió ir (?hl=): la respuesta trae su pestaña y su página. */
  private ir: number | null = null;
  /** Cada pedido de la dirección (?hl=, ?f=) vuelve a leer la bandeja. */
  private readonly pedido = signal(0);
  private tq: ReturnType<typeof setTimeout> | undefined;

  protected readonly fd = fd;
  protected readonly capital = capital;
  protected readonly claseVinculacion = claseVinculacion;

  constructor() {
    // dirección de la ventana: ?f= pestaña, ?hl= resaltar un trámite, ?open= abrir su vista previa
    effect(() => {
      const q = this.v.ruta().q;
      if (!q['f'] && !q['hl'] && !q['open']) {
        return;
      }
      untracked(() => {
        if (q['f']) {
          this.filtro.set(FILTROS.includes(q['f']) ? q['f'] : 'Todos');
          this.pagina.set(1);
        }
        if (q['hl'] && +q['hl']) {
          this.ir = +q['hl'];
          this.q.set('');
          this.estado.set('');
        }
        if (q['open'] && +q['open']) {
          const id = +q['open'];
          setTimeout(() => this.dialogos.abrir(VistaTramite, { emtrId: id, descartar: true }, { pestana: 'Trámite', icono: 'inbox' }), 60);
        }
        this.pedido.update(n => n + 1);
        this.vs.actualizarHref(this.v, {});
      });
    });
    // se lee al cambiar los filtros y, estando al frente, cuando cambian los contadores
    effect(() => {
      this.filtro();
      this.estado();
      this.orden();
      this.dir();
      this.pagina();
      this.pedido();
      this.cont.pendientes();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
  }

  async cargar(): Promise<void> {
    const ir = this.ir;
    this.ir = null;
    try {
      const b = await this.api.bandeja({
        filtro: this.filtro(), q: this.q(), estado: this.estado(), orden: ORDEN[this.orden()], dir: this.dir(),
        pagina: this.pagina(), tamano: POR_PAGINA, ir: ir ?? undefined,
      });
      this.datos.set(b);
      this.cargado.set(true);
      if (b.filtro && b.filtro !== this.filtro()) {
        this.filtro.set(b.filtro);
      }
      if (b.pagina.pagina !== this.pagina()) {
        this.pagina.set(b.pagina.pagina);
      }
      if (ir) {
        this.resaltar.set(ir);
        this.sel.set(ir);
        afterNextRender(() => this.el.querySelector(`tbody tr[data-id="${ir}"]`)?.scrollIntoView({ block: 'center' }), { injector: this.injector });
        setTimeout(() => this.resaltar.set(null), 2400);
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer la bandeja de sissol'));
    }
  }

  protected conteo(f: string): number {
    return this.datos()?.conteos[f] ?? 0;
  }

  protected nombrePestana(f: string): string {
    return NOMBRE_PESTANA[f] || f;
  }

  protected entrada(x: TramiteFila): string {
    return x.tipoEntrada === 'INTERNO' ? 'Interno' : x.tipoEntrada === 'EXTERNO' ? 'Externo' : '—';
  }

  protected elegirFiltro(f: string): void {
    this.filtro.set(f);
    this.pagina.set(1);
  }

  protected elegirEstado(e: string): void {
    this.estado.set(e);
    this.pagina.set(1);
  }

  protected buscar(v: string): void {
    this.q.set(v.trim());
    clearTimeout(this.tq);
    this.tq = setTimeout(() => {
      if (this.pagina() !== 1) {
        this.pagina.set(1);
      } else {
        void this.cargar();
      }
    }, 200);
  }

  protected ordenar(k: string): void {
    if (this.orden() === k) {
      this.dir.set(-this.dir());
    } else {
      this.orden.set(k);
      this.dir.set(k === 'd' || k === 'num' ? -1 : 1);
    }
    this.pagina.set(1);
  }

  protected limpiar(): void {
    this.q.set('');
    this.estado.set('');
    this.pagina.set(1);
    if (this.filtro() !== 'Todos') {
      this.filtro.set('Todos');
    } else {
      void this.cargar();
    }
  }

  protected abrir(x: TramiteFila, e: MouseEvent): void {
    if ((e.target as HTMLElement).closest('a,button,input,select')) {
      return;
    }
    getSelection()?.removeAllRanges();
    if (x.expedientes.length) {
      void this.router.navigate(['/expediente', x.expedientes[0]]);
    } else {
      this.avisos.mostrar('Aún no tiene expediente', 'info', 'Se crea o vincula en «Crear o vincular expediente»');
    }
  }
}
