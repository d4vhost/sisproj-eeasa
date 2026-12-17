import { Component, computed, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ActividadDto, Actuacion, EventoDto } from '../../nucleo/api/modelos';
import { dd, fd, fdl, hora, hoyIso, pl } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { SelOtro } from '../../nucleo/ui/sel-otro';
import { DetallePlazo } from '../agenda/cumplir';
import { ProgramarActividad } from '../agenda/programar';
import { avisosTx } from '../agenda/tipos';
import { etiquetaSeguimiento } from '../nuevo/filas';
import { ExpedienteCtx, situacion } from './contexto';
import { DatosCtx } from './dialogos-exp';
import { FilaDs, ListaDs } from './lista-ds';

/** Orden de «Plazos y actividades»: primero lo pendiente (lo más próximo arriba) y luego lo cumplido (lo último arriba). */
function ordenPlazos(l: ActividadDto[]): ActividadDto[] {
  const p = l.filter(a => situacion(a) !== 'cumplida').sort((a, b) => (a.fechaLimite + (a.hora ?? '')).localeCompare(b.fechaLimite + (b.hora ?? '')));
  const c = l.filter(a => situacion(a) === 'cumplida').sort((a, b) => (b.fechaCumplida || b.fechaLimite).localeCompare(a.fechaCumplida || a.fechaLimite));
  return [...p, ...c];
}

/** «Actuaciones y plazos»: plazos y actividades | actuaciones jurídicas, lado a lado. */
@Component({
  selector: 'sp-xp-actuaciones',
  imports: [ListaDs],
  host: { class: 'xf xf-sc xf-2' },
  template: `
    <section spListaDs titulo="Plazos y actividades" icono="alarm" [n]="x.pendientesAct().length" boton="Programar actividad" [botonOff]="!x.activo()"
             ph="Buscar plazo o actividad…" nada="Sin plazos ni actividades." singular="plazo" plural="plazos" cls="plz-tbl"
             [columnas]="COL_PLZ" [filas]="plazos()" [resaltar]="x.resaltar()" (accion)="programar()" (abrir)="verPlazo(+$event)" (actualizar)="x.recargar()"></section>
    <section spListaDs titulo="Actuaciones jurídicas" icono="gavel" [n]="(x.det()?.actuaciones ?? []).length" boton="Agregar actuación" [botonOff]="!x.activo()"
             ph="Buscar actuación…" nada="Sin actuaciones registradas." singular="actuación" plural="actuaciones" cls="act-tbl"
             [columnas]="COL_ACT" [filas]="actuaciones()" (accion)="agregar()" (abrir)="verActuacion(+$event)" (actualizar)="x.recargar()"></section>
  `,
})
export class TabActuaciones {
  protected readonly x = inject(ExpedienteCtx);
  private readonly cat = inject(CatalogoServicio);
  private readonly dialogos = inject(Dialogos);
  protected readonly COL_PLZ: [string, number?][] = [['Fecha límite', 92], ['Actividad'], ['Cómputo · avisos', 134], ['Responsable', 124], ['Estado', 116]];
  protected readonly COL_ACT: [string, number?][] = [['Fecha', 92], ['Actuación'], ['Responsable', 140], ['Estado', 130]];

  protected readonly plazos = computed<FilaDs[]>(() =>
    ordenPlazos(this.x.det()?.actividades ?? []).map(a => {
      const s = situacion(a);
      const n = dd(a.fechaLimite);
      const quien = this.cat.nombreCorto(a.responsableId);
      const estado =
        s === 'cumplida'
          ? { a: 'Cumplida', b: `el ${fd(a.fechaCumplida || a.fechaLimite)}${a.medioCumplimiento ? ' · ' + a.medioCumplimiento : ''}` }
          : s === 'vencida'
            ? { a: 'Vencida', ac: 't-bad', b: `hace ${pl(-n, 'día')}`, bc: 't-bad' }
            : { a: 'Pendiente', b: n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : `Vence en ${n} días` };
      return {
        id: a.id,
        cls: s === 'cumplida' ? 'plz-ok' : '',
        titulo: 'Doble clic para ver el detalle, marcarlo como cumplido o no',
        hay: [a.descripcion, a.tipo, a.lugar, a.computo, quien].join(' '),
        celdas: [
          { a: fd(a.fechaLimite), b: a.hora ?? '' },
          { a: a.descripcion, b: `${a.tipo}${a.lugar ? ' · ' + a.lugar : ''}`, t: a.descripcion + (a.lugar ? ' · ' + a.lugar : '') },
          { a: a.computo || 'Fecha expresa', b: avisosTx(a.recordatorios) },
          { a: quien, b: this.cat.usuario(a.responsableId)?.cargo ?? '' },
          estado,
        ],
      };
    }),
  );
  protected readonly actuaciones = computed<FilaDs[]>(() =>
    [...(this.x.det()?.actuaciones ?? [])].reverse().map(ev => {
      const quien = ev.usuarioId ? this.cat.nombreCorto(ev.usuarioId) : 'sissol (automático)';
      return {
        id: ev.id,
        titulo: 'Doble clic para ver el detalle y cambiar el estado',
        hay: [ev.titulo, ev.tipo, ev.descripcion, ev.documento, ev.estado, quien].join(' '),
        celdas: [
          { a: fd(ev.fechaHora), b: hora(ev.fechaHora) },
          { a: ev.titulo, b: ev.tipo + (ev.documento ? ' · ' : ''), bi: ev.documento ? 'clip' : undefined, b2: ev.documento ?? '', t: ev.titulo },
          { a: quien, b: ev.usuarioId ? this.cat.usuario(ev.usuarioId)?.cargo ?? '' : 'Registro automático' },
          { a: ev.estado || '—', t: ev.estado },
        ],
      };
    }),
  );

  protected async programar(): Promise<void> {
    const e = this.x.e();
    if (!e) return;
    const r = await this.dialogos.abrir<ActividadDto>(ProgramarActividad, { expediente: { codigo: e.codigo, asunto: e.asunto } }, { pestana: 'Programar actividad', icono: 'calendar' }).resultado;
    if (r) {
      await this.x.recargar();
      this.resaltar(r.id);
    }
  }

  protected verPlazo(id: number): void {
    const a = this.x.det()?.actividades.find(z => z.id === id);
    if (!a) return;
    this.dialogos.abrir(DetallePlazo, { actividad: { ...a, expediente: this.x.codigo(), asuntoExpediente: this.x.e()?.asunto }, editable: this.x.activo(), alCambiar: (c: boolean) => c && void this.x.recargar() },
      { pestana: a.descripcion, icono: 'alarm' });
  }

  protected agregar(): void {
    this.dialogos.abrir(AgregarActuacion, { ctx: this.x }, { pestana: 'Agregar actuación', icono: 'gavel' });
  }

  protected verActuacion(id: number): void {
    const ev = this.x.det()?.actuaciones.find(z => z.id === id);
    if (ev) {
      this.dialogos.abrir(DetalleActuacion, { ctx: this.x, ev }, { pestana: ev.titulo, icono: 'gavel' });
    }
  }

  /** La actividad recién programada parpadea (y la lista se abre en la página donde está). */
  private resaltar(id: number): void {
    this.x.resaltar.set(id);
    setTimeout(() => this.x.resaltar() === id && this.x.resaltar.set(null), 3000);
  }
}

// ====================================================================== agregar actuación

const GENERALES: [string, string][] = [
  ['act|Escrito presentado', 'Escrito presentado'],
  ['act|Informe jurídico elaborado', 'Informe jurídico elaborado'],
  ['not|Nueva notificación recibida', 'Notificación recibida'],
  ['act|Diligencia realizada', 'Diligencia realizada'],
  ['act|Reunión / gestión', 'Reunión / gestión'],
  ['doc|Documento revisado', 'Documento revisado'],
];

@Component({
  selector: 'sp-agregar-actuacion',
  imports: [MdlH, Icono, SelOtro],
  host: { class: 'mdl lg mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Agregar actuación jurídica"><div class="sub"><span class="mono">{{ x.codigo() }}</span> · {{ asunto }}…</div></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c4">
          <label for="ac-t">Tipo de actuación <span class="req">*</span></label>
          <select class="sel" id="ac-t" (change)="tipo = $any($event.target).value">
            @if (catalogo(); as c) {
              <optgroup [label]="c.tipo">@for (i of c.items; track i) {<option [value]="'act|' + i">{{ i }}</option>}</optgroup>
              <optgroup label="Actuaciones generales">@for (g of GENERALES; track g[0]) {<option [value]="g[0]">{{ g[1] }}</option>}</optgroup>
            } @else {
              @for (g of GENERALES; track g[0]) {<option [value]="g[0]">{{ g[1] }}</option>}
            }
          </select>
        </div>
        <div class="fld c4"><label for="ac-d">Fecha <span class="req">*</span></label><input class="inp" type="date" id="ac-d" [value]="fecha" (input)="fecha = $any($event.target).value" /></div>
        <div class="fld c4"><label for="ac-h">Hora</label><input class="inp" type="time" id="ac-h" [value]="horaV" (input)="horaV = $any($event.target).value" /></div>
        <div class="fld c12" [class.invalid]="err()['ti']">
          <label>Título <span class="req">*</span></label>
          <sp-sel-otro lista="titulos_act" ph="Ej.: Escrito de anuncio de prueba" etiqueta="Título" [valor]="titulo" (valorChange)="titulo = $event; quitar('ti')" />
          <div class="err"><svg spIc="alert"></svg>Indique un título.</div>
        </div>
        <div class="fld c12"><label for="ac-ds">Descripción</label><textarea class="ta" id="ac-ds" placeholder="Detalle de lo actuado, resultado y siguientes pasos" (input)="desc = $any($event.target).value"></textarea></div>
        <div class="fld c6">
          <label for="ac-doc">Documento relacionado</label>
          <select class="sel" id="ac-doc" (change)="doc = $any($event.target).value"><option value="">Ninguno</option>@for (n of docs(); track n) {<option [value]="n">{{ n }}</option>}</select>
        </div>
        <div class="fld c6">
          <label for="ac-st">Estado de la actividad</label>
          <select class="sel" id="ac-st" (change)="estado = $any($event.target).value">@for (s of estados(); track s) {<option [value]="s">{{ s }}</option>}</select>
        </div>
        <div class="c12 pnl" style="background:var(--surface-2)">
          <div class="pnl-b row">
            <label class="tgl"><input type="checkbox" [checked]="plazo()" (change)="plazo.set($any($event.target).checked)" /><span></span></label>
            <div class="grow"><div class="small b">Esta actuación genera un plazo</div></div>
          </div>
          <div class="pnl-b" [class.hide]="!plazo()" style="border-top:1px solid var(--line)">
            <div class="fgrid">
              <div class="fld c4" [class.invalid]="err()['pd']">
                <label for="ac-pd">Fecha límite <span class="req">*</span></label>
                <input class="inp" type="date" id="ac-pd" (input)="plazoFecha = $any($event.target).value; quitar('pd')" />
                <div class="err"><svg spIc="alert"></svg>Indique la fecha límite.</div>
              </div>
              <div class="fld c8">
                <label>Descripción del plazo</label>
                <sp-sel-otro lista="actividades" ph="Ej.: Contestar traslado" etiqueta="Descripción del plazo" [(valor)]="plazoDesc" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="enviando()" (click)="guardar()"><svg spIc="check"></svg>Guardar actuación</button>
    </div>
  `,
})
export class AgregarActuacion {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosCtx, boolean>;
  private readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  protected readonly x = this.d.datos.ctx;
  protected readonly GENERALES = GENERALES;
  protected readonly asunto = (this.x.e()?.asunto ?? '').slice(0, 70);
  protected readonly estados = computed(() => this.cat.lista('estados_act'));
  protected readonly docs = computed(() => [...new Set((this.x.det()?.documentos ?? []).map(z => z.nombre))]);
  /** Actuaciones del catálogo del subproceso (si su seguimiento no se elige en la clasificación). */
  protected readonly catalogo = computed(() => {
    const sp = this.cat.subproceso(this.x.e()?.subprocesoId);
    const t = sp?.seguimientoTipo;
    return t && !etiquetaSeguimiento(t) && t !== 'Vinculación de expedientes' && sp.seguimientos.length ? { tipo: t, items: sp.seguimientos } : null;
  });
  protected readonly plazo = signal(false);
  protected readonly err = signal<Record<string, boolean>>({});
  protected readonly enviando = signal(false);
  protected tipo = this.catalogo() ? 'act|' + this.catalogo()!.items[0] : GENERALES[0][0];
  protected fecha = hoyIso();
  protected horaV = '09:00';
  protected titulo = '';
  protected desc = '';
  protected doc = '';
  protected estado = this.cat.lista('estados_act')[0] ?? 'Completado';
  protected plazoFecha = '';
  protected plazoDesc = '';

  protected quitar(k: string): void {
    if (this.err()[k]) this.err.set({ ...this.err(), [k]: false });
  }

  protected async guardar(): Promise<void> {
    const ti = this.titulo.trim();
    const err = { ti: !ti, pd: this.plazo() && !this.plazoFecha };
    this.err.set(err);
    if (err.ti || err.pd) return;
    const [cat, tp] = this.tipo.split('|');
    const a: Actuacion = {
      categoria: cat as Actuacion['categoria'],
      tipo: tp,
      fecha: this.fecha || hoyIso(),
      hora: this.horaV || '09:00',
      titulo: ti,
      descripcion: this.desc.trim() || undefined,
      documento: this.doc || undefined,
      estado: this.estado,
      plazo: this.plazo() ? { tipo: 'Entrega de escrito', descripcion: this.plazoDesc.trim() || ti, fechaLimite: this.plazoFecha, recordatorios: [3, 1] } : null,
    };
    this.enviando.set(true);
    try {
      await this.api.actuacion(this.x.codigo(), a);
      await this.x.recargar();
      this.x.pestana.set('actuaciones');
      this.avisos.ok('Actuación registrada', 'Quedó en el historial del expediente');
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se registró la actuación', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}

// ====================================================================== detalle de la actuación

/** Detalle de la actuación (doble clic): todo lo registrado y, si se puede editar, su estado (lista «Estados de una actuación»). */
@Component({
  selector: 'sp-detalle-actuacion',
  imports: [MdlH, Icono],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="ev.titulo"><div class="sub">{{ ev.tipo }} · <span class="mono">{{ x.codigo() }}</span></div></div>
    <div class="mdl-b">
      <dl class="dl two">
        <div><dt>Fecha</dt><dd>{{ fdl(ev.fechaHora) }}{{ h ? ', ' + h : '' }}</dd></div>
        <div><dt>Tipo</dt><dd>{{ ev.tipo }}</dd></div>
        <div><dt>Registrado por</dt><dd>{{ ev.usuarioId ? cat.nombreCorto(ev.usuarioId) : 'sissol (automático)' }}</dd></div>
        @if (!ed) { <div><dt>Estado</dt><dd>{{ ev.estado || '—' }}</dd></div> }
        <div style="grid-column:1/-1"><dt>Descripción</dt><dd>{{ ev.descripcion || '—' }}</dd></div>
        @if (ev.documento) {
          <div style="grid-column:1/-1"><dt>Documento</dt><dd><button type="button" class="doclink" (click)="x.abrirDocumento(ev.documento, ev.referencia)"><svg spIc="file"></svg><span>{{ ev.documento }}</span></button></dd></div>
        }
      </dl>
      @if (ed) {
        <div class="fld mt12" style="max-width:260px">
          <label for="ac-est">Estado</label>
          <select class="sel" id="ac-est" (change)="estado = $any($event.target).value">@for (s of estados; track s) {<option [value]="s" [selected]="s === estado">{{ s }}</option>}</select>
        </div>
      }
    </div>
    <div class="mdl-f">
      <span class="sp"></span>
      @if (ed) {
        <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
        <button type="button" class="btn" [disabled]="enviando()" (click)="guardar()"><svg spIc="check"></svg>Guardar</button>
      } @else {
        <button type="button" class="btn" (click)="d.cerrar()">Cerrar</button>
      }
    </div>
  `,
})
export class DetalleActuacion {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ ctx: ExpedienteCtx; ev: EventoDto }, boolean>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  protected readonly x = this.d.datos.ctx;
  protected readonly ev = this.d.datos.ev;
  protected readonly ed = this.x.activo();
  protected readonly h = hora(this.ev.fechaHora);
  protected readonly fdl = fdl;
  protected readonly estados = (() => {
    const l = this.cat.lista('estados_act').slice();
    if (this.ev.estado && !l.includes(this.ev.estado)) l.unshift(this.ev.estado);
    return l;
  })();
  protected readonly enviando = signal(false);
  protected estado = this.ev.estado ?? this.estados[0] ?? '';

  protected async guardar(): Promise<void> {
    if (this.estado === this.ev.estado) {
      this.d.cerrar();
      return;
    }
    this.enviando.set(true);
    try {
      await this.api.estadoActuacion(this.x.codigo(), this.ev.id, this.estado);
      await this.x.recargar();
      this.avisos.ok('Estado actualizado', `${this.ev.titulo} · ${this.estado}`);
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se cambió el estado', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}
