import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ExpedienteFila, FiltroExpedientes, ListadoExpedientes } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { fd } from '../../nucleo/formato/formato';
import { Sesion } from '../../nucleo/sesion/sesion';
import { Avisos } from '../../nucleo/ui/avisos';
import { Icono } from '../../nucleo/ui/icono';
import { Menus } from '../../nucleo/ui/menu';
import { Paginador, Vacio, Venc, Who, claseEstado } from '../../nucleo/ui/presentacion';
import { guardarArchivo } from '../../nucleo/ui/visor';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { ESTADOS, PRIORIDADES_FILTRO } from './estados';

const ORIGENES: [string, string][] = [['', 'Todos'], ['sis', 'Trámites sissol'], ['ext', 'Externos']];
/** 2026-12-03: máximo 10 expedientes por página en todas las secciones. */
const POR_PAGINA = 10;

interface Filtros {
  q: string;
  proceso: string;
  grupo: string;
  subproceso: string;
  estado: string;
  resp: string;
  prio: string;
  desde: string;
  hasta: string;
  origen: string;
}
const VACIOS: Filtros = { q: '', proceso: '', grupo: '', subproceso: '', estado: '', resp: '', prio: '', desde: '', hasta: '', origen: '' };

/**
 * Expedientes jurídicos (todos, cada proceso y cada grupo) y Expedientes archivados. Cada persona ve solo sus expedientes
 * (a cargo o como colaboradora); el administrador ve todos. Sin columna «Acciones»: doble clic en la fila abre el expediente.
 */
@Component({
  selector: 'sp-listado-expedientes',
  imports: [RouterLink, Icono, Paginador, Vacio, Venc, Who, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">{{ archivados ? 'Consultas' : proc() ? 'Gestión jurídica' : 'General' }}</div>
        <h1>{{ archivados ? 'Expedientes archivados' : proc()?.nombre ?? 'Expedientes jurídicos' }}</h1>
        <div class="sub">{{ subtitulo() }}</div>
      </div>
      <span spWinCtl></span>
    </div>
    @if (grupo()) {
      <section class="pnl mb12">
        <div class="pnl-b">
          <div class="sec-title">Subprocesos</div>
          <div class="row wrap">
            <button type="button" class="chip" [style]="f().subproceso ? CHIP_OFF : ''" (click)="cambiar('subproceso', '')">Todas</button>
            @for (s of grupo()!.subprocesos; track s.id) {
              @if (s.activo) {
                <button type="button" class="chip" [style]="f().subproceso === '' + s.id ? '' : CHIP_OFF" (click)="cambiar('subproceso', '' + s.id)">
                  {{ s.codigo }}. {{ s.nombre }}<span class="muted" [style.color]="f().subproceso === '' + s.id ? 'inherit' : null">{{ datos()?.subprocesos?.[s.id] ?? 0 }}</span>
                </button>
              }
            }
          </div>
        </div>
      </section>
    }
    <section class="pnl">
      @if (!archivados) {
        <div class="tabs" style="padding:0 8px" role="tablist" aria-label="Origen de los expedientes">
          @for (o of origenes; track o[0]) {
            <button type="button" class="tab" [class.on]="f().origen === o[0]" [attr.aria-pressed]="f().origen === o[0]" (click)="cambiar('origen', o[0])">
              {{ o[1] }}<span class="n">{{ datos()?.conteos?.[o[0]] ?? 0 }}</span>
            </button>
          }
        </div>
      }
      <div class="toolbar">
        <div class="inp-ic" style="flex:1 1 auto;width:auto">
          <svg spIc="search"></svg>
          <input class="inp" placeholder="Código, Nº de trámite sissol, Nº de oficio, Nº de causa, persona o asunto…" autocomplete="off" aria-label="Buscar expedientes"
                 [value]="f().q" (input)="buscar($any($event.target).value)" />
        </div>
        <button type="button" class="btn" [class.pri]="avanzado()" (click)="avanzado.set(!avanzado())">
          <svg spIc="filter"></svg>Filtros avanzados@if (chips().length) {<span class="bdg nodot" style="background:#fff;color:var(--brand-700)">{{ chips().length }}</span>}
        </button>
        @if (archivados) {
          <button type="button" class="btn" (click)="exportar($event)"><svg spIc="download"></svg>Exportar</button>
        }
      </div>
      @if (avanzado()) {
        <div style="padding:14px 16px;border-bottom:1px solid var(--line);background:var(--surface-2)">
          <div class="fgrid">
            <div class="fld c3"><label>Estado</label>
              <select class="sel" [value]="f().estado" (change)="cambiar('estado', $any($event.target).value)">
                <option value="">Todos</option>
                @for (x of estados; track x) { <option [value]="x" [selected]="f().estado === x">{{ x }}</option> }
              </select>
            </div>
            <div class="fld c3"><label>Responsable</label>
              <select class="sel" (change)="cambiar('resp', $any($event.target).value)">
                <option value="">Todos</option>
                @for (u of cat.responsables(); track u.id) { <option [value]="u.id" [selected]="f().resp === '' + u.id">{{ u.nombreCorto }}</option> }
              </select>
            </div>
            <div class="fld c3"><label>Prioridad</label>
              <select class="sel" (change)="cambiar('prio', $any($event.target).value)">
                <option value="">Todas</option>
                @for (x of prioridades; track x) { <option [value]="x" [selected]="f().prio === x">{{ x }}</option> }
              </select>
            </div>
            <div class="fld c3"><label>Módulo</label>
              <select class="sel" (change)="cambiarModulo($any($event.target).value)">
                <option value="">Todos</option>
                @for (p of cat.procesos(); track p.id) { <option [value]="p.id" [selected]="f().proceso === p.id">{{ p.nombre }}</option> }
              </select>
            </div>
            <div class="fld c3"><label>Apertura desde</label><input class="inp" type="date" [value]="f().desde" (change)="cambiar('desde', $any($event.target).value)" /></div>
            <div class="fld c3"><label>Apertura hasta</label><input class="inp" type="date" [value]="f().hasta" (change)="cambiar('hasta', $any($event.target).value)" /></div>
            <div class="c3 row" style="align-items:flex-end;justify-content:flex-end"><button type="button" class="btn" (click)="limpiar()">Limpiar filtros</button></div>
          </div>
        </div>
      }
      @if (chips().length) {
        <div class="fchips">
          <span class="xs muted b">Filtros activos:</span>
          @for (c of chips(); track c[0]) {
            <span class="chip">{{ c[1] }}<button type="button" aria-label="Quitar filtro" (click)="cambiar(c[0], '')"><svg spIc="x"></svg></button></span>
          }
        </div>
      }
      @if (filas().length) {
        <div class="tbl-wrap">
          <table class="tbl cards">
            <thead>
              <tr>
                @if (archivados) {
                  <th class="sort stick" [class.sorted]="orden() === 'codigo'" (click)="ordenar('codigo')">Código<span class="si"><svg [spIc]="icoOrden('codigo')"></svg></span></th>
                  <th>Tipo de proceso</th><th>Asunto</th><th>Responsable</th>
                  <th class="sort" [class.sorted]="orden() === 'cierre'" (click)="ordenar('cierre')">Fecha de archivo<span class="si"><svg [spIc]="icoOrden('cierre')"></svg></span></th>
                  <th>Ubicación física</th><th>Resultado</th>
                } @else {
                  <th>Nº trámite sissol</th><th>Nº de oficio</th>
                  @for (c of columnas(); track c.k) {
                    <th [class]="'sort ' + (c.cls || '')" [class.sorted]="orden() === c.k" (click)="ordenar(c.k)">{{ c.l }}<span class="si"><svg [spIc]="icoOrden(c.k)"></svg></span></th>
                  }
                }
              </tr>
            </thead>
            <tbody>
              @for (e of filas(); track e.id) {
                <tr [title]="'Doble clic para abrir el expediente ' + e.codigo" (dblclick)="abrir(e)">
                  @if (archivados) {
                    <td class="stick"><span class="code">{{ e.codigo }}</span></td>
                    <td>{{ cat.proceso(e.procesoId)?.nombre }}<div class="sub2">{{ cat.grupo(e.grupoId)?.nombre }}</div></td>
                    <td style="min-width:220px"><div class="clamp2">{{ e.asunto }}</div></td>
                    <td><span [spWho]="e.responsableId"></span></td>
                    <td class="nowrap">{{ fd(e.fechaCierre) }}</td>
                    <td class="small muted">{{ e.ubicacion || 'Archivo jurídico' }}</td>
                    <td>{{ e.resultado || '—' }}</td>
                  } @else {
                    <td class="nowrap">
                      @for (n of e.tramites; track $index) { <span class="mono" style="overflow-wrap:anywhere;display:block">{{ n }}</span> } @empty { <span class="small muted">No aplica</span> }
                    </td>
                    <td style="min-width:108px;max-width:170px">
                      @for (n of e.oficios; track $index) { <span class="mono small" style="overflow-wrap:anywhere;display:block">{{ n }}</span> } @empty { <span class="small muted">No aplica</span> }
                    </td>
                    <td class="nowrap"><span class="code">{{ e.codigo }}</span>@if (e.prioridad === 'Urgente') {<div class="mt4"><span class="bdg bad nodot">Urgente</span></div>}</td>
                    <td style="min-width:220px;max-width:380px">
                      <div class="clamp2" style="font-weight:500">{{ e.asunto }}</div>
                      <div class="sub2">{{ proc() ? '' : (cat.proceso(e.procesoId)?.nombre ?? '') + ' · ' }}{{ cat.grupo(e.grupoId)?.nombre }}</div>
                    </td>
                    <td class="hm" style="min-width:118px;max-width:150px"><span class="mono small">{{ e.numCausa }}</span></td>
                    @if (verResp()) {
                      <td class="hm"><span [spWho]="e.responsableId"></span>@if (e.colaboradores) {<div class="sub2">+{{ e.colaboradores }} colaborador</div>}</td>
                    }
                    <td><span [class]="'bdg ' + claseEstado(e.estado)">{{ e.estado }}</span></td>
                    <td class="hm nowrap">
                      @if (e.proximaFecha) {
                        <span [spVenc]="e.proximaFecha"></span>
                        <div class="sub2" style="max-width:128px;overflow:hidden;text-overflow:ellipsis" [title]="e.proximaActividad || ''">{{ e.proximaActividad }}</div>
                      } @else {
                        <span class="venc none">Sin plazos</span>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="total()" que="expedientes" singular="expediente" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
      } @else if (cargado()) {
        <sp-vacio icono="folder" [titulo]="archivados ? 'No hay expedientes archivados' : 'Ningún expediente coincide'">
          @if (!archivados) {
            <div class="row" style="justify-content:center">
              <button type="button" class="btn" (click)="limpiar()">Limpiar filtros</button>
              <a class="btn pri" routerLink="/nuevo"><svg spIc="plus"></svg>Nuevo expediente</a>
            </div>
          }
        </sp-vacio>
      }
    </section>
  `,
})
export class ListadoPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(ExpedientesApi);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);
  private readonly menus = inject(Menus);
  private readonly cont = inject(Contadores);
  private readonly sesion = inject(Sesion);
  protected readonly cat = inject(CatalogoServicio);

  protected readonly archivados = this.v.ruta().nombre === 'archivados';
  protected readonly origenes = ORIGENES;
  protected readonly estados = ESTADOS;
  protected readonly prioridades = PRIORIDADES_FILTRO;
  protected readonly porPagina = POR_PAGINA;
  protected readonly CHIP_OFF = 'background:#fff;color:var(--text);border-color:var(--line-2)';
  protected readonly fd = fd;
  protected readonly claseEstado = claseEstado;

  protected readonly f = signal<Filtros>({ ...VACIOS });
  /** Texto que se busca (el de la caja, 250 ms después de dejar de escribir). */
  private readonly qBuscar = signal('');
  protected readonly avanzado = signal(false);
  protected readonly pagina = signal(1);
  protected readonly orden = signal(this.archivados ? 'cierre' : 'ult');
  protected readonly dir = signal(-1);
  protected readonly datos = signal<ListadoExpedientes | null>(null);
  protected readonly cargado = signal(false);
  protected readonly filas = computed(() => this.datos()?.pagina.contenido ?? []);
  protected readonly total = computed(() => this.datos()?.pagina.total ?? 0);
  protected readonly proc = computed(() => (this.f().proceso ? this.cat.proceso(this.f().proceso) : undefined));
  protected readonly grupo = computed(() => {
    const g = this.f().grupo && !this.archivados ? this.cat.grupo(+this.f().grupo) : undefined;
    return g && this.proc()?.grupos.some(x => x.id === g.id) ? g : undefined;
  });
  protected readonly verResp = computed(() => this.sesion.esAdmin() || !!this.datos()?.variosResponsables);
  protected readonly columnas = computed(() => {
    const l: { k: string; l: string; cls?: string }[] = [{ k: 'codigo', l: 'Código' }, { k: 'asunto', l: 'Asunto' }, { k: 'causa', l: 'Nº de causa', cls: 'hm' }];
    if (this.verResp()) {
      l.push({ k: 'resp', l: 'Responsable' });
    }
    l.push({ k: 'estado', l: 'Estado' }, { k: 'venc', l: 'Próximo vencimiento', cls: 'hm' });
    return l;
  });
  protected readonly subtitulo = computed(() => {
    if (this.archivados) {
      return 'Consulta histórica. La trazabilidad completa se conserva de forma permanente.';
    }
    const p = this.proc();
    if (p) {
      return this.grupo()?.nombre ?? p.descripcion ?? '';
    }
    return (this.sesion.esAdmin() ? 'Todos los expedientes jurídicos' : 'Sus expedientes jurídicos') + ', creados desde sissol o desde documentos externos.';
  });
  protected readonly chips = computed(() => {
    const f = this.f();
    const c: [keyof Filtros, string][] = [];
    if (f.q) c.push(['q', `Texto: «${f.q}»`]);
    if (f.estado) c.push(['estado', `Estado: ${f.estado}`]);
    if (f.resp) c.push(['resp', `Responsable: ${this.cat.nombreCorto(+f.resp)}`]);
    if (f.prio) c.push(['prio', `Prioridad: ${f.prio}`]);
    if (f.desde) c.push(['desde', `Desde ${fd(f.desde)}`]);
    if (f.hasta) c.push(['hasta', `Hasta ${fd(f.hasta)}`]);
    return c;
  });

  /** Dirección propia de la ventana (proceso y grupo): las demás entradas (?q=, ?estado=…) se aplican y se quitan. */
  private propia = '';
  private tq: ReturnType<typeof setTimeout> | undefined;
  private pedido = 0;

  constructor() {
    // cada entrada por enlace reinicia los filtros; la ordenación se conserva
    effect(() => {
      const q = this.v.ruta().q;
      const clave = JSON.stringify(q);
      if (clave === this.propia) {
        return;
      }
      untracked(() => {
        const g = q['grupo'] ?? '';
        this.f.set({ ...VACIOS, q: q['q'] ?? '', proceso: this.archivados ? '' : q['mod'] ?? '', grupo: this.archivados ? '' : g, estado: this.archivados ? '' : q['estado'] ?? '',
          resp: q['resp'] ?? '', origen: q['orig'] === 'sis' ? 'sis' : q['orig'] ? 'ext' : '' });
        this.qBuscar.set(q['q'] ?? '');
        this.pagina.set(1);
        this.avanzado.set(false);
        const propia: Record<string, string> = {};
        if (q['mod'] && !this.archivados) {
          propia['mod'] = q['mod'];
          if (g) propia['grupo'] = g;
        }
        this.propia = JSON.stringify(propia);
        if (clave !== this.propia) {
          this.vs.actualizarHref(this.v, propia);
        }
      });
    });
    // título de la ventana: el proceso o el grupo con que se abrió
    effect(() => {
      const q = this.v.ruta().q;
      if (this.archivados || !q['mod']) {
        return;
      }
      const p = this.cat.proceso(q['mod']);
      const g = q['grupo'] ? this.cat.grupo(+q['grupo']) : undefined;
      if (p) {
        this.v.titulo.set(g?.nombre ?? p.nombre);
      }
    });
    effect(() => {
      this.qBuscar();
      this.pagina();
      this.orden();
      this.dir();
      this.cont.pendientes();
      const f = this.f();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar(f));
      }
    });
  }

  private filtro(f = this.f()): FiltroExpedientes {
    const archivados = this.archivados || f.estado === 'Archivado';
    return {
      q: this.qBuscar(), proceso: f.proceso, grupo: this.grupo() ? +f.grupo : null, subproceso: this.grupo() && f.subproceso ? +f.subproceso : null,
      estado: f.estado, responsable: f.resp ? +f.resp : null, prioridad: f.prio, desde: f.desde, hasta: f.hasta,
      origen: this.archivados ? '' : f.origen, archivados, orden: this.orden(), dir: this.dir(),
    };
  }

  async cargar(f = this.f()): Promise<void> {
    const n = ++this.pedido;
    try {
      const r = await this.api.listar({ ...this.filtro(f), pagina: this.pagina(), tamano: POR_PAGINA });
      if (n !== this.pedido) {
        return;
      }
      this.datos.set(r);
      this.cargado.set(true);
      if (r.pagina.pagina !== this.pagina()) {
        this.pagina.set(r.pagina.pagina);
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer el listado de expedientes'));
    }
  }

  protected cambiar(k: keyof Filtros, valor: string): void {
    this.f.update(f => ({ ...f, [k]: valor }));
    if (k === 'q') {
      this.qBuscar.set(valor);
    }
    this.pagina.set(1);
  }

  protected cambiarModulo(p: string): void {
    this.f.update(f => ({ ...f, proceso: p, grupo: '', subproceso: '' }));
    this.pagina.set(1);
  }

  protected buscar(t: string): void {
    this.f.update(f => ({ ...f, q: t }));
    clearTimeout(this.tq);
    this.tq = setTimeout(() => {
      this.qBuscar.set(t.trim());
      this.pagina.set(1);
    }, 250);
  }

  protected limpiar(): void {
    this.f.update(f => ({ ...VACIOS, proceso: f.proceso, grupo: f.grupo, origen: f.origen }));
    this.qBuscar.set('');
    this.pagina.set(1);
  }

  protected ordenar(k: string): void {
    if (this.orden() === k) {
      this.dir.update(d => -d);
    } else {
      this.orden.set(k);
      this.dir.set(1);
    }
  }

  protected icoOrden(k: string): string {
    return this.orden() === k ? (this.dir() > 0 ? 'chevU' : 'chevD') : 'sort';
  }

  protected abrir(e: ExpedienteFila): void {
    void this.router.navigateByUrl('/expediente/' + e.codigo);
  }

  protected exportar(ev: MouseEvent): void {
    const ir = (formato: 'xlsx' | 'pdf' | 'csv') => async () => {
      try {
        const d = await this.api.exportar(this.filtro(), formato);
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
