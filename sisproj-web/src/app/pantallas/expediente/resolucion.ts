import { Component, computed, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ArchivoDto, PagoDto } from '../../nucleo/api/modelos';
import { aUsd, dinero, fd, hoyIso, iconoDoc, pd, pl, usdTx } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { ArchivoCargado, Carga } from '../../nucleo/ui/carga';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Solo, soloInvalido } from '../../nucleo/ui/solo';
import { VisorVentana } from '../../nucleo/ui/visor';
import { ExpedienteCtx, situacion } from './contexto';
import { DatosCtx } from './dialogos-exp';

/** Resultado de la resolución. En Fiscalía, el favorable es la reparación integral a favor de la EEASA; «N/A» cuando no aplica. */
const resultados = (fis: boolean) => [fis ? 'Reparación integral a favor de la EEASA' : 'Favorable a EEASA', 'Parcialmente favorable', 'Desfavorable', 'N/A'];
const favorable = (r?: string | null) => /^(Favorable|Reparación integral a favor)/.test(r ?? '');
const TIPOS_RES: Record<string, string[]> = {
  JUR: ['Sentencia', 'Auto definitivo', 'Acuerdo / transacción', 'Desistimiento'],
  FIS: ['Dictamen abstentivo', 'Archivo', 'Sobreseimiento', 'Sentencia'],
};
const TIPOS_OTROS = ['Resolución administrativa', 'Informe final', 'Respuesta entregada', 'Contrato suscrito'];
/** Tipos de respaldo y medios de un pago de reparación (como el prototipo). */
const RESPALDOS = ['Comprobante de pago', 'Certificación de pago', 'Acta de entrega', 'Transferencia bancaria'];
const MEDIOS = ['Depósito bancario', 'Transferencia', 'Cheque', 'Pago en ventanilla EEASA', 'Otro'];
const MSG_MONEY = 'Solo números; use coma o punto para los decimales.';

/** El pago llega con «tipo · medio · observación» en la descripción. */
export function partesPago(p: PagoDto): { tipo: string; medio: string; obs: string } {
  const [tipo = '', medio = '', ...resto] = (p.descripcion ?? '').split(' · ');
  return { tipo, medio: medio === 'Sin medio' ? '' : medio, obs: resto.join(' · ') };
}

/** Opciones de un select con el valor actual incluido aunque ya no esté en la lista. */
const conValor = (l: string[], v: string) => [...new Set([...(v && !l.includes(v) ? [v] : []), ...l])];

/**
 * «Resolución y archivo» (en Fiscalía, «Reparación y resolución»): primero la reparación integral con sus pagos (solo Fiscalía),
 * luego la resolución y el archivo, lado a lado. Con la resolución registrada o el expediente archivado, los recuadros se llenan
 * con información útil (últimos movimientos y datos al cierre).
 */
@Component({
  selector: 'sp-xp-resolucion',
  imports: [Icono, Solo],
  host: { class: 'xf' },
  template: `
    @if (x.det(); as d) {
      @let e = d.resumen;
      @if (x.esFis()) {
        @let rp = d.reparacion;
        <section class="pnl rep-c">
          <div class="pnl-h">
            <h3><svg spIc="dollar"></svg>Reparación integral</h3>
            <div class="acts"><button type="button" class="btn sm pri" [disabled]="!x.activo()" (click)="registrarPago()"><svg spIc="dollar"></svg>Registrar pago</button></div>
          </div>
          <div class="pnl-b">
            <div class="rep-line">
              <span><span class="k">Fijado / acordado:</span>&ngsp;<b>{{ rp?.monto ? dinero(rp?.monto) : '—' }}</b></span>
              <span><span class="k">Pagado:</span>&ngsp;<b>{{ dinero(rp?.pagado ?? 0) }}</b></span>
              <span><span class="k">Saldo:</span>&ngsp;<b>{{ rp?.monto ? dinero(rp?.saldo ?? 0) : '—' }}</b></span>
              <span class="k">· {{ estadoRep() }}</span>
            </div>
            @if (rp?.pagos?.length) {
              <div class="tbl-wrap">
                <table class="tbl compact rep-tbl">
                  <colgroup><col style="width:96px" /><col style="width:120px" /><col style="width:240px" /><col style="width:130px" /><col /></colgroup>
                  <thead><tr><th>Fecha</th><th>Monto</th><th>Respaldo</th><th>Comprobantes</th><th>Observación</th></tr></thead>
                  <tbody>
                    @for (p of rp!.pagos; track p.id) {
                      @let q = partes(p);
                      <tr title="Doble clic para ver o editar el pago" (dblclick)="verPago(p)">
                        <td class="nowrap">{{ fd(p.fecha) }}</td>
                        <td class="b nowrap">{{ dinero(p.monto) }}</td>
                        <td><div class="ellipsis" [title]="q.tipo + (q.medio ? ' · ' + q.medio : '')">{{ q.tipo }}{{ q.medio ? ' · ' + q.medio : '' }}</div></td>
                        <td class="nowrap">
                          @if (p.archivos.length) { <svg spIc="clip"></svg> {{ pl(p.archivos.length, 'adjunto') }} } @else { <span class="faint">Sin adjunto</span> }
                        </td>
                        <td><div class="ellipsis muted" [title]="q.obs">{{ q.obs || '—' }}</div></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <div class="small muted">Sin pagos registrados.</div>
            }
          </div>
        </section>
      }
      <div class="grid g2 xf-res">
        <section class="pnl">
          <div class="pnl-h"><h3><svg spIc="gavel"></svg>Resolución</h3></div>
          <div class="pnl-b">
            @if (resuelto(); as r) {
              <dl class="dl two mb12">
                <div><dt>Tipo de resolución</dt><dd>{{ r.tipo }}</dd></div>
                <div><dt>Fecha</dt><dd>{{ fd(r.fecha) }}</dd></div>
                <div><dt>Resultado</dt><dd><span class="bdg" [class.ok]="fav(r.resultado)" [class.neu]="r.resultado === 'N/A'" [class.warn]="!fav(r.resultado) && r.resultado !== 'N/A'">{{ r.resultado }}</span></dd></div>
                <div><dt>Valor recuperado</dt><dd>@if (r.valor) {<b>{{ dinero(r.valor) }}</b>} @else {<span class="muted">—</span>}</dd></div>
                <div style="grid-column:1/-1"><dt>Observaciones</dt><dd>{{ r.obs || 'Sin observaciones.' }}</dd></div>
              </dl>
              @if (movimientos().length) {
                <div class="rs-sub">Últimos movimientos</div>
                <div class="xf-list">
                  @for (m of movimientos(); track m.id) {
                    <div class="rs-li" [title]="m.tipo + ': ' + m.titulo"><span class="d">{{ fd(m.fechaHora) }}</span><span class="t">{{ m.tipo }}<span class="muted"> · {{ m.titulo }}</span></span></div>
                  }
                </div>
              }
            } @else {
              <div class="fgrid xf-g" style="grid-template-rows:auto auto auto 1fr">
                <div class="fld c6">
                  <label for="rs-t">Tipo de resolución <span class="req">*</span></label>
                  <select class="sel" id="rs-t" (change)="res.tipo = $any($event.target).value">@for (t of tiposRes(); track t) {<option [value]="t" [selected]="t === res.tipo">{{ t }}</option>}</select>
                </div>
                <div class="fld c6"><label for="rs-f">Fecha <span class="req">*</span></label><input class="inp" type="date" id="rs-f" [value]="res.fecha" (input)="res.fecha = $any($event.target).value" /></div>
                <div class="fld c6">
                  <label for="rs-r">Resultado</label>
                  <select class="sel" id="rs-r" (change)="res.resultado = $any($event.target).value">@for (t of resOpts(); track t) {<option [value]="t" [selected]="t === res.resultado">{{ t }}</option>}</select>
                </div>
                <div class="fld c6" [class.invalid]="errValor()">
                  <label for="rs-v">Valor recuperado (USD)</label>
                  <input class="inp mono" spSolo="money" id="rs-v" placeholder="0,00" [value]="valorEditado ? res.valor : valorSugerido()" (input)="res.valor = $any($event.target).value; valorEditado = true; errValor.set(false)" />
                  <div class="err"><svg spIc="alert"></svg>{{ MSG_MONEY }}</div>
                </div>
                <div class="fld c6"><label for="rs-e">Fecha de ejecutoria</label><input class="inp" type="date" id="rs-e" [value]="res.ejecutoria" (input)="res.ejecutoria = $any($event.target).value" /></div>
                <div class="fld c12 xf-obs">
                  <label for="rs-o">Observaciones</label>
                  <textarea class="ta" id="rs-o" rows="1" placeholder="Detalle de la resolución, recursos o lo que corresponda" [value]="res.obs" (input)="res.obs = $any($event.target).value"></textarea>
                </div>
              </div>
            }
          </div>
          @if (!resuelto()) {
            <div class="pnl-f"><span class="sp"></span><button type="button" class="btn" [disabled]="!x.activo() || enviando()" (click)="resolver()"><svg spIc="check"></svg>Registrar resolución</button></div>
          }
        </section>
        <section class="pnl">
          <div class="pnl-h"><h3><svg spIc="archive"></svg>Archivo del expediente</h3></div>
          <div class="pnl-b">
            @if (x.archivado()) {
              <dl class="dl two mb12">
                <div><dt>Archivado el</dt><dd>{{ fd(archivadoEl()) }}</dd></div>
                <div><dt>Ubicación física</dt><dd>{{ d.cierre.ubicacion || '—' }}</dd></div>
                @if (d.cierre.observacionArchivo) { <div style="grid-column:1/-1"><dt>Observaciones del archivo</dt><dd>{{ d.cierre.observacionArchivo }}</dd></div> }
              </dl>
              <div class="rs-sub">Al cierre</div>
              <dl class="dl two mb12 mt8">
                <div><dt>Duración del proceso</dt><dd>{{ pl(duracion(), 'día') }} <span class="muted">({{ fd(e.fechaApertura) }} – {{ fd(archivadoEl()) }})</span></dd></div>
                <div><dt>Actuaciones registradas</dt><dd>{{ d.actuaciones.length }}</dd></div>
                <div><dt>Documentos adjuntos</dt><dd>{{ pl(d.tramites.length, 'trámite sissol', 'trámites sissol') }} · {{ pl(x.externos().length, 'documento externo', 'documentos externos') }}</dd></div>
                <div><dt>Plazos cumplidos</dt><dd>{{ cumplidas() }} de {{ d.actividades.length }}</dd></div>
                <div><dt>Partes</dt><dd>{{ d.partes.length }}</dd></div>
                <div><dt>Responsable</dt><dd>{{ cat.usuario(e.responsableId)?.nombre ?? '—' }}</dd></div>
              </dl>
            } @else {
              <div class="small b mb8">Condiciones para archivar</div>
              @for (c of condiciones(); track c.t) {
                <div class="li" style="padding:9px 0;border:0">
                  <div class="icn" [class.g]="c.ok" [class.a]="!c.ok" style="width:26px;height:26px"><svg [spIc]="c.ok ? 'check' : 'alert'"></svg></div>
                  <div><div class="small b">{{ c.t }}</div><div class="xs muted">{{ c.d }}</div></div>
                </div>
              }
              <div class="fgrid mt12 xf-g" style="grid-template-rows:auto 1fr">
                <div class="fld c6"><label for="ar-u">Ubicación del archivo físico</label><input class="inp" id="ar-u" placeholder="Estante / caja" [value]="arc.ubicacion" (input)="arc.ubicacion = $any($event.target).value" /></div>
                <div class="fld c6"><label for="ar-f">Fecha de archivo</label><input class="inp" type="date" id="ar-f" [max]="hoy" [value]="arc.fecha" (input)="arc.fecha = $any($event.target).value" /></div>
                <div class="fld c12 xf-obs">
                  <label for="ar-o">Observaciones del archivo</label>
                  <textarea class="ta" id="ar-o" rows="1" placeholder="Opcional" [value]="arc.obs" (input)="arc.obs = $any($event.target).value"></textarea>
                </div>
              </div>
            }
          </div>
          <div class="pnl-f">
            @if (x.archivado()) {
              <span class="sp"></span>
              <button type="button" class="btn" [disabled]="!d.puedeReabrir || enviando()" (click)="reabrir()"><svg spIc="undo"></svg>Reabrir expediente</button>
            } @else {
              <span class="xs muted">{{ e.estado === 'Resuelto' ? 'Listo para archivar.' : 'Se habilita cuando el expediente está resuelto.' }}</span>
              <span class="sp"></span>
              <button type="button" class="btn" [disabled]="e.estado !== 'Resuelto' || !x.activo() || enviando()" (click)="archivar()"><svg spIc="archive"></svg>Archivar expediente</button>
            }
          </div>
        </section>
      </div>
    }
  `,
})
export class TabResolucion {
  protected readonly x = inject(ExpedienteCtx);
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  protected readonly fd = fd;
  protected readonly pl = pl;
  protected readonly dinero = dinero;
  protected readonly fav = favorable;
  protected readonly partes = partesPago;
  protected readonly MSG_MONEY = MSG_MONEY;
  protected readonly hoy = hoyIso();
  protected readonly enviando = signal(false);
  protected readonly errValor = signal(false);

  protected readonly tiposRes = computed(() => TIPOS_RES[this.x.e()?.procesoId ?? ''] ?? TIPOS_OTROS);
  protected readonly resOpts = computed(() => resultados(this.x.esFis()));
  protected readonly estadoRep = computed(() => {
    const rp = this.x.det()?.reparacion;
    return !rp?.pagos.length ? 'Sin pagos registrados' : rp.monto && (rp.saldo ?? 0) <= 0 ? 'Reparación pagada' : 'Pago parcial';
  });
  /**
   * La resolución registrada (se muestra en lugar del formulario mientras el expediente siga resuelto o archivado; si se
   * reabrió, se puede registrar otra).
   */
  protected readonly resuelto = computed(() => {
    const c = this.x.det()?.cierre;
    const st = this.x.e()?.estado;
    return c?.resultado && (st === 'Resuelto' || this.x.archivado())
      ? { tipo: c.tipoResolucion || 'Resolución', fecha: c.fechaCierre, resultado: c.resultado, valor: c.valorRecuperado, obs: c.observacion }
      : null;
  });
  protected readonly movimientos = computed(() =>
    (this.x.det()?.historial ?? []).filter(h => ['res', 'arc', 'act', 'not', 'doc'].includes(h.categoria)).slice(-12).reverse(),
  );
  protected readonly cumplidas = computed(() => (this.x.det()?.actividades ?? []).filter(a => situacion(a) === 'cumplida').length);
  /** Fecha del último «Expediente archivado» del historial. */
  protected readonly archivadoEl = computed(() => {
    const l = (this.x.det()?.historial ?? []).filter(h => h.categoria === 'arc');
    return l[l.length - 1]?.fechaHora ?? this.x.e()?.ultimaFecha ?? this.x.det()?.cierre.fechaCierre ?? '';
  });
  protected readonly duracion = computed(() => {
    const a = this.x.e()?.fechaApertura;
    const b = this.archivadoEl();
    return a && b ? Math.max(0, Math.round((pd(b.slice(0, 10)).getTime() - pd(a.slice(0, 10)).getTime()) / 864e5)) : 0;
  });
  protected readonly condiciones = computed(() => {
    const res = this.x.e()?.estado === 'Resuelto';
    const n = this.x.pendientesAct().length;
    return [
      { ok: res, t: 'Resolución registrada', d: res ? 'El expediente figura como resuelto.' : 'Registre primero la resolución del proceso.' },
      { ok: !n, t: 'Sin actividades pendientes', d: n ? `${n} actividad${n > 1 ? 'es' : ''} sin cumplir.` : 'Todas las actividades están cumplidas.' },
    ];
  });

  /** Valor recuperado propuesto: el de la resolución anterior (si se reabrió) o lo pagado de la reparación hasta ahora. */
  protected readonly valorSugerido = computed(() => usdTx(this.x.det()?.cierre.valorRecuperado || this.x.det()?.reparacion?.pagado || 0));
  /** Mientras no se escriba en «Valor recuperado», sigue al valor propuesto (cambia al registrar pagos). */
  protected valorEditado = false;
  /** Formulario de la resolución (si se reabrió, parte de la anterior). */
  protected readonly res = (() => {
    const c = this.x.det()?.cierre;
    const tipos = TIPOS_RES[this.x.e()?.procesoId ?? ''] ?? TIPOS_OTROS;
    const opts = resultados(this.x.esFis());
    return {
      tipo: c?.tipoResolucion && tipos.includes(c.tipoResolucion) ? c.tipoResolucion : tipos[0],
      fecha: hoyIso(),
      resultado: c?.resultado && opts.includes(c.resultado) ? c.resultado : opts[0],
      valor: '',
      ejecutoria: '',
      obs: c?.observacion ?? '',
    };
  })();
  protected readonly arc = { ubicacion: '', fecha: hoyIso(), obs: '' };

  protected registrarPago(): void {
    this.dialogos.abrir(RegistrarPago, { ctx: this.x }, { pestana: 'Registrar pago', icono: 'dollar' });
  }

  protected verPago(p: PagoDto): void {
    this.dialogos.abrir(VerPago, { ctx: this.x, pago: p }, { pestana: 'Pago ' + dinero(p.monto), icono: 'dollar' });
  }

  protected async resolver(): Promise<void> {
    const r = this.res;
    const v = this.valorEditado ? r.valor : this.valorSugerido();
    if (soloInvalido('money', v)) {
      this.errValor.set(true);
      return;
    }
    const valor = aUsd(v);
    const obs = [r.obs.trim(), r.ejecutoria ? `Fecha de ejecutoria: ${fd(r.ejecutoria)}.` : ''].filter(Boolean).join(' ');
    await this.enviar(
      () => this.api.resolver(this.x.codigo(), { tipo: r.tipo, fecha: r.fecha || hoyIso(), resultado: r.resultado, valorRecuperado: valor || null, observacion: obs || undefined }),
      ['Resolución registrada', 'Ahora puede archivar el expediente'],
      'No se registró la resolución',
    );
  }

  protected async archivar(): Promise<void> {
    const u = this.arc.ubicacion.trim();
    const ok = await this.dialogos.confirmar({ titulo: 'Archivar expediente', mensaje: `Se archivará ${this.x.codigo()}${u ? ' en ' + u : ''}.`, ok: 'Archivar' });
    if (!ok) return;
    await this.enviar(
      () => this.api.archivar(this.x.codigo(), { fecha: this.arc.fecha || undefined, ubicacion: u || undefined, observacion: this.arc.obs.trim() || undefined }),
      ['Expediente archivado', 'La trazabilidad se conserva íntegra'],
      'No se archivó el expediente',
    );
  }

  protected async reabrir(): Promise<void> {
    const ok = await this.dialogos.confirmar({
      titulo: 'Reabrir expediente',
      mensaje: `Se reabrirá ${this.x.codigo()}. Esta acción queda registrada en el historial y en la auditoría.`,
      ok: 'Reabrir',
    });
    if (!ok) return;
    await this.enviar(() => this.api.reabrir(this.x.codigo()), ['Expediente reabierto', this.x.codigo()], 'No se reabrió el expediente');
  }

  private async enviar(fn: () => Promise<void>, aviso: [string, string], error: string): Promise<void> {
    this.enviando.set(true);
    try {
      await fn();
      await this.x.recargar();
      this.avisos.ok(aviso[0], aviso[1]);
    } catch (e) {
      this.avisos.error(error, mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}

// ====================================================================== registrar pago

/** «Registrar pago de reparación integral»: monto, fecha, monto fijado (opcional), respaldo, medio, comprobantes y observación. */
@Component({
  selector: 'sp-registrar-pago',
  imports: [MdlH, Icono, Solo, Carga],
  host: { class: 'mdl lg mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Registrar pago de reparación integral"><div class="sub"><span class="mono">{{ x.codigo() }}</span> · {{ causa }}</div></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c4" [class.invalid]="err()['m']">
          <label for="rp-m">Monto pagado (USD) <span class="req">*</span></label>
          <input class="inp mono" spSolo="money" id="rp-m" placeholder="0,00" (input)="monto = $any($event.target).value; quitar('m')" />
          <div class="err"><svg spIc="alert"></svg>Ingrese un monto mayor a cero (solo números).</div>
        </div>
        <div class="fld c4"><label for="rp-f">Fecha de pago <span class="req">*</span></label><input class="inp" type="date" id="rp-f" [value]="fecha" (input)="fecha = $any($event.target).value" /></div>
        <div class="fld c4" [class.invalid]="err()['fj']">
          <label for="rp-fj">Monto fijado / acordado (USD)</label>
          <input class="inp mono" spSolo="money" id="rp-fj" placeholder="Opcional" [value]="fijado" (input)="fijado = $any($event.target).value; quitar('fj')" />
          <div class="err"><svg spIc="alert"></svg>{{ MSG_MONEY }}</div>
        </div>
        <div class="fld c6">
          <label for="rp-t">Tipo de respaldo</label>
          <select class="sel" id="rp-t" (change)="tipo = $any($event.target).value">@for (t of RESPALDOS; track t) {<option [value]="t">{{ t }}</option>}</select>
        </div>
        <div class="fld c6">
          <label for="rp-md">Medio de pago</label>
          <select class="sel" id="rp-md" (change)="medio = $any($event.target).value">@for (t of MEDIOS; track t) {<option [value]="t">{{ t }}</option>}</select>
        </div>
        <div class="fld c12"><label>Comprobantes o certificaciones</label><sp-carga texto="Adjunte los comprobantes o certificaciones" [sinTipo]="true" [(archivos)]="archivos" /></div>
        <div class="fld c12"><label for="rp-o">Observación</label><input class="inp" id="rp-o" placeholder="Ej.: pago parcial; la causa sigue en trámite" (input)="obs = $any($event.target).value" /></div>
      </div>
      @if (rp?.monto) {
        <div class="alert info mt12"><svg spIc="info"></svg><div class="small">Pagado hasta hoy: <b>{{ dinero(rp?.pagado ?? 0) }}</b> de {{ dinero(rp?.monto) }}.</div></div>
      }
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="enviando()" (click)="guardar()"><svg spIc="check"></svg>Registrar pago</button>
    </div>
  `,
})
export class RegistrarPago {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosCtx, boolean>;
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  protected readonly x = this.d.datos.ctx;
  protected readonly rp = this.x.det()?.reparacion;
  protected readonly causa = this.x.e()?.numCausa || this.x.e()?.asunto || '';
  protected readonly RESPALDOS = RESPALDOS;
  protected readonly MEDIOS = MEDIOS;
  protected readonly MSG_MONEY = MSG_MONEY;
  protected readonly dinero = dinero;
  protected readonly err = signal<Record<string, boolean>>({});
  protected readonly enviando = signal(false);
  protected monto = '';
  protected fecha = hoyIso();
  protected fijado = usdTx(this.rp?.monto);
  protected tipo = RESPALDOS[0];
  protected medio = MEDIOS[0];
  protected obs = '';
  protected archivos: ArchivoCargado[] = [];

  protected quitar(k: string): void {
    if (this.err()[k]) this.err.set({ ...this.err(), [k]: false });
  }

  protected async guardar(): Promise<void> {
    const monto = aUsd(this.monto);
    const err = { m: !(monto > 0) || soloInvalido('money', this.monto), fj: soloInvalido('money', this.fijado) };
    this.err.set(err);
    if (err.m || err.fj) return;
    const fj = aUsd(this.fijado);
    this.enviando.set(true);
    try {
      // el monto fijado es un dato del expediente: se guarda primero (con la versión que se leyó)
      if (fj > 0 && fj !== (this.rp?.monto ?? 0)) {
        await this.api.actualizar(this.x.codigo(), { version: this.x.det()?.version, montoReparacion: fj });
      }
      await this.api.pago(this.x.codigo(), { fecha: this.fecha || hoyIso(), monto, tipo: this.tipo, medio: this.medio, observacion: this.obs.trim() || undefined },
        this.archivos.map(a => a.file));
      await this.x.recargar();
      this.avisos.ok('Pago registrado', `${dinero(monto)} · el expediente sigue abierto`);
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se registró el pago', mensajeError(e));
      void this.x.recargar();
    } finally {
      this.enviando.set(false);
    }
  }
}

// ====================================================================== ver o editar un pago

/** Ver o editar un pago (doble clic): datos del pago y sus comprobantes, cada uno con «Ver»; se pueden agregar más. */
@Component({
  selector: 'sp-ver-pago',
  imports: [MdlH, Icono, Solo, Carga],
  host: { class: 'mdl lg mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="'Pago de reparación · ' + dinero(p.monto)"><div class="sub"><span class="mono">{{ x.codigo() }}</span> · {{ fd(p.fecha) }}</div></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c4" [class.invalid]="errM()">
          <label for="pv-m">Monto pagado (USD) <span class="req">*</span></label>
          <input class="inp mono" spSolo="money" id="pv-m" [value]="monto" [disabled]="!ed" (input)="monto = $any($event.target).value; errM.set(false)" />
          <div class="err"><svg spIc="alert"></svg>Ingrese un monto mayor a cero (solo números).</div>
        </div>
        <div class="fld c4"><label for="pv-f">Fecha de pago <span class="req">*</span></label><input class="inp" type="date" id="pv-f" [value]="fecha" [disabled]="!ed" (input)="fecha = $any($event.target).value" /></div>
        <div class="fld c4">
          <label for="pv-md">Medio de pago</label>
          <select class="sel" id="pv-md" [disabled]="!ed" (change)="medio = $any($event.target).value">@for (t of medios; track t) {<option [value]="t" [selected]="t === medio">{{ t }}</option>}</select>
        </div>
        <div class="fld c4">
          <label for="pv-t">Tipo de respaldo</label>
          <select class="sel" id="pv-t" [disabled]="!ed" (change)="tipo = $any($event.target).value">@for (t of tipos; track t) {<option [value]="t" [selected]="t === tipo">{{ t }}</option>}</select>
        </div>
        <div class="fld c8"><label for="pv-o">Observación</label><input class="inp" id="pv-o" [value]="obs" [disabled]="!ed" (input)="obs = $any($event.target).value" /></div>
        <div class="fld c12">
          <label>Comprobantes o certificaciones ({{ p.archivos.length }})</label>
          @if (p.archivos.length) {
            <div class="pnl">
              @for (a of p.archivos; track a.id) {
                <div class="li" style="align-items:center;padding:6px 10px">
                  <div [class]="'icn ' + iconoDoc(a.nombre)[0]" style="width:26px;height:26px"><svg [spIc]="iconoDoc(a.nombre)[1]"></svg></div>
                  <div class="grow small ellipsis" [title]="a.nombre">{{ a.nombre }}</div>
                  <button type="button" class="btn xs" (click)="ver(a)"><svg spIc="eye"></svg>Ver</button>
                </div>
              }
            </div>
          } @else {
            <div class="small muted">Sin comprobantes.</div>
          }
        </div>
        @if (ed) {
          <div class="fld c12"><label>Agregar comprobantes</label><sp-carga texto="Arrastre más comprobantes o certificaciones" [sinTipo]="true" [(archivos)]="archivos" /></div>
        }
      </div>
    </div>
    <div class="mdl-f">
      @if (ed) {
        <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
        <button type="button" class="btn pri" [disabled]="enviando()" (click)="guardar()"><svg spIc="save"></svg>Guardar cambios</button>
      } @else {
        <button type="button" class="btn" (click)="d.cerrar()">Cerrar</button>
      }
    </div>
  `,
})
export class VerPago {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ ctx: ExpedienteCtx; pago: PagoDto }, boolean>;
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  protected readonly x = this.d.datos.ctx;
  protected readonly p = this.d.datos.pago;
  private readonly q = partesPago(this.p);
  protected readonly ed = this.x.activo();
  protected readonly tipos = conValor(RESPALDOS, this.q.tipo);
  protected readonly medios = conValor(MEDIOS, this.q.medio);
  protected readonly fd = fd;
  protected readonly dinero = dinero;
  protected readonly iconoDoc = iconoDoc;
  protected readonly errM = signal(false);
  protected readonly enviando = signal(false);
  protected monto = usdTx(this.p.monto);
  protected fecha = this.p.fecha;
  protected tipo = this.q.tipo || RESPALDOS[0];
  protected medio = this.q.medio || MEDIOS[0];
  protected obs = this.q.obs;
  protected archivos: ArchivoCargado[] = [];

  protected ver(a: ArchivoDto): void {
    this.dialogos.abrir(VisorVentana, { nombre: a.nombre, cargar: () => this.api.archivo(this.x.codigo(), a.id) }, { pestana: a.nombre, icono: 'eye' });
  }

  protected async guardar(): Promise<void> {
    const monto = aUsd(this.monto);
    if (!(monto > 0) || soloInvalido('money', this.monto)) {
      this.errM.set(true);
      return;
    }
    const ch: string[] = [];
    if (monto !== Number(this.p.monto)) ch.push('monto');
    if ((this.fecha || this.p.fecha) !== this.p.fecha) ch.push('fecha');
    if (this.tipo !== this.q.tipo) ch.push('respaldo');
    if (this.medio !== this.q.medio) ch.push('medio');
    if (this.obs.trim() !== this.q.obs) ch.push('observación');
    if (this.archivos.length) ch.push(pl(this.archivos.length, 'comprobante agregado', 'comprobantes agregados'));
    if (!ch.length) {
      this.avisos.ok('Sin cambios', 'No se modificó el pago');
      this.d.cerrar();
      return;
    }
    this.enviando.set(true);
    try {
      await this.api.editarPago(this.x.codigo(), this.p.id,
        { fecha: this.fecha || this.p.fecha, monto, tipo: this.tipo, medio: this.medio, observacion: this.obs.trim() || undefined }, this.archivos.map(a => a.file));
      await this.x.recargar();
      this.avisos.ok('Pago actualizado', ch.join(', '));
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se guardó el pago', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}
