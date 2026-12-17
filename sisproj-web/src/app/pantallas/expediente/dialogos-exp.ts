import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ExpedienteFila, TramiteFila } from '../../nucleo/api/modelos';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { fd, hora, normalizar } from '../../nucleo/formato/formato';
import { MSG_SOLO } from '../../nucleo/formularios/campos';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador, Vacio } from '../../nucleo/ui/presentacion';
import { Solo, soloInvalido } from '../../nucleo/ui/solo';
import { VistaTramite } from '../sissol/vista-tramite';
import type { ExpedienteCtx } from './contexto';
import { VistaExpediente } from './vista-expediente';

export interface DatosCtx {
  ctx: ExpedienteCtx;
}

const corto = (s: string | undefined, n: number) => (s && s.length > n ? s.slice(0, n) + '…' : s ?? '');

// ====================================================================== cambios sin guardar

/** Al cerrar el expediente con cambios sin guardar: seguir editando, descartar o guardar y cerrar. */
@Component({
  selector: 'sp-cambios-sin-guardar',
  imports: [MdlH, Icono],
  host: { class: 'mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Cambios sin guardar"></div>
    <div class="mdl-b">
      <div class="row" style="align-items:flex-start;gap:12px">
        <div class="icn a"><svg spIc="alert"></svg></div>
        <div class="small" style="color:var(--text-2);line-height:1.55">
          El expediente <b class="mono">{{ d.datos.codigo }}</b> tiene cambios que aún no se guardan, en la pestaña <b>Datos y partes</b>:
          <ul class="xw-ul">@for (s of d.datos.secciones; track s) {<li>{{ s }}</li>}</ul>Si cierra sin guardar, esos cambios se pierden.
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar('seg')">Seguir editando</button>
      <span class="sp"></span>
      <button type="button" class="btn" (click)="d.cerrar('des')">Descartar cambios</button>
      <button type="button" class="btn" (click)="d.cerrar('gua')"><svg spIc="save"></svg>Guardar y cerrar</button>
    </div>
  `,
})
export class CambiosSinGuardar {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ codigo: string; secciones: string[] }, 'seg' | 'des' | 'gua'>;
}

// ====================================================================== agregar parte

const ROLES = ['Actor', 'Demandado', 'Denunciante', 'Procesado', 'Víctima', 'Contratista', 'Peticionario', 'Testigo', 'Perito', 'Tercero interesado'];

@Component({
  selector: 'sp-agregar-parte',
  imports: [MdlH, Icono, Solo],
  host: { class: 'mdl md mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Agregar parte"><div class="sub"><span class="mono">{{ x.codigo() }}</span> · {{ asunto }}</div></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c4">
          <label for="pt-r">Rol procesal</label>
          <select class="sel" id="pt-r" (change)="rol = $any($event.target).value">@for (r of ROLES; track r) {<option [value]="r">{{ r }}</option>}</select>
        </div>
        <div class="fld c8" [class.invalid]="err()['n']">
          <label for="pt-n">Nombre o razón social <span class="req">*</span></label>
          <input class="inp" id="pt-n" spSolo="alpha" (input)="nombre = $any($event.target).value" />
          <div class="err"><svg spIc="alert"></svg>Campo obligatorio. {{ MSG['alpha'] }}</div>
        </div>
        <div class="fld c4" [class.invalid]="err()['i']">
          <label for="pt-i">Identificación</label>
          <input class="inp mono" id="pt-i" spSolo="id" placeholder="Cédula / RUC" (input)="ident = $any($event.target).value" />
          <div class="err"><svg spIc="alert"></svg>{{ MSG['id'] }}</div>
        </div>
        <div class="fld c8" [class.invalid]="err()['p']">
          <label for="pt-p">Patrocinio</label>
          <input class="inp" id="pt-p" spSolo="alpha" (input)="patrocinio = $any($event.target).value" />
          <div class="err"><svg spIc="alert"></svg>{{ MSG['alpha'] }}</div>
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="enviando()" (click)="agregar()">Agregar</button>
    </div>
  `,
})
export class AgregarParte {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosCtx, boolean>;
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  protected readonly x = this.d.datos.ctx;
  protected readonly ROLES = ROLES;
  protected readonly MSG = MSG_SOLO;
  protected readonly asunto = corto(this.x.e()?.asunto, 60);
  protected readonly err = signal<Record<string, boolean>>({});
  protected readonly enviando = signal(false);
  protected rol = ROLES[0];
  protected nombre = '';
  protected ident = '';
  protected patrocinio = '';

  protected async agregar(): Promise<void> {
    const n = this.nombre.trim();
    const e = { n: !n || soloInvalido('alpha', n), i: soloInvalido('id', this.ident), p: soloInvalido('alpha', this.patrocinio) };
    this.err.set(e);
    if (e.n || e.i || e.p) return;
    const det = this.x.det();
    if (!det) return;
    this.enviando.set(true);
    try {
      const partes = [...det.partes.map(p => ({ rol: p.rol, nombre: p.nombre, identificacion: p.identificacion, patrocinio: p.patrocinio })),
        { rol: this.rol, nombre: n, identificacion: this.ident.trim() || undefined, patrocinio: this.patrocinio.trim() || undefined }];
      await this.api.actualizar(this.x.codigo(), { version: det.version, partes });
      await this.x.recargar();
      this.avisos.ok('Parte agregada', n);
      this.d.cerrar(true);
    } catch (er) {
      this.avisos.error('No se agregó la parte', mensajeError(er));
    } finally {
      this.enviando.set(false);
    }
  }
}

// ====================================================================== relacionar expediente

const POR_PAGINA = 5;
const REL = ['Antecedente', 'Relacionado', 'Recurso / impugnación', 'Proceso conexo'];

/** «Relacionar expediente»: tipo de relación arriba y la tabla (buscador, filtro por proceso, 5 por página). */
@Component({
  selector: 'sp-relacionar-expediente',
  imports: [MdlH, Icono, Paginador, Vacio],
  host: { class: 'mdl xl vinc mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Relacionar expediente"><div class="sub">Desde <span class="mono">{{ x.codigo() }}</span> · {{ asunto }}</div></div>
    <div class="mdl-b">
      <div class="fgrid mb12">
        <div class="fld c4" [class.invalid]="faltaRel()">
          <label for="rl-t">Tipo de relación <span class="req">*</span></label>
          <select class="sel" id="rl-t" (change)="relacion.set($any($event.target).value); faltaRel.set(false)">
            <option value="">Seleccione el tipo de relación</option>
            @for (r of REL; track r) { <option [value]="r">{{ r }}</option> }
          </select>
          <div class="err"><svg spIc="alert"></svg>Seleccione el tipo de relación.</div>
        </div>
        <div class="fld c8"><label for="rl-n">Nota (opcional)</label><input class="inp" id="rl-n" placeholder="Ej.: recurso de apelación de la sentencia" (input)="nota = $any($event.target).value" /></div>
      </div>
      <div class="small b mb8">Expediente a relacionar</div>
      <section class="pnl vl-box" [class.vl-err]="faltaSel()">
        <div class="toolbar">
          <div class="inp-ic" style="flex:1 1 auto;width:auto"><svg spIc="search"></svg>
            <input class="inp pk-q" placeholder="Código, Nº de causa, asunto, persona, trámite sissol o remitente…" autocomplete="off" aria-label="Buscar" (input)="q.set($any($event.target).value); pagina.set(1)" />
          </div>
          <select class="sel pk-f" style="width:230px" aria-label="Filtrar" (change)="filtro.set($any($event.target).value); pagina.set(1)">
            <option value="">Todos los procesos</option>
            @for (p of cat.procesos(); track p.id) { <option [value]="p.id">{{ p.nombre }}</option> }
          </select>
        </div>
        <div class="pk-list">
          @if (lista().length) {
            <div class="tbl-wrap" [style.min-height.px]="alto() || null">
              <table class="tbl compact vl-tbl">
                <colgroup><col style="width:34px" /><col style="width:132px" /><col /><col style="width:168px" /><col style="width:190px" /><col style="width:160px" /></colgroup>
                <thead><tr><th></th><th>Código</th><th>Asunto</th><th>Nº de causa</th><th>Tipo de proceso</th><th>Estado · Responsable</th></tr></thead>
                <tbody>
                  @for (e of vista(); track e.codigo) {
                    <tr [class.sel]="sel() === e.codigo" [title]="'Clic para elegir ' + e.codigo + ' · doble clic para verlo'" (click)="elegir(e.codigo)" (dblclick)="ver(e.codigo, $event)">
                      <td class="vl-rd"><input type="radio" name="rl" [checked]="sel() === e.codigo" [attr.aria-label]="'Elegir ' + e.codigo" /></td>
                      <td><span class="code">{{ e.codigo }}</span><div class="sub2 ellipsis">{{ mismaCausa(e) ? 'Misma causa' : fd(e.fechaApertura) }}</div></td>
                      <td><div class="ellipsis" [title]="e.asunto">{{ e.asunto }}</div><div class="sub2 ellipsis">{{ cat.subproceso(e.subprocesoId)?.nombre }}</div></td>
                      <td><div class="mono small ellipsis" [title]="e.numCausa || ''">{{ e.numCausa || '—' }}</div></td>
                      <td><div class="ellipsis">{{ cat.proceso(e.procesoId)?.nombre }}</div><div class="sub2 ellipsis" [title]="cat.grupo(e.grupoId)?.nombre || ''">{{ cat.grupo(e.grupoId)?.nombre }}</div></td>
                      <td><div class="ellipsis">{{ e.estado }}</div><div class="sub2 ellipsis">{{ cat.nombreCorto(e.responsableId) }}</div></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="lista().length" que="expedientes" singular="expediente" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
          } @else if (cargado()) {
            <div class="vl-vacio" [style.min-height.px]="alto() ? alto() + 38 : null">
              <sp-vacio icono="search" [titulo]="todos().length ? 'Sin coincidencias' : 'No hay expedientes para relacionar'" [texto]="todos().length ? '' : 'Todos los expedientes ya están relacionados.'" />
            </div>
          }
        </div>
      </section>
    </div>
    <div class="mdl-f">
      <span class="muted small">@if (sel()) { Seleccionado: <b class="mono">{{ sel() }}</b> } @else { Seleccione un expediente }</span>
      <span class="sp"></span>
      <button type="button" class="btn" [disabled]="enviando()" (click)="relacionar()"><svg spIc="link"></svg>Relacionar</button>
    </div>
  `,
})
export class RelacionarExpediente {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosCtx, boolean>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly x = this.d.datos.ctx;
  protected readonly REL = REL;
  protected readonly porPagina = POR_PAGINA;
  protected readonly fd = fd;
  protected readonly asunto = corto(this.x.e()?.asunto, 80);
  protected readonly todos = signal<ExpedienteFila[]>([]);
  protected readonly cargado = signal(false);
  protected readonly q = signal('');
  protected readonly filtro = signal('');
  protected readonly pagina = signal(1);
  protected readonly sel = signal<string | null>(null);
  protected readonly relacion = signal('');
  protected readonly faltaRel = signal(false);
  protected readonly faltaSel = signal(false);
  protected readonly enviando = signal(false);
  protected readonly alto = signal(0);
  protected nota = '';

  protected readonly lista = computed(() => {
    const t = normalizar(this.q());
    const f = this.filtro();
    return this.todos().filter(
      e => (!f || e.procesoId === f) && (!t || normalizar([e.codigo, e.asunto, e.numCausa, ...e.tramites, ...e.oficios].join(' ')).includes(t)),
    );
  });
  protected readonly vista = computed(() => this.lista().slice((this.pagina() - 1) * POR_PAGINA, this.pagina() * POR_PAGINA));

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    try {
      const [a, b] = await Promise.all([this.api.opciones(false), this.api.opciones(true)]);
      const yo = this.x.codigo();
      const ya = new Set((this.x.det()?.relaciones ?? []).map(r => r.codigo));
      const l = [...a, ...b].filter(e => e.codigo !== yo && !ya.has(e.codigo));
      this.todos.set(l.sort((p, q) => (this.mismaCausa(q) ? 1 : 0) - (this.mismaCausa(p) ? 1 : 0)));
      this.cargado.set(true);
      if (!this.alto() && this.vista().length === POR_PAGINA) {
        afterNextRender(() => this.alto.set(this.el.querySelector<HTMLElement>('.vl-box .tbl-wrap')?.offsetHeight ?? 0), { injector: this.injector });
      }
    } catch (e) {
      this.avisos.error('No se pudieron leer los expedientes', mensajeError(e));
    }
  }

  protected mismaCausa(e: ExpedienteFila): boolean {
    const c = this.x.e()?.numCausa;
    return !!c && e.numCausa === c;
  }

  protected elegir(c: string): void {
    this.sel.set(c);
    this.faltaSel.set(false);
  }

  protected ver(c: string, ev: MouseEvent): void {
    if ((ev.target as HTMLElement).closest('input')) return;
    getSelection()?.removeAllRanges();
    this.dialogos.abrir(VistaExpediente, c, { pestana: 'Expediente ' + c, icono: 'folder' });
  }

  protected async relacionar(): Promise<void> {
    const c = this.sel();
    const r = this.relacion();
    this.faltaSel.set(!c);
    this.faltaRel.set(!r);
    if (!c || !r) return;
    this.enviando.set(true);
    try {
      await this.api.relacionar(this.x.codigo(), c, r, this.nota.trim() || undefined);
      await this.x.recargar();
      this.avisos.ok('Expediente relacionado', `${c} · ${r}`);
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se relacionó', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}

// ====================================================================== vincular trámite sissol

/** «Vincular trámite sissol» desde el expediente: tipo de relación y la tabla de trámites sin vincular (los sugeridos primero). */
@Component({
  selector: 'sp-vincular-tramite',
  imports: [MdlH, Icono, Paginador, Vacio],
  host: { class: 'mdl xl vinc mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Vincular trámite sissol"><div class="sub"><span class="mono">{{ x.codigo() }}</span></div></div>
    <div class="mdl-b">
      <div class="fgrid mb12">
        <div class="fld c4" [class.invalid]="faltaRel()">
          <label for="vs-t">Tipo de relación <span class="req">*</span></label>
          <select class="sel" id="vs-t" (change)="relacion.set($any($event.target).value); faltaRel.set(false)">
            <option value="">Seleccione el tipo de relación</option>
            @for (r of cat.lista('relaciones'); track r) { <option [value]="r">{{ r }}</option> }
          </select>
          <div class="err"><svg spIc="alert"></svg>Seleccione el tipo de relación.</div>
        </div>
        <div class="fld c8"><label for="vs-n">Nota (opcional)</label><input class="inp" id="vs-n" placeholder="Ej.: oficio con la convocatoria a audiencia" /></div>
      </div>
      <div class="small b mb8">Trámite a vincular</div>
      <section class="pnl vl-box" [class.vl-err]="faltaSel()">
        <div class="toolbar">
          <div class="inp-ic" style="flex:1 1 auto;width:auto"><svg spIc="search"></svg>
            <input class="inp pk-q" placeholder="Nº de trámite, oficio, asunto o solicitante…" autocomplete="off" aria-label="Buscar" (input)="q.set($any($event.target).value); pagina.set(1)" />
          </div>
          <select class="sel pk-f" style="width:230px" aria-label="Filtrar" (change)="filtro.set($any($event.target).value); pagina.set(1)">
            <option value="">Todos los trámites por vincular</option>
            <option value="sug">Sugeridos para este expediente</option>
          </select>
        </div>
        <div class="pk-list">
          @if (lista().length) {
            <div class="tbl-wrap" [style.min-height.px]="alto() || null">
              <table class="tbl compact vl-tbl">
                <colgroup><col style="width:34px" /><col style="width:128px" /><col style="width:170px" /><col /><col style="width:90px" /><col style="width:150px" /></colgroup>
                <thead><tr><th></th><th>Trámite</th><th>Nº de oficio</th><th>Asunto</th><th>Adjuntos</th><th>Estado</th></tr></thead>
                <tbody>
                  @for (t of vista(); track t.emtrId) {
                    <tr [class.sel]="sel()?.emtrId === t.emtrId" [title]="'Clic para elegir ' + t.numeroTramite + ' · doble clic para verlo'" (click)="elegir(t)" (dblclick)="ver(t, $event)">
                      <td class="vl-rd"><input type="radio" name="vs" [checked]="sel()?.emtrId === t.emtrId" [attr.aria-label]="'Elegir ' + t.numeroTramite" /></td>
                      <td><span class="code">{{ t.numeroTramite }}</span><div class="sub2 ellipsis">{{ fd(t.fechaIngreso) }} {{ hora(t.fechaIngreso) }}</div></td>
                      <td><div class="mono small ellipsis" [title]="t.numeroOficio || ''">{{ t.numeroOficio || '—' }}</div></td>
                      <td><div class="ellipsis" [title]="t.asunto || ''">{{ t.asunto }}</div><div class="sub2 ellipsis" [title]="t.solicitante || ''">{{ t.solicitante }}</div></td>
                      <td><svg spIc="clip"></svg> {{ t.numAdjuntos }}</td>
                      <td><div class="ellipsis">{{ t.vinculacion }}</div>@if (sugerido(t)) {<div class="sub2" title="Sugerido para este expediente">Sugerido</div>}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="lista().length" que="trámites" singular="trámite" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
          } @else if (cargado()) {
            <div class="vl-vacio" [style.min-height.px]="alto() ? alto() + 38 : null">
              <sp-vacio icono="search" [titulo]="todos().length ? 'Sin coincidencias' : 'No hay trámites por vincular'" [texto]="todos().length ? '' : 'Todos los trámites de la bandeja ya tienen seguimiento.'" />
            </div>
          }
        </div>
      </section>
    </div>
    <div class="mdl-f">
      <span class="muted small">@if (sel(); as s) { Seleccionado: <b class="mono">{{ s.numeroTramite }}</b> } @else { Seleccione un trámite }</span>
      <span class="sp"></span>
      <button type="button" class="btn" [disabled]="enviando()" (click)="vincular()"><svg spIc="link"></svg>Vincular</button>
    </div>
  `,
})
export class VincularTramite {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosCtx, boolean>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly sissol = inject(SissolApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly x = this.d.datos.ctx;
  protected readonly porPagina = POR_PAGINA;
  protected readonly fd = fd;
  protected readonly hora = hora;
  protected readonly todos = signal<TramiteFila[]>([]);
  protected readonly cargado = signal(false);
  protected readonly q = signal('');
  protected readonly filtro = signal('');
  protected readonly pagina = signal(1);
  protected readonly sel = signal<TramiteFila | null>(null);
  protected readonly relacion = signal('');
  protected readonly faltaRel = signal(false);
  protected readonly faltaSel = signal(false);
  protected readonly enviando = signal(false);
  protected readonly alto = signal(0);

  protected readonly lista = computed(() => {
    const t = normalizar(this.q());
    const sug = this.filtro() === 'sug';
    return this.todos().filter(
      x => (!sug || this.sugerido(x)) && (!t || normalizar([x.numeroTramite, x.asunto, x.solicitante, x.numeroOficio].join(' ')).includes(t)),
    );
  });
  protected readonly vista = computed(() => this.lista().slice((this.pagina() - 1) * POR_PAGINA, this.pagina() * POR_PAGINA));

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    try {
      this.todos.set(await this.sissol.paraExpediente(this.x.codigo()));
      this.cargado.set(true);
      if (!this.alto() && this.vista().length === POR_PAGINA) {
        afterNextRender(() => this.alto.set(this.el.querySelector<HTMLElement>('.vl-box .tbl-wrap')?.offsetHeight ?? 0), { injector: this.injector });
      }
    } catch (e) {
      this.avisos.error('No se pudieron leer los trámites', mensajeError(e));
    }
  }

  protected sugerido(t: TramiteFila): boolean {
    return t.sugerido === this.x.codigo();
  }

  protected elegir(t: TramiteFila): void {
    this.sel.set(t);
    this.faltaSel.set(false);
  }

  protected ver(t: TramiteFila, ev: MouseEvent): void {
    if ((ev.target as HTMLElement).closest('input')) return;
    getSelection()?.removeAllRanges();
    this.dialogos
      .abrir<string>(VistaTramite, { emtrId: t.emtrId, usar: 'Seleccionar este trámite' }, { pestana: 'Trámite ' + t.numeroTramite, icono: 'inbox' })
      .resultado.then(r => {
        if (r === 'usar') this.elegir(t);
      });
  }

  protected async vincular(): Promise<void> {
    const t = this.sel();
    const r = this.relacion();
    this.faltaSel.set(!t);
    this.faltaRel.set(!r);
    if (!t || !r) return;
    this.enviando.set(true);
    try {
      await this.api.vincularTramite(this.x.codigo(), t.emtrId, r);
      await this.x.recargar();
      this.avisos.ok('Trámite vinculado', `${t.numeroTramite} · ${r}`);
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se vinculó el trámite', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}
