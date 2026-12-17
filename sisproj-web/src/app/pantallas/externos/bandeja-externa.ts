import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ExternosApi } from '../../nucleo/api/externos.api';
import { mensajeError } from '../../nucleo/api/http';
import { BandejaExterna, ExternoDto } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { fd, pl, rel } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Icono } from '../../nucleo/ui/icono';
import { Copiar, Paginador, Vacio, Who, claseVinculacion } from '../../nucleo/ui/presentacion';
import { Solo } from '../../nucleo/ui/solo';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';

const FILTROS = ['Todos', 'Sin vincular', 'Vinculado'];
const NOMBRE_PESTANA: Record<string, string> = { Vinculado: 'Vinculados' };
const POR_PAGINA = 10;

/**
 * Bandeja externa: documentos que llegaron fuera de sissol (correo empresarial, ventanilla…), por clasificar y ya vinculados
 * a su expediente. Se buscan por su Nº de oficio (es único). Doble clic: abre el expediente vinculado.
 */
@Component({
  selector: 'sp-bandeja-externa',
  imports: [RouterLink, Icono, Copiar, Paginador, Vacio, Solo, WinCtl, Who],
  hostDirectives: [VentanaHost],
  host: { class: 'page wcen wide' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">General</div>
        <h1>Bandeja externa</h1>
        <div class="sub">Documentos que llegaron fuera de sissol (correo empresarial, ventanilla…). Los expedientes se crean o vinculan en <a routerLink="/nuevo">Crear o vincular expediente</a>.</div>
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
          <input class="inp mono" spSolo="ref" placeholder="Buscar por número de oficio…" autocomplete="off" aria-label="Buscar por número de oficio"
                 [value]="q()" (input)="buscar($any($event.target).value)" />
        </div>
      </div>
      @if (filas().length) {
        <div class="tbl-wrap">
          <table class="tbl cards">
            <thead><tr><th>Nº de oficio</th><th>Remitente · Correo</th><th>Asunto</th><th>Fecha de recepción</th><th class="hm">Registrado por</th><th>Vinculación jurídica</th></tr></thead>
            <tbody>
              @for (c of filas(); track c.codigo) {
                <tr [class.sel]="sel() === c.codigo" [class.hl]="resaltar() === c.codigo" [attr.data-id]="c.codigo"
                    [title]="c.expediente ? 'Doble clic para abrir el expediente ' + c.expediente : 'Aún no tiene expediente'"
                    (click)="sel.set(c.codigo)" (dblclick)="abrir(c, $event)">
                  <td style="min-width:150px;max-width:220px">
                    <span class="cpv"><span class="mono b" style="color:var(--brand-700);overflow-wrap:anywhere">{{ c.numOficio || 'Sin Nº de oficio' }}</span><button spCopiar [spCopiar]="c.numOficio" etiqueta="Nº de oficio"></button></span>
                  </td>
                  <td style="max-width:220px">
                    <div class="b ellipsis" [title]="c.remitente">{{ c.remitente }}</div>
                    <div class="sub2 ellipsis" [title]="c.correoRemitente || ''">{{ c.correoRemitente || 'Sin correo' }}</div>
                  </td>
                  <td style="min-width:260px">
                    <div class="clamp2">{{ c.asunto }}</div>
                    <div class="sub2 row gap4 nowrap"><svg spIc="clip"></svg>{{ pl(c.adjuntos.length, 'adjunto') }}</div>
                  </td>
                  <td class="nowrap" [title]="fd(c.fechaRecepcion)">{{ rel(c.fechaRecepcion) }}<div class="sub2">{{ c.fechaRecepcion.slice(11, 16) }}</div></td>
                  <td class="hm nowrap"><span [spWho]="c.registradoPor"></span></td>
                  <td>
                    <span [class]="'bdg ' + claseVinculacion(c.vinculacion)">{{ c.vinculacion }}</span>
                    @if (c.motivoDescarte && c.vinculacion === 'No requiere seguimiento') { <div class="sub2">{{ c.motivoDescarte }}</div> }
                    @if (c.expediente) {
                      <div class="sub2"><a class="mono" [routerLink]="['/expediente', c.expediente]" [queryParams]="{ tab: 'docs' }">{{ c.expediente }}</a>@if (c.relacion) { · {{ c.relacion }} }</div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="total()" que="documentos" singular="documento" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
      } @else if (cargado()) {
        @if (q()) {
          <sp-vacio icono="search" [titulo]="'Ningún documento con el Nº de oficio «' + q() + '»'" />
        } @else {
          <sp-vacio icono="inbox" titulo="No hay documentos con estos filtros" />
        }
      }
    </section>
  `,
})
export class BandejaExternaPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(ExternosApi);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);
  private readonly cont = inject(Contadores);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly filtros = FILTROS;
  protected readonly porPagina = POR_PAGINA;
  protected readonly filtro = signal('Todos');
  protected readonly q = signal('');
  protected readonly pagina = signal(1);
  protected readonly sel = signal<string | null>(null);
  protected readonly resaltar = signal<string | null>(null);
  protected readonly datos = signal<BandejaExterna | null>(null);
  protected readonly cargado = signal(false);
  protected readonly filas = computed(() => this.datos()?.pagina.contenido ?? []);
  protected readonly total = computed(() => this.datos()?.pagina.total ?? 0);
  /** Documento al que se pidió ir (?hl=): la respuesta trae su página. */
  private ir: string | null = null;
  private readonly pedido = signal(0);
  private tq: ReturnType<typeof setTimeout> | undefined;

  protected readonly fd = fd;
  protected readonly rel = rel;
  protected readonly pl = pl;
  protected readonly claseVinculacion = claseVinculacion;

  constructor() {
    // dirección de la ventana: ?f= pestaña, ?hl= resaltar un documento
    effect(() => {
      const q = this.v.ruta().q;
      if (!q['f'] && !q['hl']) {
        return;
      }
      untracked(() => {
        if (q['f']) {
          this.filtro.set(FILTROS.includes(q['f']) ? q['f'] : 'Todos');
          this.pagina.set(1);
        }
        if (q['hl']) {
          this.ir = q['hl'];
          this.q.set('');
        }
        this.pedido.update(n => n + 1);
        this.vs.actualizarHref(this.v, {});
      });
    });
    effect(() => {
      this.filtro();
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
      const b = await this.api.bandeja(this.filtro(), this.q(), this.pagina(), POR_PAGINA, ir ?? undefined);
      this.datos.set(b);
      this.cargado.set(true);
      if (b.filtro && b.filtro !== this.filtro()) {
        this.filtro.set(b.filtro);
      }
      if (b.pagina.pagina !== this.pagina()) {
        this.pagina.set(b.pagina.pagina);
      }
      if (ir && b.pagina.contenido.some(c => c.codigo === ir)) {
        this.resaltar.set(ir);
        this.sel.set(ir);
        afterNextRender(() => this.el.querySelector(`tbody tr[data-id="${ir}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), { injector: this.injector });
        setTimeout(() => this.resaltar.set(null), 3000);
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer la bandeja externa'));
    }
  }

  protected conteo(f: string): number {
    return this.datos()?.conteos[f] ?? 0;
  }

  protected nombrePestana(f: string): string {
    return NOMBRE_PESTANA[f] || f;
  }

  protected elegirFiltro(f: string): void {
    this.filtro.set(f);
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

  protected abrir(c: ExternoDto, e: MouseEvent): void {
    if ((e.target as HTMLElement).closest('a,button,input,select')) {
      return;
    }
    getSelection()?.removeAllRanges();
    if (c.expediente) {
      void this.router.navigate(['/expediente', c.expediente]);
    } else {
      this.avisos.mostrar('Aún no tiene expediente', 'info', 'Se crea o vincula en «Crear o vincular expediente»');
    }
  }
}
