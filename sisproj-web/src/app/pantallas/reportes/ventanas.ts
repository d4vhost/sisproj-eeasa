import { Component, WritableSignal, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { DetalleReporteFila, EnvioReporte, PagoReporte, ReporteDetalle, ReportePagos } from '../../nucleo/api/modelos';
import { ReportesApi } from '../../nucleo/api/reportes.api';
import { dd, dinero, fd, fdLarga, hoyIso, iso, pl } from '../../nucleo/formato/formato';
import { impImprimir } from '../../nucleo/impresion/impresion';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador, Vacio } from '../../nucleo/ui/presentacion';
import { VisorVentana, guardarArchivo } from '../../nucleo/ui/visor';
import { VistaTramite } from '../sissol/vista-tramite';
import { rmDefecto, rmEnCurso, rmHtml, rmMeses, rmNombre } from './mensual';

/** 10 registros por página en las ventanas de Reportes (la tabla reserva el alto de 10 filas). */
export const RP_POR_PAGINA = 10;

/** Lo que comparten la pantalla y sus ventanas: proceso elegido y fechas de «Procesos pagados entre fechas». */
export interface EstadoReporte {
  proceso: () => string;
  modulo: () => string;
  pd: WritableSignal<string>;
  ph: WritableSignal<string>;
}

export const rpFechas = (pd: string, ph: string) => `Del ${pd ? fd(pd) : '—'} al ${ph ? fd(ph) : '—'}`;

/** «tipo · medio · observación» del pago, como lo guarda «Registrar pago». */
export function partesPago(s?: string): { tipo: string; medio: string } {
  const p = (s ?? '').split(' · ');
  const medio = (p[1] ?? '').trim();
  return { tipo: (p[0] ?? '').trim(), medio: medio === 'Sin medio' ? '' : medio };
}

/* ---------------------------------------------------------------- Procesos pagados entre fechas */

/**
 * Ventana «Procesos pagados entre fechas»: fechas arriba, 10 pagos por página, comprobantes que se abren en el visor y doble clic
 * para abrir el expediente. Al cambiar las fechas se actualiza también el resumen de la pantalla.
 */
@Component({
  selector: 'sp-rp-pagos',
  imports: [MdlH, Icono, Paginador, Vacio],
  host: { class: 'mdl rp-win', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Procesos pagados entre fechas" sub="Pagos de reparación integral"></div>
    <div class="mdl-b">
      <section class="pnl rp-box">
        <div class="toolbar rp-fechas">
          <label class="small b" for="rw-pd">Desde</label>
          <input class="inp sm" type="date" id="rw-pd" [value]="e.pd()" (change)="fecha('pd', $event)" />
          <label class="small b" for="rw-ph">Hasta</label>
          <input class="inp sm" type="date" id="rw-ph" [value]="e.ph()" (change)="fecha('ph', $event)" />
          <span class="sp"></span>
          @if (r()?.pagos) {
            <span class="small">{{ pl(r()!.pagos, 'pago') }} en {{ pl(r()!.procesos, 'proceso', 'procesos') }} · Total recuperado: <b>{{ dinero(r()!.total) }}</b></span>
          }
        </div>
        <div class="rp-list">
          @if (filas().length) {
            <div class="tbl-wrap rp-wrap">
              <table class="tbl compact rp-tbl">
                <colgroup><col style="width:104px"><col style="width:120px"><col style="width:170px"><col><col style="width:120px"><col style="width:170px"><col style="width:210px"></colgroup>
                <thead><tr><th>Fecha de pago</th><th>Expediente</th><th>Nº de causa</th><th>Asunto</th><th class="right">Valor pagado</th><th>Respaldo · medio</th><th>Comprobantes</th></tr></thead>
                <tbody>
                  @for (p of filas(); track p.id) {
                    @let pp = partes(p);
                    <tr [title]="'Doble clic para abrir el expediente ' + p.codigo" (dblclick)="abrir(p.codigo)">
                      <td class="nowrap">{{ fd(p.fecha) }}</td>
                      <td class="nowrap"><span class="code">{{ p.codigo }}</span></td>
                      <td><div class="mono small ellipsis" [title]="p.causa || ''">{{ p.causa || '—' }}</div></td>
                      <td><div class="ellipsis" [title]="p.asunto">{{ p.asunto }}</div><div class="sub2 ellipsis">{{ cat.proceso(p.procesoId)?.nombre }}</div></td>
                      <td class="right b nowrap">{{ dinero(p.monto) }}</td>
                      <td><div class="small ellipsis">{{ pp.tipo || '—' }}</div>@if (pp.medio) {<div class="sub2 ellipsis">{{ pp.medio }}</div>}</td>
                      <td>
                        <div class="rp-docs">
                          @for (a of p.archivos; track a.id) {
                            <button type="button" class="doclink" [title]="a.nombre" (click)="ver(p, a.id, a.nombre)" (dblclick)="$event.stopPropagation()"><svg spIc="file"></svg><span class="ellipsis">{{ a.nombre }}</span></button>
                          } @empty {
                            <span class="faint small">Sin adjunto</span>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="rp-wrap">
              @if (cargado()) {
                <sp-vacio icono="dollar" titulo="Sin pagos en estas fechas" [texto]="'No hay pagos de reparación integral registrados ' + rpFechas(e.pd(), e.ph()).toLowerCase() + '.'" />
              }
            </div>
          }
          <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="r()?.pagina?.total ?? 0" que="pagos" singular="pago" vacio="Sin pagos"
                        (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
        </div>
      </section>
    </div>
  `,
})
export class PagosVentana {
  protected readonly d = inject(DIALOGO) as DialogoRef<EstadoReporte>;
  protected readonly e = this.d.datos;
  private readonly api = inject(ReportesApi);
  private readonly exp = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly router = inject(Router);
  protected readonly cat = inject(CatalogoServicio);
  protected readonly porPagina = RP_POR_PAGINA;
  protected readonly fd = fd;
  protected readonly pl = pl;
  protected readonly dinero = dinero;
  protected readonly rpFechas = rpFechas;
  protected readonly partes = (p: PagoReporte) => partesPago(p.descripcion);

  protected readonly pagina = signal(1);
  protected readonly r = signal<ReportePagos | null>(null);
  protected readonly cargado = signal(false);
  protected readonly filas = computed(() => this.r()?.pagina.contenido ?? []);
  private pedido = 0;

  constructor() {
    effect(() => {
      this.e.pd();
      this.e.ph();
      this.pagina();
      untracked(() => void this.cargar());
    });
  }

  async cargar(): Promise<void> {
    const n = ++this.pedido;
    try {
      const r = await this.api.pagos(this.e.pd(), this.e.ph(), this.pagina(), RP_POR_PAGINA);
      if (n !== this.pedido) return;
      this.r.set(r);
      this.cargado.set(true);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron leer los pagos'));
    }
  }

  /** Al cambiar una fecha: la lista vuelve a la página 1 (y el resumen de la pantalla se actualiza solo). */
  protected fecha(k: 'pd' | 'ph', ev: Event): void {
    this.e[k].set((ev.target as HTMLInputElement).value);
    this.pagina.set(1);
  }

  protected ver(p: PagoReporte, id: number, nombre: string): void {
    this.dialogos.abrir(VisorVentana, { nombre, cargar: () => this.exp.archivo(p.codigo, id) }, { pestana: nombre, icono: 'eye' });
  }

  protected abrir(codigo: string): void {
    void this.router.navigateByUrl('/expediente/' + codigo);
  }
}

/* ---------------------------------------------------------------- Detalle de expedientes y trámites */

/**
 * Ventana «Detalle de expedientes y trámites»: 10 registros por página, sin colores (solo lo vencido en rojo); doble clic abre el
 * expediente o, si aún no tiene expediente, el trámite sissol.
 */
@Component({
  selector: 'sp-rp-detalle',
  imports: [MdlH, Paginador, Vacio],
  host: { class: 'mdl rp-win rp-det', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Detalle de expedientes y trámites" [sub]="sub()"></div>
    <div class="mdl-b">
      <section class="pnl rp-box">
        <div class="rp-list">
          @if (filas().length) {
            <div class="tbl-wrap rp-wrap">
              <table class="tbl compact rp-tbl">
                <colgroup><col style="width:9%"><col style="width:10%"><col style="width:11%"><col><col style="width:10%"><col style="width:8.5%"><col style="width:7.5%"><col style="width:11%"><col style="width:9.5%"><col style="width:8.5%"></colgroup>
                <thead><tr><th>Código · causa</th><th># sissol · oficio</th><th>Clasificación</th><th>Asunto · origen</th><th>Estado · responsable</th><th>Apertura</th><th>Actividades</th><th>Próxima actividad</th><th>Última actuación</th><th>Resultado</th></tr></thead>
                <tbody>
                  @for (x of filas(); track $index) {
                    @if (x.codigo) {
                      <tr [title]="'Doble clic para abrir el expediente ' + x.codigo" (dblclick)="abrir(x)">
                        <td><span class="code">{{ x.codigo }}</span><div class="sub2 mono ellipsis" [title]="x.causa || ''">{{ x.causa || '—' }}</div></td>
                        <td><div class="ellipsis mono small" [title]="x.sissol || 'No aplica'">{{ x.sissol || 'No aplica' }}</div><div class="sub2 ellipsis" [title]="x.oficio || 'No aplica'">{{ x.oficio || 'No aplica' }}</div></td>
                        <td><div class="ellipsis" [title]="cat.proceso(x.procesoId)?.nombre || ''">{{ cat.proceso(x.procesoId)?.nombre }}</div><div class="sub2 ellipsis" [title]="x.grupo || ''">{{ x.grupo }}</div></td>
                        <td><div class="ellipsis" [title]="x.asunto">{{ x.asunto }}</div><div class="sub2 ellipsis" [title]="x.origen || ''">{{ x.origen }}</div></td>
                        <td><div class="ellipsis" [title]="x.estado">{{ x.estado }}</div><div class="sub2 ellipsis" [title]="x.responsable || ''">{{ cat.nombreCorto(x.responsableId) || x.responsable }}</div></td>
                        <td class="nowrap">{{ fd(x.apertura) }}<div class="sub2">{{ x.dias }} días · {{ x.prioridad }}</div></td>
                        <td class="nowrap">{{ pl(x.pendientes ?? 0, 'pendiente') }}<div class="sub2">@if (x.vencidas) {<span class="rp-bad">{{ pl(x.vencidas, 'vencida') }}</span>} @else {0 vencidas}</div></td>
                        <td>
                          @if (x.proxima) {
                            <div class="ellipsis" [title]="x.proxima">{{ x.proxima }}</div>
                            <div class="sub2 ellipsis">{{ fd(x.proximaFecha) }} · @switch (plazo(x.proximaFecha!)) {
                              @case (-1) {<span class="rp-bad">Vencida</span>}
                              @case (0) {<span class="rp-bad">Vence hoy</span>}
                              @default {En {{ pl(plazo(x.proximaFecha!), 'día') }}}
                            }</div>
                          } @else { <span class="muted">—</span> }
                        </td>
                        <td>
                          @if (x.ultima) {
                            <div class="ellipsis" [title]="x.ultima">{{ x.ultima }}</div><div class="sub2 ellipsis">{{ fd(x.ultimaFecha) }}</div>
                          } @else { <span class="muted">—</span> }
                        </td>
                        <td>
                          @if (x.resultado) { <div class="ellipsis" [title]="x.resultado">{{ x.resultado }}</div> }
                          @else if (x.recuperado) { <div>Recuperado</div> }
                          @else { <span class="muted">—</span> }
                          @if (x.recuperado) { <div class="sub2 ellipsis" title="Valor recuperado">{{ dinero(x.recuperado) }}</div> }
                        </td>
                      </tr>
                    } @else {
                      <tr [title]="'Doble clic para ver el trámite sissol ' + x.sissol" (dblclick)="abrir(x)">
                        <td><span class="faint small">Sin expediente</span></td>
                        <td><div class="ellipsis mono small" [title]="x.sissol || ''">{{ x.sissol }}</div><div class="sub2 ellipsis" [title]="x.oficio || 'No aplica'">{{ x.oficio || 'No aplica' }}</div></td>
                        <td><div class="ellipsis">Trámite sissol</div><div class="sub2 ellipsis">Sin expediente</div></td>
                        <td><div class="ellipsis" [title]="x.asunto">{{ x.asunto }}</div><div class="sub2 ellipsis" [title]="x.solicitante || ''">{{ x.solicitante }}</div></td>
                        <td><div class="ellipsis">Sin vincular</div><div class="sub2 ellipsis" [title]="x.responsable || ''">{{ x.responsable }}</div></td>
                        <td class="nowrap">{{ fd(x.apertura) }}<div class="sub2">{{ x.dias }} días</div></td>
                        <td><span class="muted">—</span></td><td><span class="muted">—</span></td><td><span class="muted">—</span></td><td><span class="muted">—</span></td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="rp-wrap">@if (cargado()) {<sp-vacio icono="rows" titulo="Sin registros" />}</div>
          }
          <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="r()?.pagina?.total ?? 0" que="registros" singular="registro"
                        (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
        </div>
      </section>
    </div>
  `,
})
export class DetalleVentana {
  protected readonly d = inject(DIALOGO) as DialogoRef<EstadoReporte>;
  private readonly api = inject(ReportesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly router = inject(Router);
  protected readonly cat = inject(CatalogoServicio);
  protected readonly porPagina = RP_POR_PAGINA;
  protected readonly fd = fd;
  protected readonly pl = pl;
  protected readonly dinero = dinero;

  protected readonly pagina = signal(1);
  protected readonly r = signal<ReporteDetalle | null>(null);
  protected readonly cargado = signal(false);
  protected readonly filas = computed(() => this.r()?.pagina.contenido ?? []);
  protected readonly sub = computed(() => {
    const r = this.r();
    return r ? `${this.d.datos.modulo()} · ${pl(r.expedientes, 'expediente')} · ${pl(r.sissol, 'trámite sissol sin vincular', 'trámites sissol sin vincular')}` : this.d.datos.modulo();
  });
  private pedido = 0;

  constructor() {
    effect(() => {
      this.pagina();
      untracked(() => void this.cargar());
    });
  }

  async cargar(): Promise<void> {
    const n = ++this.pedido;
    try {
      const r = await this.api.detalle(this.d.datos.proceso(), this.pagina(), RP_POR_PAGINA);
      if (n !== this.pedido) return;
      this.r.set(r);
      this.cargado.set(true);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer el detalle'));
    }
  }

  /** Días que faltan (−1 = ya venció; 0 = vence hoy). */
  protected plazo(f: string): number {
    const n = dd(f);
    return n < 0 ? -1 : n;
  }

  protected abrir(x: DetalleReporteFila): void {
    if (x.codigo) {
      void this.router.navigateByUrl('/expediente/' + x.codigo);
    } else if (x.emtrId) {
      this.dialogos.abrir(VistaTramite, { emtrId: x.emtrId }, { pestana: 'Trámite ' + x.sissol, icono: 'inbox' });
    }
  }
}

/* ---------------------------------------------------------------- Exportar reporte */

type Fmt = 'xlsx' | 'pdf' | 'csv';
export const RP_FMT: { id: Fmt; n: string; ic: string }[] = [
  { id: 'xlsx', n: 'Excel', ic: 'grid' },
  { id: 'pdf', n: 'PDF', ic: 'file' },
  { id: 'csv', n: 'CSV', ic: 'list' },
];
/** Columnas del reporte en Excel y CSV (las mismas del servidor). */
const RP_COLS = ['Tipo de registro', 'Código', '# sissol', 'ID de oficio', 'Nº de causa', 'Proceso jurídico', 'Grupo', 'Subproceso', 'Categoría específica',
  'Asunto', 'Origen', 'Responsable', 'Estado', 'Prioridad', 'Fecha de apertura / ingreso', 'Días de gestión', 'Actividades pendientes', 'Actividades vencidas',
  'Próxima actividad', 'Fecha de la próxima actividad', 'Última actuación', 'Fecha de la última actuación', 'Resultado', 'Reparación integral fijada (USD)',
  'Valor recuperado (USD)', 'Saldo pendiente (USD)', 'Pagos de reparación integral (fecha · valor)'];

/** Lo que se recuerda mientras la sesión esté abierta (como el prototipo). */
const recuerdo: { fmt: Fmt; mes: string } = { fmt: 'xlsx', mes: '' };

export interface DatosExportar extends EstadoReporte {
  registros: number;
}

/**
 * «Exportar reporte»: Excel (hojas «Reporte» y «Reparación integral») o CSV los genera el servidor; PDF es el reporte mensual con el
 * formato de la EEASA (se elige el mes; por defecto el último completo) que se abre en el cuadro de impresión.
 */
@Component({
  selector: 'sp-rp-exportar',
  imports: [MdlH, Icono],
  host: { class: 'mdl xl rp-exp', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Exportar reporte" [sub]="d.datos.modulo()"></div>
    <div class="mdl-b">
      <div class="sec-title">Formato</div>
      <div class="rp-fmts">
        @for (f of formatos; track f.id) {
          <button type="button" class="opt rp-fmt" [class.on]="fmt() === f.id" [attr.aria-pressed]="fmt() === f.id" (click)="elegir(f.id)">
            <span class="rd"></span>
            <span style="min-width:0"><h4 class="row gap4"><svg [spIc]="f.ic"></svg>{{ f.n }}<span class="xs muted mono" style="font-weight:500">.{{ f.id }}</span></h4></span>
          </button>
        }
      </div>
      <div class="divider"></div>
      @if (fmt() !== 'pdf') {
        <div>
          <div class="sec-title">Columnas · {{ pl(d.datos.registros, 'registro') }}</div>
          <div class="row wrap" style="gap:6px">@for (c of columnas; track c) {<span class="bdg outline nodot">{{ c }}</span>}</div>
        </div>
      } @else {
        <div class="fld">
          <label for="ex-m">Mes del reporte</label>
          <select class="sel" id="ex-m" style="max-width:280px" (change)="mes.set($any($event.target).value)">
            @for (k of meses; track k) {<option [value]="k" [selected]="k === mes()">{{ rmNombre(k) }}{{ rmEnCurso(k) ? ' (en curso)' : '' }}</option>}
          </select>
          <div class="xs muted mt8">Reporte del mes con el encabezado de la EEASA: los números frente al mes anterior, gráficas y tablas de lo importante. Se abre el cuadro de impresión, donde también puede elegir «Guardar como PDF».</div>
        </div>
      }
    </div>
    <div class="mdl-f">
      <span class="sp"></span>
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn" [disabled]="ocupado()" (click)="descargar()">
        @if (fmt() === 'pdf') {<svg spIc="printer"></svg>Generar PDF} @else {<svg spIc="download"></svg>Descargar {{ nombre() }}}
      </button>
    </div>
  `,
})
export class ExportarDialogo {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosExportar>;
  private readonly api = inject(ReportesApi);
  private readonly avisos = inject(Avisos);
  private readonly cat = inject(CatalogoServicio);
  protected readonly formatos = RP_FMT;
  protected readonly columnas = RP_COLS;
  protected readonly meses = rmMeses();
  protected readonly rmNombre = rmNombre;
  protected readonly rmEnCurso = rmEnCurso;
  protected readonly pl = pl;

  protected readonly fmt = signal<Fmt>(recuerdo.fmt);
  protected readonly mes = signal(this.meses.includes(recuerdo.mes) ? recuerdo.mes : rmDefecto());
  protected readonly ocupado = signal(false);
  protected readonly nombre = computed(() => RP_FMT.find(f => f.id === this.fmt())!.n);

  constructor() {
    effect(() => {
      recuerdo.fmt = this.fmt();
      recuerdo.mes = this.mes();
    });
  }

  protected elegir(f: Fmt): void {
    this.fmt.set(f);
  }

  protected async descargar(): Promise<void> {
    const e = this.d.datos;
    this.ocupado.set(true);
    try {
      if (this.fmt() === 'pdf') {
        const D = await this.api.mensual(this.mes(), e.proceso());
        this.d.cerrar();
        impImprimir(rmHtml(D, id => this.cat.proceso(id)?.nombre ?? id), () => this.avisos.error('No se pudo abrir el cuadro de impresión'));
        return;
      }
      const f = this.fmt() as 'xlsx' | 'csv';
      const r = await this.api.exportar(f, e.proceso(), e.pd(), e.ph());
      guardarArchivo(r.blob, r.nombre);
      this.d.cerrar();
      this.avisos.ok('Reporte descargado', `${r.nombre} · ${pl(e.registros, 'registro')}`);
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo generar el reporte'));
    } finally {
      this.ocupado.set(false);
    }
  }
}

/* ---------------------------------------------------------------- Programar envío */

export interface DatosEnvio extends EstadoReporte {
  registros: number;
  envio: EnvioReporte;
}

const FRECUENCIAS: EnvioReporte['frecuencia'][] = ['Semanal', 'Mensual', 'Trimestral'];
const CADA: Record<string, string> = { Semanal: 'cada semana', Mensual: 'cada mes', Trimestral: 'cada trimestre' };

/** Primer envío: semanal, el próximo lunes; mensual, el día 1 del mes siguiente; trimestral, el día 1 del próximo trimestre. */
export function primerEnvio(f: string, hoy = hoyIso()): string {
  const [y, m, d] = hoy.split('-').map(Number);
  const x = new Date(y, m - 1, d);
  if (f === 'Semanal') {
    x.setDate(x.getDate() + ((8 - x.getDay()) % 7 || 7));
  } else {
    const k = f === 'Trimestral' ? 3 - (x.getMonth() % 3) : 1;
    x.setMonth(x.getMonth() + k, 1);
  }
  return iso(x);
}

/**
 * «Programar envío del reporte»: el reporte completo llega por correo a los encargados elegidos (lista «Encargados que reciben
 * reportes», su correo institucional), en el formato, la frecuencia y la hora indicados. Devuelve el envío guardado (o null si se
 * dejó de enviar).
 */
@Component({
  selector: 'sp-rp-envio',
  imports: [MdlH, Icono],
  host: { class: 'mdl lg rp-env', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Programar envío del reporte"></div>
    <div class="mdl-b">
      <div class="row mb8"><div class="sec-title" style="margin:0">Destinatarios</div><span class="sp"></span><button type="button" class="btn xs ghost" (click)="todos()">Marcar todos</button></div>
      <div class="pnl" style="max-height:236px;overflow:auto">
        @for (i of lista; track i.id) {
          <label class="li" style="align-items:center;cursor:pointer;padding:8px 12px">
            <input type="checkbox" [checked]="dest().includes(i.extra!)" (change)="marcar(i.extra!, $any($event.target).checked)" />
            <div class="grow" style="min-width:0"><div class="small b">{{ i.valor }}</div><div class="xs muted mono">{{ i.extra }}</div></div>
          </label>
        }
      </div>
      <div class="fgrid">
        <div class="fld c4"><label for="se-f">Formato del adjunto</label>
          <select class="sel" id="se-f" (change)="fmt.set($any($event.target).value)">@for (f of formatos; track f.id) {<option [value]="f.id" [selected]="fmt() === f.id">{{ f.n }} (.{{ f.id }})</option>}</select></div>
        <div class="fld c4"><label for="se-q">Frecuencia</label>
          <select class="sel" id="se-q" (change)="freq.set($any($event.target).value)">@for (f of frecuencias; track f) {<option [selected]="freq() === f">{{ f }}</option>}</select></div>
        <div class="fld c4"><label for="se-h">Hora de envío</label><input class="inp" type="time" id="se-h" [value]="hora()" (input)="hora.set($any($event.target).value)" /></div>
      </div>
      <div class="alert info mt12" style="padding:8px 12px"><svg spIc="mail"></svg>
        <div class="small">
          @if (dest().length) {
            Se enviará el reporte completo ({{ pl(d.datos.registros, 'registro') }}) en <b>{{ nombreFmt() }}</b>, {{ cada[freq()] }}, a <b>{{ pl(dest().length, 'destinatario') }}</b>.
            Primer envío: <b>{{ fdLarga(primer()) }}, {{ hora() || '08:00' }}</b>, desde {{ remitente }}.
          } @else {
            Marque al menos un destinatario.
          }
        </div>
      </div>
    </div>
    <div class="mdl-f">
      @if (d.datos.envio.programado) {
        <button type="button" class="btn" [disabled]="ocupado()" (click)="dejar()">Dejar de enviar</button>
      }
      <span class="sp"></span>
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="!dest().length || ocupado()" (click)="programar()"><svg spIc="send"></svg>Programar envío</button>
    </div>
  `,
})
export class ProgramarEnvio {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosEnvio, EnvioReporte | null>;
  private readonly api = inject(ReportesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly cat = inject(CatalogoServicio);
  protected readonly lista = this.cat.items('dest_reportes').filter(i => i.activo && i.extra);
  protected readonly formatos = RP_FMT;
  protected readonly frecuencias = FRECUENCIAS;
  protected readonly cada = CADA;
  protected readonly pl = pl;
  protected readonly fdLarga = fdLarga;
  protected readonly remitente = this.cat.parametro('correo.remitente', 'sisproj-noreply@eeasa.com.ec');

  private readonly e = this.d.datos.envio;
  protected readonly dest = signal<string[]>(this.e.programado ? this.e.destinatarios : this.lista.slice(0, 2).map(i => i.extra!));
  protected readonly fmt = signal<EnvioReporte['formato']>(this.e.formato || 'pdf');
  protected readonly freq = signal<EnvioReporte['frecuencia']>(this.e.frecuencia || 'Mensual');
  protected readonly hora = signal(this.e.hora || '08:00');
  protected readonly ocupado = signal(false);
  protected readonly primer = computed(() => primerEnvio(this.freq()));
  protected readonly nombreFmt = computed(() => RP_FMT.find(f => f.id === this.fmt())!.n);

  protected marcar(correo: string, si: boolean): void {
    this.dest.update(l => (si ? [...l.filter(x => x !== correo), correo] : l.filter(x => x !== correo)));
  }

  protected todos(): void {
    const all = this.lista.every(i => this.dest().includes(i.extra!));
    this.dest.set(all ? [] : this.lista.map(i => i.extra!));
  }

  protected async programar(): Promise<void> {
    if (!this.dest().length) return;
    this.ocupado.set(true);
    try {
      // los correos en el orden de la lista
      const dest = this.lista.map(i => i.extra!).filter(c => this.dest().includes(c));
      const r = await this.api.programar({ destinatarios: dest, formato: this.fmt(), frecuencia: this.freq(), hora: this.hora() || '08:00', proceso: this.d.datos.proceso() });
      this.d.cerrar(r);
      this.avisos.ok('Envío programado', `${pl(dest.length, 'destinatario')} · ${r.frecuencia.toLowerCase()} · primer envío ${fd(r.proximoEnvio)} ${r.hora}`);
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo programar el envío'));
    } finally {
      this.ocupado.set(false);
    }
  }

  protected async dejar(): Promise<void> {
    const ok = await this.dialogos.confirmar({ titulo: 'Dejar de enviar el reporte', mensaje: 'El reporte ya no se enviará por correo a los destinatarios elegidos.', ok: 'Dejar de enviar' });
    if (!ok) return;
    this.ocupado.set(true);
    try {
      await this.api.cancelar();
      this.d.cerrar(null);
      this.avisos.ok('Envío cancelado', 'El reporte ya no se enviará por correo.');
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo cancelar el envío'));
    } finally {
      this.ocupado.set(false);
    }
  }
}
