import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { mensajeError } from '../../nucleo/api/http';
import { DocumentoSissol, FichaTramite, TareaSissol } from '../../nucleo/api/modelos';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { fd, fdl, fdt, iconoDoc, tamano } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Vacio, Venc, claseEstado, claseSissol, claseVinculacion } from '../../nucleo/ui/presentacion';
import { VisorVentana } from '../../nucleo/ui/visor';
import { Descartar } from './descartar';

type Pestana = 'res' | 'tar' | 'doc' | 'sum' | 'asg';

/** Clase de la insignia de una tarea de sissol según su estado. */
export function claseTarea(estado?: string | null): string {
  const e = (estado || '').toUpperCase();
  if (/ANULAD/.test(e)) return 'bad';
  if (/FINALIZ|ATENDID|CERRAD/.test(e)) return 'ok';
  if (/REASIGN|DELEG/.test(e)) return 'outline';
  if (/NO RECIBID|PENDIENTE|REABIERT/.test(e)) return 'warn';
  if (/RECIBID|EN TRAMITE|PROCESO/.test(e)) return 'info';
  return 'neu';
}

const COLOR: Record<string, [string, string]> = {
  ok: ['#EEF7E3', '#3A7300'], warn: ['#FFF4E0', '#A86400'], info: ['#E3F2FD', '#2C6DA0'],
  bad: ['var(--bad-bg)', 'var(--bad)'], neu: ['#EEEEEE', '#646464'], outline: ['#EEEEEE', '#646464'],
};

/**
 * Ver trámite (solo lectura) en el panel lateral: VW_JUR_TRAMITE + tareas, documentos, sumillas y asignaciones.
 * Datos: emtrId del trámite y, opcionalmente, la pestaña con que se abre.
 */
@Component({
  selector: 'sp-ficha-tramite',
  imports: [RouterLink, MdlH, Icono, Vacio, Venc],
  host: { class: 'drw', style: 'width:680px', role: 'dialog' },
  template: `
    @if (f(); as f) {
      <div class="drw-h" spMdlH [lateral]="true" [sub]="sub()"><span titulo class="mono">{{ f.tramite.numeroTramite }}</span></div>
      <div class="drw-b">
        <div class="tabs" style="margin:-18px -20px 16px;padding:0 12px">
          @for (t of pestanas; track t[0]) {
            <button type="button" class="tab" [class.on]="tab() === t[0]" (click)="tab.set(t[0])">{{ t[1] }}@if (n(t[0]) !== null) {<span class="n">{{ n(t[0]) }}</span>}</button>
          }
        </div>
        @switch (tab()) {
          @case ('res') {
            <dl class="dl two mb16">
              <div><dt>Número de trámite</dt><dd class="mono">{{ f.tramite.numeroTramite }}</dd></div>
              <div><dt>Número de oficio</dt><dd class="mono">{{ f.tramite.numeroOficio || '—' }}</dd></div>
              <div><dt>Fecha de ingreso</dt><dd>{{ fdl(f.tramite.fechaIngreso) }}, {{ f.tramite.fechaIngreso?.slice(11, 16) }}</dd></div>
              <div><dt>Tipo de entrada</dt><dd>{{ f.tramite.tipoEntrada || '—' }}</dd></div>
              <div><dt>Solicitante</dt><dd>{{ f.tramite.solicitante }}</dd></div>
              <div><dt>Tipo de solicitante</dt><dd>{{ f.tramite.tipoSolicitante || '—' }}</dd></div>
              <div><dt>Proceso sissol</dt><dd>{{ f.tramite.procesoSissol || '—' }}</dd></div>
              <div><dt>Agencia</dt><dd>{{ f.tramite.agencia || '—' }}</dd></div>
              <div style="grid-column:1/-1"><dt>Asunto</dt><dd>{{ f.tramite.asunto }}</dd></div>
              @if (f.tramite.observacion) { <div style="grid-column:1/-1"><dt>Observación</dt><dd>{{ f.tramite.observacion }}</dd></div> }
            </dl>
            <div class="grid g2 mb16" style="gap:12px">
              <div class="pnl">
                <div class="pnl-h"><h3><svg spIc="inbox"></svg>Estado del trámite · sissol</h3></div>
                <div class="pnl-b">
                  <div class="kv"><span class="k">Estado actual</span><span class="v"><span [class]="'bdg nodot ' + claseSissol(f.tramite.estadoCalculado)" title="Estado del trámite en sissol">{{ f.tramite.estadoCalculado }}</span></span></div>
                  <div class="kv"><span class="k">Archivado en sissol</span><span class="v">{{ f.archivadoSissol ? 'Sí' : 'No' }}</span></div>
                </div>
              </div>
              <div class="pnl">
                <div class="pnl-h"><h3><svg spIc="send"></svg>Estado de sus tareas · sissol</h3><div class="acts"><button type="button" class="btn ghost xs" (click)="tab.set('tar')">Ver</button></div></div>
                <div class="pnl-b">
                  <div class="kv"><span class="k">Tareas registradas</span><span class="v">{{ f.tareas.length }}</span></div>
                  <div class="kv"><span class="k">Pendientes</span><span class="v">{{ pendientes() }}</span></div>
                  <div class="kv"><span class="k">No recibidas</span><span class="v">{{ f.tareasNoRecibidas ?? 0 }}</span></div>
                </div>
              </div>
            </div>
            <div class="sec-title">Gestión jurídica · SISPROJ</div>
            <div class="row wrap mb12"><span [class]="'bdg ' + claseVinculacion(f.tramite.vinculacion)">{{ f.tramite.vinculacion }}</span></div>
            @for (v of f.vinculos; track v.expediente) {
              <div class="alert ok mb8">
                <svg spIc="checkcircle"></svg>
                <div class="grow">
                  Vinculado a <a class="mono b" [routerLink]="['/expediente', v.expediente]" (click)="d.cerrar()">{{ v.expediente }}</a>
                  @if (v.estadoExpediente) { · <span [class]="'bdg ' + claseEstado(v.estadoExpediente)">{{ v.estadoExpediente }}</span> }
                  <div class="small">{{ v.asunto }}</div>
                  @if (v.relacion) { <div class="xs muted mt4">Relación: {{ v.relacion }} · {{ fd(v.fecha) }}</div> }
                </div>
              </div>
            } @empty {
              @if (f.tramite.vinculacion === 'No requiere seguimiento') {
                <div class="alert info"><svg spIc="ban"></svg><div>Marcado sin seguimiento jurídico.<div class="small">Motivo: {{ f.tramite.motivo || '—' }}</div></div></div>
              } @else if (f.tramite.sugerido) {
                <div class="alert warn"><svg spIc="sparkle"></svg><div class="grow"><div class="at">Posible expediente relacionado</div>
                  <div class="small"><a class="mono b" [routerLink]="['/expediente', f.tramite.sugerido]" (click)="d.cerrar()">{{ f.tramite.sugerido }}</a> · {{ f.tramite.sugeridoPorque }}.</div></div></div>
              } @else {
                <div class="small muted">Aún no tiene expediente jurídico.</div>
              }
            }
          }
          @case ('tar') {
            <div class="tl">
              @for (o of arbol(); track o.t.etmtId; let ultima = $last) {
                @let c = color(o.t);
                @let abierta = abiertas().has(o.t.etmtId);
                <div class="tl-ev" [class.last]="ultima" [style.margin-left.px]="o.nivel * 22">
                  <div class="tl-node" [style.background]="c[0]" [style.color]="c[1]"><svg [spIc]="o.t.etmtIdAnterior == null ? 'inbox' : 'send'"></svg></div>
                  <div class="tl-card" [class.open]="abierta">
                    <div class="hd2">
                      <span class="tp" [style.color]="c[1]">Tarea #{{ o.t.numero }}{{ o.t.etmtIdAnterior == null ? ' · inicial' : ' · deriva de #' + numero(o.t.etmtIdAnterior) }}</span>
                      <span [class]="'bdg ' + claseTarea(o.t.estadoTarea)" title="Estado de la tarea en sissol">{{ o.t.estadoTarea }}</span>
                      <span class="tm">{{ fdt(o.t.fechaEnvio) }}</span>
                    </div>
                    <div class="tt2">{{ o.t.titulo }}</div>
                    <div class="ds">{{ o.t.remitenteNombre || o.t.remitenteUsuario || '—' }} → {{ o.t.destinatarioNombre || '—' }}</div>
                    <div class="ft">
                      <span><svg spIc="user"></svg>Responsable actual: <b style="color:var(--text)">{{ o.t.responsableNombre || o.t.responsableUsuario || '—' }}</b></span>
                      <span><svg spIc="clip"></svg>{{ o.t.numAdjuntos ?? 0 }}</span>
                      <span><svg spIc="scroll"></svg>{{ o.t.numSumillas ?? 0 }} sumilla{{ o.t.numSumillas !== 1 ? 's' : '' }}</span>
                      @if (o.t.pendiente === 'S' && o.t.fechaVencimiento) {
                        <span title="Vencimiento calculado por sissol; no es un plazo legal"><svg spIc="alarm"></svg>sissol: <span [spVenc]="o.t.fechaVencimiento.slice(0, 10)"></span></span>
                      }
                      <span class="sp"></span>
                      <button type="button" class="btn xs ghost" [attr.aria-expanded]="abierta" (click)="alternar(o.t.etmtId)">{{ abierta ? 'Ocultar' : 'Detalle' }}<svg [spIc]="abierta ? 'chevU' : 'chevD'"></svg></button>
                    </div>
                    <div class="xp">
                      <dl class="dl two">
                        @for (x of detalleTarea(o.t); track x[0]) { <div><dt>{{ x[0] }}</dt><dd>{{ x[1] }}</dd></div> }
                      </dl>
                    </div>
                  </div>
                </div>
              } @empty {
                <sp-vacio icono="send" titulo="Sin tareas" />
              }
            </div>
          }
          @case ('doc') {
            @if (f.adjuntos.length) {
              <div class="pnl">
                @for (x of f.adjuntos; track x.etadId) {
                  <div class="li origin-ref" style="align-items:center">
                    <div [class]="'icn ' + iconoDoc(x.nombre)[0]"><svg [spIc]="iconoDoc(x.nombre)[1]"></svg></div>
                    <div class="grow" style="min-width:0">
                      <div class="ttl ellipsis" style="font-weight:550">{{ x.nombre }}</div>
                      <div class="xs muted">{{ tamano(x.bytes) }} · Tarea #{{ x.etmtNumero }} · {{ fdt(x.fechaRegistro) }} · {{ x.subidoPorNombre || x.subidoPorUsuario || '—' }}</div>
                    </div>
                    <button type="button" class="btn xs" (click)="ver(x)"><svg spIc="eye"></svg>Ver</button>
                    <button type="button" class="btn xs icon" title="Descargar documento" aria-label="Descargar" (click)="descargar(x)"><svg spIc="download"></svg></button>
                  </div>
                }
              </div>
            } @else {
              <sp-vacio icono="file" titulo="Sin documentos" />
            }
          }
          @case ('sum') {
            <div class="row mb12">
              <div class="seg">
                <button type="button" [class.on]="filtroSum() === 'todas'" (click)="filtroSum.set('todas')">Todas<span class="n">{{ f.sumillas.length }}</span></button>
                <button type="button" [class.on]="filtroSum() === 'usr'" (click)="filtroSum.set('usr')">Registradas por usuarios<span class="n">{{ sumUsuario() }}</span></button>
                <button type="button" [class.on]="filtroSum() === 'auto'" (click)="filtroSum.set('auto')">Automáticas<span class="n">{{ f.sumillas.length - sumUsuario() }}</span></button>
              </div>
            </div>
            @if (sumillas().length) {
              <div class="pnl">
                @for (r of sumillas(); track $index) {
                  @let au = r.tipoSumilla === 'AUTOMATICA';
                  <div class="li">
                    <div class="icn" [class.b]="!au"><svg [spIc]="au ? 'refresh' : 'user'"></svg></div>
                    <div class="grow">
                      <div class="row wrap" style="gap:6px">
                        <span class="small b">{{ r.usuarioNombre || r.usuario }}</span><span class="mono xs muted">{{ r.usuario }}</span>
                        <span class="bdg nodot" [class.neu]="au" [class.info]="!au">{{ au ? 'Automática' : 'Usuario' }}</span>
                        <span class="sp"></span><span class="xs muted">{{ fdt(r.fechaRegistro) }}</span>
                      </div>
                      <div class="small mt4" style="color:var(--text-2)">{{ r.sumilla }}</div>
                      <div class="xs faint mt4">Tarea #{{ numero(r.etmtId) }}</div>
                    </div>
                  </div>
                }
              </div>
            } @else {
              <sp-vacio icono="scroll" titulo="Sin sumillas" />
            }
          }
          @case ('asg') {
            @for (g of asignaciones(); track g.t.etmtId) {
              <div class="sec-title mt12">Tarea #{{ g.t.numero }} · {{ g.t.titulo }}</div>
              <div class="pnl mb12">
                <div class="tbl-wrap">
                  <table class="tbl compact">
                    <thead><tr><th>Nº</th><th>Asignado</th><th>Tipo de asignación</th><th>Fecha de registro</th><th class="acts"></th></tr></thead>
                    <tbody>
                      @for (a of g.l; track $index; let ult = $last) {
                        <tr>
                          <td class="mono">{{ a.secuencia }}</td>
                          <td>{{ a.asignadoNombre || '—' }}<div class="sub2 mono">{{ a.asignadoUsuario }}</div></td>
                          <td>{{ a.subEstadoTexto }}</td>
                          <td class="nowrap">{{ fdt(a.fechaRegistro) }}</td>
                          <td class="acts">@if (ult) {<span class="bdg info nodot">Responsable actual</span>}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            } @empty {
              <sp-vacio icono="users" titulo="Sin asignaciones" />
            }
          }
        }
      </div>
      <div class="drw-f">
        <button type="button" class="btn" (click)="d.cerrar()">Cerrar</button>
        @if (f.tramite.vinculacion === 'Sin vincular') {
          <span class="sp"></span>
          <button type="button" class="btn ghost" (click)="descartar()"><svg spIc="ban"></svg>No requiere seguimiento</button>
        }
      </div>
    } @else {
      <div class="drw-h" spMdlH [lateral]="true" titulo="Trámite sissol"></div>
      <div class="drw-b">
        @if (error()) { <div class="alert bad"><svg spIc="xcircle"></svg><div>{{ error() }}</div></div> }
        @else { <div class="small muted"><span class="spin"></span> Consultando sissol…</div> }
      </div>
    }
  `,
})
export class FichaTramiteLateral {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ emtrId: number; tab?: Pestana }>;
  private readonly api = inject(SissolApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);

  protected readonly pestanas: [Pestana, string][] = [['res', 'Resumen'], ['tar', 'Tareas'], ['doc', 'Adjuntos'], ['sum', 'Sumillas'], ['asg', 'Asignaciones']];
  protected readonly f = signal<FichaTramite | null>(null);
  protected readonly error = signal('');
  protected readonly tab = signal<Pestana>(this.d.datos.tab ?? 'res');
  protected readonly abiertas = signal(new Set<number>());
  protected readonly filtroSum = signal<'todas' | 'usr' | 'auto'>('todas');

  protected readonly fd = fd;
  protected readonly fdl = fdl;
  protected readonly fdt = fdt;
  protected readonly tamano = tamano;
  protected readonly iconoDoc = iconoDoc;
  protected readonly claseSissol = claseSissol;
  protected readonly claseVinculacion = claseVinculacion;
  protected readonly claseEstado = claseEstado;
  protected readonly claseTarea = claseTarea;

  protected readonly sub = computed(() => {
    const t = this.f()?.tramite;
    if (!t) return '';
    return `Ingresado el ${fd(t.fechaIngreso)} a las ${t.fechaIngreso?.slice(11, 16) ?? ''}${t.numeroOficio ? ' · Oficio ' + t.numeroOficio : ''}`;
  });
  protected readonly pendientes = computed(() => (this.f()?.tareas ?? []).filter(t => t.pendiente === 'S').length);
  protected readonly sumUsuario = computed(() => (this.f()?.sumillas ?? []).filter(s => s.tipoSumilla === 'USUARIO').length);
  protected readonly sumillas = computed(() => {
    const F = this.filtroSum();
    return (this.f()?.sumillas ?? []).filter(s => F === 'todas' || (F === 'usr' ? s.tipoSumilla === 'USUARIO' : s.tipoSumilla !== 'USUARIO'));
  });
  /** Tareas en árbol: cada derivada debajo de la que la originó. */
  protected readonly arbol = computed(() => {
    const T = this.f()?.tareas ?? [];
    const ids = new Set(T.map(t => t.etmtId));
    const r: { t: TareaSissol; nivel: number }[] = [];
    const recorrer = (t: TareaSissol, n: number) => {
      r.push({ t, nivel: Math.min(n, 3) });
      T.filter(k => k.etmtIdAnterior === t.etmtId).forEach(k => recorrer(k, n + 1));
    };
    T.filter(t => t.etmtIdAnterior == null || !ids.has(t.etmtIdAnterior)).forEach(t => recorrer(t, 0));
    return r;
  });
  protected readonly asignaciones = computed(() => {
    const f = this.f();
    if (!f) return [];
    return f.tareas.map(t => ({ t, l: f.asignaciones.filter(a => a.etmtId === t.etmtId) })).filter(g => g.l.length);
  });

  constructor() {
    this.api.ficha(this.d.datos.emtrId).then(
      f => this.f.set(f),
      e => this.error.set(mensajeError(e, 'No se pudo consultar el trámite en sissol.')),
    );
  }

  protected n(t: Pestana): number | null {
    const f = this.f();
    if (!f) return null;
    return { res: null, tar: f.tareas.length, doc: f.adjuntos.length, sum: f.sumillas.length, asg: f.asignaciones.length }[t];
  }

  protected color(t: TareaSissol): [string, string] {
    return COLOR[claseTarea(t.estadoTarea)] ?? COLOR['neu'];
  }

  protected numero(etmtId?: number | null): number | string {
    return this.f()?.tareas.find(t => t.etmtId === etmtId)?.numero ?? etmtId ?? '—';
  }

  protected alternar(id: number): void {
    const s = new Set(this.abiertas());
    if (s.has(id)) s.delete(id);
    else s.add(id);
    this.abiertas.set(s);
  }

  protected detalleTarea(t: TareaSissol): [string, string][] {
    const m = /^\s*(\d+):(\d+):(\d+)\s*$/.exec(t.tiempoAtencion || '');
    return [
      ['Deriva de', t.etmtIdAnterior == null ? 'Tarea inicial' : 'Tarea #' + this.numero(t.etmtIdAnterior)],
      ['Fecha de envío', fdt(t.fechaEnvio)],
      ['Fecha de recepción', fdt(t.fechaRecepcion)],
      ['Fecha de finalización', fdt(t.fechaFinalizacion)],
      ['Tiempo de atención', m ? `${+m[1]} d ${+m[2]} h ${+m[3]} min` : t.tiempoAtencion || '—'],
      ['Fecha de vencimiento (sissol)', fdt(t.fechaVencimiento)],
      ['Pendiente · recibida', [t.pendiente, t.recibida].map(v => (v === 'S' ? 'Sí' : v === 'N' ? 'No' : v ?? '—')).join(' · ')],
      ['Usuario destinatario', t.destinatarioUsuario || '—'],
      ['Cargo del responsable', t.responsableCargo || '—'],
      ['Sección', t.seccionNombre || '—'],
    ];
  }

  protected ver(x: DocumentoSissol): void {
    this.dialogos.abrir(VisorVentana, { nombre: x.nombre, cargar: () => this.api.documento(x.emtrId, x.etadId) }, { pestana: x.nombre, icono: 'file' });
  }

  protected async descargar(x: DocumentoSissol): Promise<void> {
    try {
      const b = await this.api.documento(x.emtrId, x.etadId);
      const u = URL.createObjectURL(b);
      const a = document.createElement('a');
      a.href = u;
      a.download = x.nombre;
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 10_000);
      this.avisos.ok('Descarga iniciada', `${x.nombre} · documento de sissol`);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo descargar el documento'));
    }
  }

  protected descartar(): void {
    const t = this.f()!.tramite;
    this.d.cerrar();
    this.dialogos.abrir(Descartar, { tramites: [{ emtrId: t.emtrId, numero: t.numeroTramite, asunto: t.asunto }] });
  }
}
