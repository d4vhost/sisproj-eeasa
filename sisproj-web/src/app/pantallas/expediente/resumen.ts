import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { dinero, fd, pl } from '../../nucleo/formato/formato';
import { esCausa, valorCampo } from '../../nucleo/formularios/campos';
import { Icono } from '../../nucleo/ui/icono';
import { etiquetaSeguimiento } from '../nuevo/filas';
import { ExpedienteCtx, Pestana, situacion } from './contexto';

interface Li {
  d?: string;
  t: string;
  sub?: string;
  mono?: string;
  tt: string;
  cls?: string;
}


/**
 * Resumen · SOLO LECTURA: un recuadro por pestaña con lo esencial. Clic en el recuadro o en «Ver detalle» = ir a esa pestaña.
 * Los recuadros de abajo se llenan con lo más reciente hasta el alto de la ventana (lo que no cabe se oculta desde el final,
 * sin cortar líneas; al cambiar el tamaño se vuelven a llenar).
 */
@Component({
  selector: 'sp-xp-resumen',
  imports: [Icono, NgTemplateOutlet],
  host: { class: 'stack rs' },
  template: `
    @if (x.det(); as d) {
      <section class="pnl rs-card rs-datos" title="Clic para ver «Datos y partes» en detalle" (click)="ir('datos')">
        <div class="pnl-h">
          <h3><svg spIc="form"></svg>Datos y partes</h3>
          <div class="acts"><a class="rs-go" href="" title="Ver todo y actualizar en «Datos y partes»" (click)="ir('datos', $event)">Ver detalle<svg spIc="chevR"></svg></a></div>
        </div>
        <div class="pnl-b rs-l">
          <div class="stepper rs-stp">
            @for (s of x.etapas(); track $index; let i = $index) {
              <div class="stp" [class.done]="x.archivado() || i < d.etapa" [class.cur]="!x.archivado() && i === d.etapa">
                <span class="o">@if (x.archivado() || i < d.etapa) {<svg spIc="check"></svg>} @else { {{ i + 1 }} }</span><span>{{ s }}</span>
              </div>
            }
          </div>
          <div class="rs-cols">
            <div>
              <div class="rs-ct">Clasificación</div>
              @for (r of clasif(); track r[0]) {
                <div class="rs-i ellipsis" [title]="r[2] || ''"><span class="k">{{ r[0] }}:</span>&ngsp;<span class="v">{{ r[1] }}@if (r[3]) { · <span class="mono">{{ r[3] }}</span>}</span></div>
              }
            </div>
            <div>
              <div class="rs-ct">Datos específicos</div>
              @for (f of campos().slice(0, 6); track f.k) {
                <div class="rs-i ellipsis" [title]="f.v"><span class="k">{{ f.l }}:</span>&ngsp;<span class="v">{{ f.v }}</span></div>
              } @empty {
                <div class="rs-i muted">Sin datos específicos</div>
              }
              @if (campos().length > 6) { <div class="rs-i muted">y {{ pl(campos().length - 6, 'campo más', 'campos más') }}</div> }
            </div>
            <div>
              <div class="rs-ct">Partes <span class="muted" style="font-weight:500">· {{ d.partes.length }}</span></div>
              @for (p of d.partes.slice(0, 4); track $index) {
                <div class="rs-i ellipsis" [title]="p.nombre"><span class="k">{{ p.rol }}:</span>&ngsp;<span class="v"><b>{{ p.nombre }}</b></span></div>
              } @empty {
                <div class="rs-i muted">Sin partes registradas</div>
              }
              @if (d.partes.length > 4) { <div class="rs-i muted">y {{ pl(d.partes.length - 4, 'parte más', 'partes más') }}</div> }
              <div class="rs-i ellipsis"><span class="k">Relacionados:</span>&ngsp;<span class="v">
                @for (r of d.relaciones; track r.id; let u = $last) {<span class="mono">{{ r.codigo }}</span>@if (!u) {, }} @empty {<span class="muted">ninguno</span>}
              </span></div>
            </div>
          </div>
          @if (d.antecedentes) {
            <div class="rs-ant" [title]="d.antecedentes"><span class="k">Antecedentes:</span> {{ d.antecedentes }}</div>
          }
        </div>
      </section>
      <div class="grid g4" style="align-items:stretch">
        <section class="pnl rs-card" title="Clic para ver «Documentos adjuntos» en detalle" (click)="ir('docs')">
          <div class="pnl-h"><h3><svg spIc="file"></svg>Documentos adjuntos</h3><div class="acts"><a class="rs-go" href="" title="Ver todo y actualizar en «Documentos adjuntos»" (click)="ir('docs', $event)">Ver detalle<svg spIc="chevR"></svg></a></div></div>
          <div class="pnl-b rs-l">
            <div class="rs-i ellipsis"><span class="k">Trámites sissol:</span>&ngsp;<span class="v"><b>{{ d.tramites.length }}</b>@if (d.tramites.length) {<span class="muted"> · {{ pl(adjuntos(), 'adjunto') }}</span>}</span></div>
            <div class="rs-i ellipsis"><span class="k">Documentos externos:</span>&ngsp;<span class="v"><b>{{ x.externos().length }}</b></span></div>
            @if (recientes().length) {
              <div class="rs-sub">Más recientes</div>
              @for (r of recientes(); track $index) { <ng-container *ngTemplateOutlet="li; context: { $implicit: r }" /> }
            }
          </div>
        </section>
        <section class="pnl rs-card" title="Clic para ver «Actuaciones y plazos» en detalle" (click)="ir('actuaciones')">
          <div class="pnl-h"><h3><svg spIc="gavel"></svg>Actuaciones y plazos</h3><div class="acts"><a class="rs-go" href="" title="Ver todo y actualizar en «Actuaciones y plazos»" (click)="ir('actuaciones', $event)">Ver detalle<svg spIc="chevR"></svg></a></div></div>
          <div class="pnl-b rs-l">
            <div class="rs-i ellipsis"><span class="k">Plazos pendientes:</span>&ngsp;<span class="v"><b>{{ x.pendientesAct().length }}</b>@if (x.vencidas().length; as n) {&ngsp;<span style="color:var(--bad);font-weight:600">· {{ n }} vencido{{ n > 1 ? 's' : '' }}</span>}</span></div>
            <div class="rs-i ellipsis"><span class="k">Actuaciones:</span>&ngsp;<span class="v"><b>{{ d.actuaciones.length }}</b></span></div>
            @if (proximos().length) {
              <div class="rs-sub">Próximos plazos</div>
              @for (r of proximos(); track $index) { <ng-container *ngTemplateOutlet="li; context: { $implicit: r }" /> }
            }
            @if (ultimasAct().length) {
              <div class="rs-sub">Últimas actuaciones</div>
              @for (r of ultimasAct(); track $index) { <ng-container *ngTemplateOutlet="li; context: { $implicit: r }" /> }
            }
          </div>
        </section>
        <section class="pnl rs-card" title="Clic para ver «Historial» en detalle" (click)="ir('historial')">
          <div class="pnl-h"><h3><svg spIc="history"></svg>Historial</h3><div class="acts"><a class="rs-go" href="" title="Ver todo y actualizar en «Historial»" (click)="ir('historial', $event)">Ver detalle<svg spIc="chevR"></svg></a></div></div>
          <div class="pnl-b rs-l">
            <div class="rs-i ellipsis"><span class="k">Eventos registrados:</span>&ngsp;<span class="v"><b>{{ d.historial.length }}</b></span></div>
            @if (d.historial[0]; as h) { <div class="rs-i ellipsis"><span class="k">Desde:</span>&ngsp;<span class="v">{{ fd(h.fechaHora) }}</span></div> }
            @if (eventos().length) {
              <div class="rs-sub">Últimos eventos</div>
              @for (r of eventos(); track $index) { <ng-container *ngTemplateOutlet="li; context: { $implicit: r }" /> }
            }
          </div>
        </section>
        <section class="pnl rs-card" [title]="'Clic para ver «' + titRes() + '» en detalle'" (click)="ir('resolucion')">
          <div class="pnl-h"><h3><svg [spIc]="x.esFis() ? 'dollar' : 'archive'"></svg>{{ titRes() }}</h3><div class="acts"><a class="rs-go" href="" [title]="'Ver todo y actualizar en «' + titRes() + '»'" (click)="ir('resolucion', $event)">Ver detalle<svg spIc="chevR"></svg></a></div></div>
          <div class="pnl-b rs-l">
            @if (x.esFis()) {
              @let rp = d.reparacion;
              <div class="rs-i ellipsis"><span class="k">Fijado:</span>&ngsp;<span class="v">@if (rp?.monto) {<b>{{ dinero(rp?.monto) }}</b>} @else {<span class="muted">sin monto</span>}</span></div>
              <div class="rs-i ellipsis"><span class="k">Pagado:</span>&ngsp;<span class="v"><b>{{ dinero(rp?.pagado ?? 0) }}</b>@if (rp?.pagos?.length) {<span class="muted"> · {{ pl(rp!.pagos.length, 'pago') }}</span>}</span></div>
              @if (rp?.monto) { <div class="rs-i ellipsis"><span class="k">Saldo:</span>&ngsp;<span class="v"><b>{{ dinero(rp?.saldo ?? 0) }}</b></span></div> }
            }
            @if (resol(); as r) {
              <div class="rs-i ellipsis" [title]="r.tipo + ' · ' + r.resultado"><span class="k">Resolución:</span>&ngsp;<span class="v">{{ r.tipo }} · {{ r.resultado }}</span></div>
              <div class="rs-i ellipsis"><span class="k">Fecha:</span>&ngsp;<span class="v">{{ fd(r.fecha) }}</span></div>
            } @else {
              <div class="rs-i muted">Sin resolución registrada</div>
            }
            @if (x.archivado()) {
              <div class="rs-i ellipsis" [title]="ubicacion()"><span class="k">Archivo:</span>&ngsp;<span class="v">{{ ubicacion() }}</span></div>
            } @else {
              <div class="rs-sub">Para archivar</div>
              <div class="rs-li" [class.ok]="!!resol()" [class.warn]="!resol()"><span class="d"><svg [spIc]="resol() ? 'check' : 'alert'"></svg></span><span class="t">{{ resol() ? 'Resolución registrada' : 'Falta registrar la resolución' }}</span></div>
              <div class="rs-li" [class.ok]="!x.pendientesAct().length" [class.warn]="x.pendientesAct().length">
                <span class="d"><svg [spIc]="x.pendientesAct().length ? 'alert' : 'check'"></svg></span>
                <span class="t">{{ x.pendientesAct().length ? pl(x.pendientesAct().length, 'actividad pendiente', 'actividades pendientes') : 'Sin actividades pendientes' }}</span>
              </div>
            }
            @if (x.esFis() && pagos().length) {
              <div class="rs-sub">Pagos</div>
              @for (r of pagos(); track $index) { <ng-container *ngTemplateOutlet="li; context: { $implicit: r }" /> }
            }
          </div>
        </section>
      </div>
      <ng-template #li let-r>
        <div [class]="'rs-li ' + (r.cls || '')" [title]="r.tt"><span class="d">{{ fd(r.d) }}</span><span class="t">@if (r.mono) {Trámite <span class="mono">{{ r.mono }}</span>}{{ r.t }}@if (r.sub) {<span class="muted"> · {{ r.sub }}</span>}</span></div>
      </ng-template>
    }
  `,
})
export class TabResumen {
  protected readonly x = inject(ExpedienteCtx);
  private readonly cat = inject(CatalogoServicio);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly fd = fd;
  protected readonly pl = pl;
  protected readonly dinero = dinero;

  protected readonly titRes = computed(() => (this.x.esFis() ? 'Reparación y resolución' : 'Resolución y archivo'));
  /** [rótulo, valor, título, número en monoespaciada]. */
  protected readonly clasif = computed<[string, string, string?, string?][]>(() => {
    const d = this.x.det();
    if (!d) return [];
    const e = d.resumen;
    const g = this.cat.grupo(e.grupoId);
    const sp = this.cat.subproceso(e.subprocesoId);
    const ca = this.cat.categoria(e.categoriaId);
    const subTxt = sp ? `${sp.nombre}${ca ? ' / ' + ca.nombre : ''}` : '';
    const l: [string, string, string?, string?][] = [['Proceso', this.x.proceso()?.nombre ?? '']];
    if (g) l.push(['Grupo', `${g.codigo}. ${g.nombre}`, g.nombre]);
    if (sp) l.push(['Subproceso', `${sp.codigo}. ${subTxt}`, subTxt]);
    const etapa = this.x.etapas()[Math.min(d.etapa, this.x.etapas().length - 1)];
    if (e.seguimiento && e.seguimiento !== etapa) l.push([etiquetaSeguimiento(sp?.seguimientoTipo) ?? 'Seguimiento', e.seguimiento]);
    const origen = [d.tramites.length ? 'Trámite sissol' : '', d.externos.length ? 'Documento externo' : ''].filter(Boolean).join(' y ') || 'Registro manual';
    const ing = d.vinculos.find(v => /ingreso/i.test(v.relacion ?? '')) ?? d.vinculos[0];
    l.push(['Origen', origen, undefined, ing?.numeroTramite ?? d.externos[0]?.codigo]);
    if (d.colaboradores.length) l.push(['Colaboradores', d.colaboradores.map(c => this.cat.nombreCorto(c)).join(', ')]);
    return l;
  });
  protected readonly campos = computed(() => {
    const d = this.x.det();
    if (!d) return [];
    const causa = (d.resumen.numCausa ?? '').trim();
    return this.x
      .campos()
      .filter(f => !esCausa(f) && !(this.x.esFis() && f.k === 'reparacion'))
      .map(f => ({ k: f.k, l: f.l, v: valorCampo(f, d.datos[f.k]).trim() }))
      .filter(f => f.v && f.v !== causa);
  });
  protected readonly adjuntos = computed(() => (this.x.det()?.tramites ?? []).reduce((s, t) => s + (t.numAdjuntos || 0), 0));
  protected readonly recientes = computed<Li[]>(() => {
    const d = this.x.det();
    if (!d) return [];
    const l: Li[] = [
      ...this.x.externos().map(x => ({ d: x.fecha, t: x.nombre, sub: x.tipoDocumento, tt: x.nombre })),
      ...d.tramites.map(t => ({ d: t.fechaIngreso, t: '', mono: t.numeroTramite, sub: t.asunto, tt: t.asunto ?? '' })),
    ];
    return l.sort((a, b) => (b.d ?? '').localeCompare(a.d ?? '')).slice(0, 8);
  });
  protected readonly proximos = computed<Li[]>(() =>
    [...this.x.pendientesAct()]
      .sort((a, b) => (a.fechaLimite + (a.hora ?? '')).localeCompare(b.fechaLimite + (b.hora ?? '')))
      .slice(0, 4)
      .map(a => ({ d: a.fechaLimite, t: a.descripcion, tt: a.descripcion, cls: situacion(a) === 'vencida' ? 'bad' : '' })),
  );
  protected readonly ultimasAct = computed<Li[]>(() =>
    (this.x.det()?.actuaciones ?? []).slice(-4).reverse().map(a => ({ d: a.fechaHora, t: a.titulo, tt: a.titulo })),
  );
  protected readonly eventos = computed<Li[]>(() =>
    (this.x.det()?.historial ?? []).slice(-8).reverse().map(h => ({ d: h.fechaHora, t: h.tipo, sub: h.titulo, tt: h.tipo + ': ' + h.titulo })),
  );
  protected readonly resol = computed(() => {
    const c = this.x.det()?.cierre;
    return c?.resultado ? { tipo: c.tipoResolucion || 'Resolución', resultado: c.resultado, fecha: c.fechaCierre } : null;
  });
  protected readonly ubicacion = computed(() => this.x.det()?.cierre?.ubicacion || this.x.e()?.ubicacion || '—');
  protected readonly pagos = computed<Li[]>(() =>
    (this.x.det()?.reparacion?.pagos ?? [])
      .slice()
      .reverse()
      .slice(0, 4)
      .map(p => ({ d: p.fecha, t: dinero(p.monto), sub: (p.descripcion ?? '').split(' · ')[0], tt: dinero(p.monto) })),
  );

  constructor() {
    const ro = new ResizeObserver(() => this.ajustar());
    ro.observe(this.el);
    inject(DestroyRef).onDestroy(() => ro.disconnect());
    afterRenderEffect(() => {
      this.x.det();
      this.ajustar();
    });
  }

  protected ir(t: Pestana, ev?: Event): void {
    ev?.preventDefault();
    ev?.stopPropagation();
    this.x.pestana.set(t);
  }

  /** Oculta desde el final lo que no cabe en cada recuadro de abajo (y el subtítulo que quede solo). */
  private ajustar(): void {
    this.el.querySelectorAll<HTMLElement>('.g4 .rs-l').forEach(b => {
      const hijos = Array.from(b.children) as HTMLElement[];
      hijos.forEach(h => (h.style.display = ''));
      const li = hijos.filter(h => h.classList.contains('rs-li'));
      let n = 0;
      while (b.scrollHeight > b.clientHeight + 1 && li.length && n++ < 60) {
        li.pop()!.style.display = 'none';
      }
      hijos.forEach((h, i) => {
        if (!h.classList.contains('rs-sub')) return;
        const sig = hijos.slice(i + 1).find(s => s.style.display !== 'none');
        if (!sig || !sig.classList.contains('rs-li')) h.style.display = 'none';
      });
    });
  }
}
