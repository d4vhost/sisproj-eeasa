import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BusquedaApi } from '../../nucleo/api/busqueda.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { CriteriosBusqueda, FilaBusqueda, Pagina } from '../../nucleo/api/modelos';
import { fd } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Menus } from '../../nucleo/ui/menu';
import { Paginador, Vacio } from '../../nucleo/ui/presentacion';
import { VisorVentana, guardarArchivo } from '../../nucleo/ui/visor';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { PnlCtl, WinCtl } from '../../nucleo/ventanas/win-ctl';
import { VistaTramite } from '../sissol/vista-tramite';
import { ESTADOS } from './estados';

const POR_PAGINA = 10;
const DONDE: [string, string][] = [['exp', 'Expedientes'], ['sis', 'sissol'], ['doc', 'Documentos'], ['act', 'Actuaciones']];

interface Criterios {
  q: string;
  codigo: string;
  sis: string;
  causa: string;
  persona: string;
  proceso: string;
  estado: string;
  resp: string;
  desde: string;
  hasta: string;
}
const VACIOS: Criterios = { q: '', codigo: '', sis: '', causa: '', persona: '', proceso: '', estado: '', resp: '', desde: '', hasta: '' };

/**
 * Búsqueda avanzada: combina criterios para localizar expedientes, trámites sissol, documentos y actuaciones. Todos los
 * resultados en UNA lista de 10 por página con el paginador de la SISSOL; el recuadro «Resultados» está siempre (antes de
 * buscar muestra «Sin búsqueda» con el mismo alto, así la ventana no se mueve). Doble clic abre el resultado.
 */
@Component({
  selector: 'sp-busqueda',
  imports: [FormsModule, Icono, Paginador, Vacio, WinCtl, PnlCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page bu-page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Consultas</div>
        <h1>Búsqueda avanzada</h1>
        <div class="sub">Combine criterios para localizar expedientes, trámites sissol, documentos y actuaciones.</div>
      </div>
      <span spWinCtl></span>
    </div>
    <div class="grid" style="grid-template-columns:380px minmax(0,1fr)" id="bu-grid">
      <section class="pnl">
        <div class="pnl-h"><h3><svg spIc="filter"></svg>Criterios</h3></div>
        <form class="bu-form" (submit)="$event.preventDefault(); buscar()">
          <div class="pnl-b">
            <div class="fgrid">
              <div class="fld c12"><label>Texto libre</label><input class="inp" name="q" [(ngModel)]="c.q" placeholder="Palabras del asunto, actuación o documento" /></div>
              <div class="fld c6"><label>Código del expediente</label><input class="inp" name="codigo" [(ngModel)]="c.codigo" placeholder="JUR-2026-" /></div>
              <div class="fld c6"><label>Nº de trámite u oficio sissol</label><input class="inp" name="sis" [(ngModel)]="c.sis" placeholder="2026-18452" /></div>
              <div class="fld c6"><label>Nº de causa / ref.</label><input class="inp" name="causa" [(ngModel)]="c.causa" placeholder="18371-2026-00284" /></div>
              <div class="fld c6"><label>Persona involucrada</label><input class="inp" name="persona" [(ngModel)]="c.persona" placeholder="Nombre o cédula" /></div>
              <div class="fld c6"><label>Módulo</label>
                <select class="sel" name="proceso" [(ngModel)]="c.proceso">
                  <option value="">Todos</option>
                  @for (p of cat.procesos(); track p.id) { <option [value]="p.id">{{ p.nombre }}</option> }
                </select>
              </div>
              <div class="fld c6"><label>Estado</label>
                <select class="sel" name="estado" [(ngModel)]="c.estado">
                  <option value="">Todos</option>
                  @for (x of estados; track x) { <option [value]="x">{{ x }}</option> }
                </select>
              </div>
              <div class="fld c12"><label>Responsable</label>
                <select class="sel" name="resp" [(ngModel)]="c.resp">
                  <option value="">Todos</option>
                  @for (u of cat.responsables(); track u.id) { <option [value]="'' + u.id">{{ u.nombreCorto }}</option> }
                </select>
              </div>
              <div class="fld c6"><label>Desde</label><input class="inp" type="date" name="desde" [(ngModel)]="c.desde" /></div>
              <div class="fld c6"><label>Hasta</label><input class="inp" type="date" name="hasta" [(ngModel)]="c.hasta" /></div>
              <div class="fld c12"><label>Buscar en</label>
                <div class="row wrap">
                  @for (d of donde; track d[0]) {
                    <label class="chk"><input type="checkbox" [checked]="en[d[0]]" (change)="en[d[0]] = $any($event.target).checked" />{{ d[1] }}</label>
                  }
                </div>
              </div>
            </div>
          </div>
          <div class="pnl-f">
            <button type="submit" class="btn pri grow" [disabled]="buscando()">
              @if (buscando()) {<span class="spin"></span>Procesando…} @else {<svg spIc="search"></svg>Buscar}
            </button>
            <button type="button" class="btn" (click)="limpiar()">Limpiar</button>
          </div>
        </form>
      </section>
      <section class="pnl" id="bu-res">
        <div class="pnl-h">
          <h3>Resultados@if (res()) {<span class="n">{{ res()!.total }} coincidencias</span>}</h3>
          @if (res()) {
            <div class="acts"><button type="button" class="btn sm" (click)="exportar($event)"><svg spIc="download"></svg>Exportar</button></div>
          }
          @if (res()?.total) { <span spPnlCtl></span> }
        </div>
        @if (res()?.total) {
          <div class="tbl-wrap bu-wrap">
            <table class="tbl compact bu-tbl">
              <colgroup><col style="width:120px" /><col style="width:150px" /><col /><col style="width:130px" /><col style="width:96px" /><col style="width:150px" /></colgroup>
              <thead><tr><th>Tipo</th><th>Código / Nº</th><th>Descripción</th><th>Responsable</th><th>Fecha</th><th>Estado</th></tr></thead>
              <tbody>
                @for (r of res()!.contenido; track $index) {
                  <tr [title]="tituloFila(r)" (dblclick)="abrir(r)">
                    <td class="nowrap">{{ r.tipo }}</td>
                    <td style="overflow:hidden">
                      <span class="code">{{ r.codigo }}</span>
                      @if (r.tipo === 'Expediente') { <div class="sub2">{{ cat.proceso(r.procesoId)?.nombre }}</div> }
                      @if (r.tipo === 'Trámite sissol') { <div class="sub2 mono ellipsis" [title]="r.codigoDetalle">{{ r.codigoDetalle }}</div> }
                    </td>
                    <td><div class="ellipsis" [title]="r.descripcion">{{ r.descripcion }}</div>@if (r.detalle) {<div class="sub2 ellipsis">{{ r.detalle }}</div>}</td>
                    <td class="nowrap">{{ r.responsableId ? cat.nombreCorto(r.responsableId) : '—' }}</td>
                    <td class="nowrap">{{ fd(r.fecha) }}</td>
                    <td class="small">{{ r.estado || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="res()!.total" que="resultados" singular="resultado" (cambiar)="irPagina($event)" (actualizar)="ejecutar()" />
        } @else {
          <div class="bu-wrap"><sp-vacio icono="search" [titulo]="res() ? 'Sin resultados' : 'Sin búsqueda'" /></div>
          <sp-paginador [pagina]="1" [total]="0" [vacio]="res() ? 'Sin resultados' : 'Sin búsqueda'" />
        }
      </section>
    </div>
  `,
})
export class BusquedaPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(BusquedaApi);
  private readonly expedientes = inject(ExpedientesApi);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);
  private readonly menus = inject(Menus);
  private readonly dialogos = inject(Dialogos);
  protected readonly cat = inject(CatalogoServicio);

  protected readonly estados = ESTADOS;
  protected readonly donde = DONDE;
  protected readonly porPagina = POR_PAGINA;
  protected readonly fd = fd;
  protected c: Criterios = { ...VACIOS };
  protected en: Record<string, boolean> = { exp: true, sis: true, doc: true, act: true };
  /** Criterios de la última búsqueda (el paginador y Exportar usan estos, no lo que se esté escribiendo). */
  private ultima: CriteriosBusqueda | null = null;
  protected readonly res = signal<Pagina<FilaBusqueda> | null>(null);
  protected readonly pagina = signal(1);
  protected readonly buscando = signal(false);

  constructor() {
    // ?q= (desde la búsqueda de la barra superior): busca ese texto
    effect(() => {
      const q = this.v.ruta().q['q'];
      if (q === undefined) {
        return;
      }
      untracked(() => {
        this.c = { ...VACIOS, q };
        this.vs.actualizarHref(this.v, {});
        void this.buscar();
      });
    });
  }

  private criterios(): CriteriosBusqueda {
    const sel = DONDE.map(d => d[0]).filter(k => this.en[k]);
    return {
      q: this.c.q.trim(), codigo: this.c.codigo.trim(), sis: this.c.sis.trim(), causa: this.c.causa.trim(), persona: this.c.persona.trim(),
      proceso: this.c.proceso, estado: this.c.estado, responsable: this.c.resp ? +this.c.resp : null, desde: this.c.desde, hasta: this.c.hasta,
      en: sel.length ? sel.join(',') : 'ninguno',
    };
  }

  /** Cada búsqueda nueva empieza en la página 1. */
  protected async buscar(): Promise<void> {
    this.ultima = this.criterios();
    this.pagina.set(1);
    await this.ejecutar();
  }

  protected async ejecutar(): Promise<void> {
    if (!this.ultima) {
      return;
    }
    this.buscando.set(true);
    try {
      const r = await this.api.buscar({ ...this.ultima, pagina: this.pagina(), tamano: POR_PAGINA });
      this.res.set(r);
      this.pagina.set(r.pagina);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo completar la búsqueda'));
    } finally {
      this.buscando.set(false);
    }
  }

  protected irPagina(p: number): void {
    this.pagina.set(p);
    void this.ejecutar();
  }

  protected limpiar(): void {
    this.c = { ...VACIOS };
    this.ultima = null;
    this.res.set(null);
    this.pagina.set(1);
  }

  protected tituloFila(r: FilaBusqueda): string {
    switch (r.tipo) {
      case 'Expediente': return 'Doble clic para abrir el expediente ' + r.codigo;
      case 'Trámite sissol': return 'Doble clic para ver el trámite ' + r.codigo;
      case 'Documento': return 'Doble clic para abrir el documento';
      default: return 'Doble clic para ver el historial de ' + r.codigo;
    }
  }

  protected abrir(r: FilaBusqueda): void {
    if (r.tipo === 'Expediente') {
      void this.router.navigateByUrl('/expediente/' + r.codigo);
    } else if (r.tipo === 'Actuación') {
      void this.router.navigateByUrl(`/expediente/${r.codigo}?tab=historial`);
    } else if (r.tipo === 'Trámite sissol' && r.emtrId) {
      this.dialogos.abrir(VistaTramite, { emtrId: r.emtrId }, { pestana: 'Trámite ' + r.codigo, icono: 'inbox' });
    } else if (r.tipo === 'Documento' && r.expediente && r.archivoId) {
      const cod = r.expediente;
      const id = r.archivoId;
      this.dialogos.abrir(VisorVentana, { nombre: r.descripcion, cargar: () => this.expedientes.archivo(cod, id) }, { pestana: r.descripcion, icono: 'eye' });
    }
  }

  protected exportar(ev: MouseEvent): void {
    const c = this.ultima;
    if (!c) {
      return;
    }
    const ir = (formato: 'xlsx' | 'pdf' | 'csv') => async () => {
      try {
        const d = await this.api.exportar(c, formato);
        guardarArchivo(d.blob, d.nombre);
        this.avisos.ok('Exportación generada', d.nombre);
      } catch (e) {
        this.avisos.error(mensajeError(e, 'No se pudo exportar'));
      }
    };
    this.menus.abrir(ev.currentTarget as HTMLElement, [
      { texto: 'Excel (.xlsx)', icono: 'file', accion: ir('xlsx') },
      { texto: 'PDF', icono: 'pdf', accion: ir('pdf') },
      { texto: 'CSV', icono: 'list', accion: ir('csv') },
    ], { derecha: true });
  }
}
