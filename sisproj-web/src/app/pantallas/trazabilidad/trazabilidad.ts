import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { FilaTrazabilidad, Pagina } from '../../nucleo/api/modelos';
import { Contadores, TrazabilidadApi } from '../../nucleo/api/notificaciones.api';
import { fd, hora } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador, Vacio, Who, claseEstado } from '../../nucleo/ui/presentacion';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';

/** 12 expedientes por página, como el prototipo. */
const POR_PAGINA = 12;

/**
 * Consultas › Historial y trazabilidad: a todo el ancho y en tabla, los expedientes de la persona (todos, para el administrador)
 * con su último movimiento, lo más reciente arriba. Doble clic: el expediente en la pestaña «Historial».
 */
@Component({
  selector: 'sp-trazabilidad',
  imports: [Icono, Paginador, Vacio, Who, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Consultas</div>
        <h1>Historial y trazabilidad</h1>
        <div class="sub">Doble clic en un expediente para ver su historial completo (se abre en el expediente, pestaña «Historial»).</div>
      </div>
      <span spWinCtl></span>
    </div>
    <section class="pnl">
      <div class="toolbar">
        <div class="inp-ic" style="flex:1 1 auto;width:auto">
          <svg spIc="search"></svg>
          <input class="inp" placeholder="Código, número de causa, parte o asunto…" autocomplete="off" aria-label="Buscar expedientes" [value]="q()"
                 (input)="buscar($any($event.target).value)" />
        </div>
      </div>
      @if (filas().length) {
        <div class="tbl-wrap">
          <table class="tbl compact">
            <thead><tr><th>Código</th><th>Proceso jurídico</th><th>Asunto</th><th>Responsable</th><th>Estado</th><th>Último movimiento</th><th>Eventos</th></tr></thead>
            <tbody>
              @for (f of filas(); track f.expediente.id) {
                @let e = f.expediente;
                @let p = cat.proceso(e.procesoId);
                @let g = cat.grupo(e.grupoId);
                <tr title="Doble clic para ver su historial completo" (dblclick)="abrir(e.codigo)">
                  <td class="nowrap"><div class="mono b" style="color:var(--brand-700)">{{ e.codigo }}</div><div class="sub2 mono">{{ e.numCausa || 'Sin Nº de causa' }}</div></td>
                  <td style="min-width:180px"><span class="mtag"><i [style.background]="p?.color"></i>{{ p?.nombre }}</span>@if (g) {<div class="sub2">{{ g.codigo }}. {{ g.nombre }}</div>}</td>
                  <td style="min-width:240px"><div class="clamp2">{{ e.asunto }}</div></td>
                  <td class="nowrap"><span [spWho]="e.responsableId"></span></td>
                  <td><span [class]="'bdg ' + claseEstado(e.estado)">{{ e.estado }}</span></td>
                  <td style="min-width:200px">
                    @if (f.ultimoFecha) {
                      <div class="clamp2">{{ f.ultimoTitulo }}</div>
                      <div class="sub2">{{ f.ultimoTipo || '' }} · {{ fd(f.ultimoFecha) }}{{ hora(f.ultimoFecha) ? ' ' + hora(f.ultimoFecha) : '' }}</div>
                    } @else {
                      <span class="muted">—</span>
                    }
                  </td>
                  <td class="nowrap">{{ f.eventos }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="total()" que="expedientes" singular="expediente" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
      } @else if (cargado()) {
        <sp-vacio icono="search" titulo="Sin resultados" />
      }
    </section>
  `,
})
export class TrazabilidadPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(TrazabilidadApi);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);
  private readonly cont = inject(Contadores);
  protected readonly cat = inject(CatalogoServicio);
  protected readonly porPagina = POR_PAGINA;
  protected readonly fd = fd;
  protected readonly hora = hora;
  protected readonly claseEstado = claseEstado;

  protected readonly q = signal('');
  /** Texto que se busca (el de la caja, 250 ms después de dejar de escribir). */
  private readonly qBuscar = signal('');
  protected readonly pagina = signal(1);
  protected readonly datos = signal<Pagina<FilaTrazabilidad> | null>(null);
  protected readonly cargado = signal(false);
  protected readonly filas = computed(() => this.datos()?.contenido ?? []);
  protected readonly total = computed(() => this.datos()?.total ?? 0);
  private tq: ReturnType<typeof setTimeout> | undefined;
  private pedido = 0;

  constructor() {
    // se vuelve a leer al cambiar la búsqueda o la página, al volver al frente y cuando cambian los contadores (otra ventana registró algo)
    effect(() => {
      this.qBuscar();
      this.pagina();
      this.cont.pendientes();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
  }

  async cargar(): Promise<void> {
    const n = ++this.pedido;
    try {
      const r = await this.api.listar(this.qBuscar(), this.pagina(), POR_PAGINA);
      if (n !== this.pedido) return;
      this.datos.set(r);
      this.cargado.set(true);
      if (r.pagina !== this.pagina()) this.pagina.set(r.pagina);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer el historial'));
    }
  }

  protected buscar(t: string): void {
    this.q.set(t);
    clearTimeout(this.tq);
    this.tq = setTimeout(() => {
      this.qBuscar.set(t.trim());
      this.pagina.set(1);
    }, 250);
  }

  protected abrir(codigo: string): void {
    void this.router.navigateByUrl('/expediente/' + codigo + '?tab=historial');
  }
}
