import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExternosApi } from '../../nucleo/api/externos.api';
import { ExternoDto, TramiteFila } from '../../nucleo/api/modelos';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { fd, fdl, iconoDoc, normalizar } from '../../nucleo/formato/formato';
import { CampoDinamico, MSG_SOLO, anchoAsistente, errorDe } from '../../nucleo/formularios/campos';
import { CargaBoton, CargaLista, cargados } from '../../nucleo/ui/carga';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { SelOtro } from '../../nucleo/ui/sel-otro';
import { Solo } from '../../nucleo/ui/solo';
import { DocumentoExterno } from '../externos/documento-externo';
import { VistaTramite } from '../sissol/vista-tramite';
import { FilaClasificacion, FilaExterno, FilaTramite, codigoCategoria } from './filas';
import { COMPUTOS, DIAS_RAPIDOS, ModeloAsistente, PRIORIDADES, TIPOS_ACTIVIDAD } from './modelo';

const hora = (s?: string | null) => (s && s.length > 15 ? s.slice(11, 16) : '');
const norm = (s?: string | null) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
/** Trámite que aún se puede usar para crear un expediente. */
export const candidato = (x: TramiteFila) => x.vinculacion === 'Sin vincular';

/** Abrir la vista previa de un trámite sissol o de un documento externo (lo usan todos los pasos). */
export class VistasPrevias {
  constructor(private readonly dialogos: Dialogos) {}

  tramite(t: TramiteFila): void {
    this.dialogos.abrir(VistaTramite, { emtrId: t.emtrId }, { pestana: 'Trámite ' + t.numeroTramite, icono: 'inbox' });
  }

  externo(c: ExternoDto): void {
    this.dialogos.abrir(DocumentoExterno, { codigo: c.codigo, soloVer: true }, { icono: 'inbox' });
  }
}

/** Resultado de buscar el trámite por su número. */
interface Busqueda {
  q: string;
  filas: TramiteFila[];
  /** Varios coinciden con lo escrito: cuántos y cuáles se pueden usar. */
  varios?: number;
  sug?: TramiteFila[];
}

// ====================================================================== paso 1

/** Paso 1 · Origen (trámite sissol o documento externo) y clasificación jurídica. El elemento es el cuerpo del paso. */
@Component({
  selector: 'div[spPasoOrigen]',
  imports: [Icono, Solo, RouterLink, FilaTramite, FilaExterno],
  host: { '(document:mousedown)': 'fuera($event)' },
  template: `
    @let w = m().w();
    @let clasOk = m().clasifOk();
    <div class="sec-title">1. ¿Desde dónde se crea el expediente?</div>
    <div class="grid g2" style="gap:12px">
      <button type="button" class="opt" [class.on]="w.origin === 'A'" (click)="m().cambiarOrigen('A'); buscarYa()"><span class="rd"></span><span><h4>Desde un trámite de sissol</h4></span></button>
      <button type="button" class="opt" [class.on]="w.origin === 'B'" (click)="m().cambiarOrigen('B')"><span class="rd"></span><span><h4>Desde un documento externo</h4></span></button>
    </div>
    @if (w.origin === 'A') {
      <div class="fld mt16" [class.invalid]="w.err['sis']">
        <label>Trámite sissol <span class="req">*</span></label>
        @if (w.sis) {
          <div spFilaTramite class="mb16" [t]="w.sis" [p1]="true" [cambiable]="true" (ver)="vp.tramite(w.sis)" (cambiar)="cambiarTramite()"></div>
        } @else {
          <div class="inp-ic mb8">
            <svg spIc="search"></svg>
            <input class="inp mono" id="wz-sq" spSolo="numg" [value]="w.sisQ" placeholder="Número de trámite (ej.: 2026-18447)" autocomplete="off" aria-label="Número de trámite"
                   (input)="escribir($any($event.target).value)" (focus)="abierta.set(true)" (keydown)="teclaBuscar($event)" />
          </div>
          <div id="wz-sr" (keydown)="teclaLista($event)">
            @if (w.sisQ.trim() && busq(); as r) {
              @if (r.varios != null) {
                @if (r.sug?.length) {
                  @if (abierta()) {
                    <div class="wz-sug" role="listbox" aria-label="Trámites que coinciden">
                      @for (x of r.sug!.slice(0, 8); track x.emtrId) {
                        <button type="button" class="wz-sug-o" role="option" (click)="sugerencia(x)">
                          <span class="mono b">{{ x.numeroTramite }}</span><span class="d">{{ fd(x.fechaIngreso) }} {{ hora(x.fechaIngreso) }}</span>
                          <span class="a">{{ x.asunto }}</span><span class="r">{{ x.solicitante }}</span>
                        </button>
                      }
                      @if (r.sug!.length > 8) { <div class="wz-sug-m">{{ r.sug!.length - 8 }} más · siga escribiendo el número</div> }
                    </div>
                  }
                } @else {
                  <div class="small muted">Ninguno de los {{ r.varios }} trámites que coinciden está pendiente de clasificar.</div>
                }
              } @else if (!r.filas.length) {
                <div class="small muted">Ningún trámite con ese número.</div>
              } @else {
                @for (x of r.filas; track x.emtrId) {
                  @if (candidato(x)) {
                    <div spFilaTramite class="mb16" [t]="x" [p1]="true" [pick]="true" (usar)="usar(x)" (ver)="vp.tramite(x)"></div>
                  } @else {
                    <div class="small muted mb8">El trámite <b class="mono">{{ x.numeroTramite }}</b>
                      @if (x.vinculacion === 'Vinculado' && x.expedientes.length) { ya está vinculado a <a class="mono" [routerLink]="['/expediente', x.expedientes[0]]">{{ x.expedientes[0] }}</a>. }
                      @else { está descartado ({{ x.motivo || x.vinculacion }}). }
                    </div>
                  }
                }
              }
            }
          </div>
        }
        <div class="err"><svg spIc="alert"></svg>Seleccione el trámite del que se origina el expediente.</div>
      </div>
    }
    @if (w.origin === 'B' && w.correo) {
      <div class="fld mt16"><label>Documento externo</label>
        <div spFilaExterno class="mb16" [d]="w.correo" [quitable]="true" (ver)="vp.externo(w.correo)" (quitar)="m().cambiar({ correo: null })"></div>
      </div>
    }
    <div class="divider"></div>
    <div class="sec-title">2. Clasificación jurídica</div>
    <div class="fld" [class.invalid]="clasOk && w.err['mod']">
      <label>Proceso jurídico <span class="req">*</span>@if (!clasOk) { <span class="bdg neu nodot" style="margin-left:6px">No disponible</span> }</label>
      <div class="grid g4" style="gap:10px">
        @for (p of procesos(); track p.id) {
          <button type="button" class="modcard" [class.on]="clasOk && w.mod === p.id" [disabled]="!clasOk" (click)="m().elegirProceso(p.id)">
            <span class="no">PROCESO {{ p.numero }}</span>
            <span class="nm"><span class="icn" style="width:26px;height:26px" [style.background]="(p.color || '#20315F') + '1A'" [style.color]="p.color || '#20315F'"><svg [spIc]="p.icono || 'folder'"></svg></span>{{ p.nombre }}</span>
            <span class="ds">{{ p.descripcion }}</span>
          </button>
        }
      </div>
      <div class="err"><svg spIc="alert"></svg>Seleccione un proceso.</div>
    </div>
    @if (clasOk && m().proceso(); as p) {
      @let sp = m().subproceso();
      <div class="fgrid mt16">
        <div class="fld c6" [class.invalid]="w.err['sub']">
          <label>Grupo <span class="req">*</span></label>
          <select class="sel" (change)="m().set('sub', num($any($event.target).value))">
            <option value="">Seleccione…</option>
            @for (g of activos(p.grupos); track g.id) { <option [value]="g.id" [selected]="w.sub === g.id">{{ g.codigo }}. {{ g.nombre }}</option> }
          </select>
          <div class="err"><svg spIc="alert"></svg>Seleccione el grupo.</div>
        </div>
        <div class="fld c6" [class.invalid]="w.err['cat']">
          <label>Subproceso <span class="req">*</span></label>
          <select class="sel" [disabled]="w.sub == null" (change)="m().set('cat', num($any($event.target).value))">
            <option value="">Seleccione…</option>
            @for (s of activos(m().grupo()?.subprocesos ?? []); track s.id) { <option [value]="s.id" [selected]="w.cat === s.id">{{ s.codigo }}. {{ s.nombre }}</option> }
          </select>
          <div class="err"><svg spIc="alert"></svg>Seleccione el subproceso.</div>
        </div>
        @if (sp && activos(sp.categorias).length) {
          <div class="fld c6" [class.invalid]="w.err['subcat']">
            <label>Categoría específica <span class="req">*</span></label>
            <select class="sel" (change)="m().set('subcat', num($any($event.target).value))">
              <option value="">Seleccione…</option>
              @for (c of activos(sp.categorias); track c.id) { <option [value]="c.id" [selected]="w.subcat === c.id">{{ codCat(sp.id, c.id) }}. {{ c.nombre }}</option> }
            </select>
            <div class="err"><svg spIc="alert"></svg>Seleccione la categoría específica.</div>
          </div>
        }
        @if (m().etiquetaSeg(); as et) {
          <div class="fld c6" [class.invalid]="w.err['seg']">
            <label>{{ et }} <span class="req">*</span></label>
            <select class="sel" (change)="m().set('seg', $any($event.target).value)">
              <option value="">Seleccione…</option>
              @for (x of sp?.seguimientos ?? []; track x) { <option [value]="x" [selected]="w.seg === x">{{ x }}</option> }
            </select>
            <div class="err"><svg spIc="alert"></svg>Seleccione {{ et.toLowerCase() }}.</div>
          </div>
        } @else {
          <div class="c6"></div>
        }
      </div>
    }
  `,
})
export class PasoOrigen {
  readonly m = input.required<ModeloAsistente>();
  private readonly cat = inject(CatalogoServicio);
  private readonly sissol = inject(SissolApi);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly vp = new VistasPrevias(inject(Dialogos));
  protected readonly busq = signal<Busqueda | null>(null);
  /** Lista de posibles trámites abierta (un clic fuera la cierra). */
  protected readonly abierta = signal(true);
  protected readonly procesos = computed(() => this.cat.procesos().filter(p => p.activo));
  protected readonly fd = fd;
  protected readonly hora = hora;
  protected readonly candidato = candidato;
  private tq: ReturnType<typeof setTimeout> | undefined;
  private pedido = 0;

  constructor() {
    // al volver al paso con un número escrito (sin trámite elegido), se vuelve a buscar
    effect(() => {
      const w = this.m().w();
      if (w.origin === 'A' && !w.sis && w.sisQ.trim()) {
        untracked(() => {
          if (this.busq()?.q !== w.sisQ) {
            void this.buscar(w.sisQ);
          }
        });
      }
    });
  }

  protected activos<T extends { activo: boolean }>(l: T[]): T[] {
    return l.filter(x => x.activo);
  }

  protected num(v: string): number | null {
    return v ? +v : null;
  }

  protected codCat(sub: number, c: number): string {
    return codigoCategoria(this.cat, sub, c);
  }

  protected escribir(v: string): void {
    this.m().cambiar({ sisQ: v });
    this.abierta.set(true);
    clearTimeout(this.tq);
    this.tq = setTimeout(() => void this.buscar(v), 150);
  }

  protected buscarYa(): void {
    const q = this.m().w().sisQ;
    if (q.trim()) {
      void this.buscar(q);
    }
  }

  /** Búsqueda SOLO por número de trámite: exacta (2026-18447 o 18447) o, mientras se escribe, las que contengan lo escrito. */
  private async buscar(q: string): Promise<void> {
    const n = ++this.pedido;
    const t = norm(q);
    if (!t) {
      this.busq.set(null);
      return;
    }
    try {
      const r = await this.sissol.buscar(q.trim());
      if (n !== this.pedido) {
        return;
      }
      const ex = r.filter(x => norm(x.numeroTramite) === t || String(x.numero ?? '') === t);
      if (ex.length || r.length <= 1) {
        this.busq.set({ q, filas: ex.length ? ex : r });
      } else {
        const sug = r.filter(candidato).sort((a, b) => (b.fechaIngreso ?? '').localeCompare(a.fechaIngreso ?? ''));
        this.busq.set({ q, filas: [], varios: r.length, sug });
      }
    } catch {
      if (n === this.pedido) {
        this.busq.set({ q, filas: [] });
      }
    }
  }

  /** El único trámite que se puede usar con lo escrito (Enter lo elige). */
  private unico(): TramiteFila | null {
    const r = this.busq();
    const c = r && r.varios == null ? r.filas.filter(candidato) : [];
    return c.length === 1 ? c[0] : null;
  }

  protected usar(x: TramiteFila): void {
    this.m().cambiar({ sis: x, rec: x.fechaIngreso?.slice(0, 10) || this.m().w().rec });
    this.m().quitarError('sis');
  }

  protected sugerencia(x: TramiteFila): void {
    this.m().cambiar({ sisQ: x.numeroTramite });
    this.busq.set({ q: x.numeroTramite, filas: [x] });
    afterNextRender(() => this.el.querySelector<HTMLElement>('#wz-sr .wz-sisrow.pick')?.focus(), { injector: this.injector });
  }

  protected cambiarTramite(): void {
    this.busq.set(null);
    this.m().cambiar({ sis: null, sisQ: '', ...this.m().limpiarClasificacion() });
    afterNextRender(() => this.el.querySelector<HTMLInputElement>('#wz-sq')?.focus(), { injector: this.injector });
  }

  protected teclaBuscar(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown') {
      const o = this.el.querySelector<HTMLElement>('#wz-sr .wz-sug-o');
      if (o) {
        e.preventDefault();
        o.focus();
      }
      return;
    }
    const x = e.key === 'Enter' ? this.unico() : null;
    if (x) {
      e.preventDefault();
      this.usar(x);
    }
  }

  /** Flechas dentro de la lista de posibles trámites. */
  protected teclaLista(e: KeyboardEvent): void {
    const o = (e.target as HTMLElement).closest('.wz-sug-o');
    if (!o || !['ArrowDown', 'ArrowUp'].includes(e.key)) {
      return;
    }
    e.preventDefault();
    const n = (e.key === 'ArrowDown' ? o.nextElementSibling : o.previousElementSibling) as HTMLElement | null;
    if (n?.classList.contains('wz-sug-o')) {
      n.focus();
    } else if (e.key === 'ArrowUp') {
      this.el.querySelector<HTMLInputElement>('#wz-sq')?.focus();
    }
  }

  protected fuera(e: MouseEvent): void {
    if (!(e.target as HTMLElement).closest?.('#wz-sr, #wz-sq')) {
      this.abierta.set(false);
    }
  }
}

// ====================================================================== paso 2

/** Paso 2 · Datos del asunto: documento externo nuevo, datos generales y campos específicos del formulario. */
@Component({
  selector: 'div[spPasoDatos]',
  imports: [Icono, Solo, SelOtro, CampoDinamico, FilaTramite, FilaExterno, FilaClasificacion],
  template: `
    @let w = m().w();
    @if (!modal()) {
      <div class="sec-title">Clasificación jurídica</div>
      <div spFilaClasificacion class="mb16" [proceso]="w.mod" [grupo]="w.sub" [subproceso]="w.cat" [categoria]="w.subcat" [seguimiento]="w.seg"></div>
      @if (w.sis) {
        <div class="sec-title">Trámite sissol de origen</div>
        <div spFilaTramite class="mb16" [t]="w.sis" (ver)="vp.tramite(w.sis)"></div>
      } @else if (w.correo) {
        <div class="sec-title">Documento externo de origen</div>
        <div spFilaExterno class="mb16" [d]="w.correo" (ver)="vp.externo(w.correo)"></div>
      }
    }
    @if (w.origin === 'B' && !w.correo) {
      <div class="sec-title">Documento externo</div>
      <div class="fgrid wz-gap">
        <div class="fld c3" [class.invalid]="w.err['extOfi']">
          <label>Nº de oficio <span class="req">*</span></label>
          <input class="inp mono" spSolo="ref" [value]="w.extOfi" placeholder="Ej.: ARCONEL-CZ3-2026-0102-OF" autocomplete="off" (input)="oficio($any($event.target).value)" />
          <div class="err"><svg spIc="alert"></svg>@if (w.extOfi.trim() && m().ofiDuplicado()) { Ya existe un documento con este Nº de oficio ({{ m().ofiDuplicado() }}). } @else { Indique el Nº de oficio. }</div>
        </div>
        <div class="fld c3" [class.invalid]="w.err['extDe']">
          <label>Remitente o entidad externa <span class="req">*</span></label>
          <sp-sel-otro lista="remitentes" ph="Persona o entidad que lo envía" etiqueta="Remitente" [valor]="w.extDe" (valorChange)="remitente($event)" />
          <div class="err"><svg spIc="alert"></svg>Indique el remitente.</div>
        </div>
        <div class="fld c3">
          <label>Correo del remitente</label>
          <input class="inp mono" type="email" [value]="w.extEm" [readOnly]="!m().remitenteNuevo()" [attr.tabindex]="m().remitenteNuevo() ? null : -1"
                 [placeholder]="m().remitenteNuevo() ? 'Correo del remitente nuevo (opcional)' : 'Se completa al elegir el remitente'" (input)="m().set('extEm', $any($event.target).value)" />
        </div>
      </div>
    }
    <div class="sec-title">Datos generales</div>
    <div class="fgrid wz-gap">
      @if (!m().campoCausa()) {
        <div class="fld c3"><label>Nº de causa o referencia / Expediente Fiscal</label><input class="inp mono" spSolo="ref" [value]="w.ref" (input)="m().set('ref', $any($event.target).value)" /></div>
      }
      <div class="fld c3">
        <label>Prioridad</label>
        <select class="sel" (change)="m().set('prio', $any($event.target).value)">
          @for (p of prioridades; track p) { <option [value]="p" [selected]="w.prio === p">{{ p }}</option> }
        </select>
      </div>
    </div>
    <div class="row wz-cesp"><div class="sec-title" style="margin:0">Campos específicos · {{ m().formulario().nombre || m().proceso()?.nombre }}</div></div>
    <div class="fgrid">
      @for (f of m().campos(); track f.k) {
        @if (f.secT) { <div class="c12 sec-title wz-sect">{{ f.secT }}</div> }
        <div [class]="'fld ' + ancho(f)" [class.invalid]="w.err['f_' + f.k]">
          <label>{{ f.l }} @if (f.req) { <span class="req">*</span> }</label>
          <sp-campo [campo]="f" [valor]="w.f[f.k] || ''" (valorChange)="m().campo(f.k, $event)" />
          @if (f.help) { <div class="help">{{ f.help }}</div> }
          <div class="err"><svg spIc="alert"></svg>{{ error(f) }}</div>
        </div>
      } @empty {
        <div class="c12 small muted">Sin campos específicos.</div>
      }
    </div>
  `,
})
export class PasoDatos {
  readonly m = input.required<ModeloAsistente>();
  readonly modal = input(false);
  private readonly cat = inject(CatalogoServicio);
  private readonly externos = inject(ExternosApi);
  protected readonly vp = new VistasPrevias(inject(Dialogos));
  protected readonly prioridades = PRIORIDADES;
  protected readonly ancho = anchoAsistente;
  protected readonly error = errorDe;
  private tq: ReturnType<typeof setTimeout> | undefined;

  private readonly ofi = computed(() => this.m().w().extOfi);

  constructor() {
    effect(() => {
      const v = this.ofi();
      untracked(() => this.revisarOficio(v));
    });
  }

  protected oficio(v: string): void {
    this.m().set('extOfi', v);
  }

  /** El Nº de oficio es único: se avisa si ya existe otro documento externo con ese número. */
  private revisarOficio(v: string): void {
    clearTimeout(this.tq);
    const t = v.trim();
    if (!t) {
      this.m().ofiDuplicado.set(null);
      return;
    }
    this.tq = setTimeout(() => {
      this.externos.porOficio(t).then(
        r => {
          if (this.m().w().extOfi.trim() === t) {
            this.m().ofiDuplicado.set(r && normalizar(r.numOficio) === normalizar(t) ? r.codigo : null);
          }
        },
        () => this.m().ofiDuplicado.set(null),
      );
    }, 250);
  }

  /** Al elegir un remitente de la lista se completa su correo; uno nuevo («Otro») lo escribe. */
  protected remitente(v: string): void {
    const items = this.cat.items('remitentes');
    const it = items.find(i => i.valor === v);
    const em = this.m().w().extEm;
    this.m().cambiar({ extDe: v, extEm: it ? it.extra || '' : items.some(i => i.extra && i.extra === em) ? '' : em });
    this.m().quitarError('extDe');
  }
}

// ====================================================================== paso 3

/** Paso 3 · Partes involucradas (un solo «Agregar parte»; el recuadro siempre visible). */
@Component({
  selector: 'div[spPasoPartes]',
  imports: [Icono, Solo, SelOtro, FilaClasificacion],
  template: `
    @let w = m().w();
    @if (!modal()) {
      <div class="sec-title">Clasificación jurídica</div>
      <div spFilaClasificacion class="mb16" [proceso]="w.mod" [grupo]="w.sub" [subproceso]="w.cat" [categoria]="w.subcat" [seguimiento]="w.seg"></div>
    }
    <div class="row wz-boxh"><div class="sec-title" style="margin:0">Partes involucradas</div><span class="sp"></span>
      <button type="button" class="btn sm" (click)="agregar()"><svg spIc="plus"></svg>Agregar parte</button></div>
    <div class="pnl wz-box">
      <table class="tbl compact">
        <thead><tr><th>Rol</th><th>Nombre o razón social</th><th>Identificación</th><th>Patrocinio</th><th class="acts">Acciones</th></tr></thead>
        <tbody>
          @for (x of w.partes; track $index; let i = $index) {
            <tr>
              <td style="min-width:150px"><sp-sel-otro lista="roles" [sm]="true" etiqueta="Rol" [valor]="x.rol" (valorChange)="m().parte(i, 'rol', $event)" /></td>
              <td style="min-width:220px">
                <sp-sel-otro lista="partes" [sm]="true" solo="alpha" [malo]="!!w.err['pn' + i]" ph="Nombres completos" etiqueta="Nombre o razón social"
                             [valor]="x.nombre" (valorChange)="m().parte(i, 'nombre', $event)" (elegido)="$event.extra && m().parte(i, 'identificacion', $event.extra)" />
                @if (w.err['pn' + i]) { <div class="only-err">{{ msg['alpha'] }}</div> }
              </td>
              <td>
                <input class="inp sm mono" [class.bad]="w.err['pi' + i]" spSolo="id" [value]="x.identificacion" placeholder="Cédula / RUC" aria-label="Identificación"
                       (input)="m().parte(i, 'identificacion', $any($event.target).value)" />
                @if (w.err['pi' + i]) { <div class="only-err">{{ msg['id'] }}</div> }
              </td>
              <td style="min-width:200px">
                <sp-sel-otro lista="patrocinio" [sm]="true" solo="alpha" [malo]="!!w.err['pp' + i]" ph="Abogado patrocinador" etiqueta="Patrocinio"
                             [valor]="x.patrocinio" (valorChange)="m().parte(i, 'patrocinio', $event)" />
                @if (w.err['pp' + i]) { <div class="only-err">{{ msg['alpha'] }}</div> }
              </td>
              <td class="acts"><button type="button" class="btn sm icon ghost" aria-label="Quitar" (click)="m().quitarParte(i)"><svg spIc="trash"></svg></button></td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class PasoPartes {
  readonly m = input.required<ModeloAsistente>();
  readonly modal = input(false);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly msg = MSG_SOLO;

  protected agregar(): void {
    this.m().agregarParte();
    afterNextRender(() => {
      const b = this.el.querySelector<HTMLElement>('.wz-box');
      if (b) b.scrollTop = b.scrollHeight;
    }, { injector: this.injector });
  }
}

// ====================================================================== paso 4

/** Paso 4 · Responsable, fechas y plazos (con el cálculo rápido de la fecha límite). */
@Component({
  selector: 'div[spPasoPlazos]',
  imports: [Icono, SelOtro, FilaClasificacion],
  template: `
    @let w = m().w();
    @if (!modal()) {
      <div class="sec-title">Clasificación jurídica</div>
      <div spFilaClasificacion class="mb16" [proceso]="w.mod" [grupo]="w.sub" [subproceso]="w.cat" [categoria]="w.subcat" [seguimiento]="w.seg"></div>
    }
    <div class="sec-title">Responsable</div>
    <div class="fgrid">
      <div class="fld c6" [class.invalid]="w.err['resp']">
        <label>Responsable <span class="req">*</span></label>
        <select class="sel" (change)="m().set('resp', $any($event.target).value ? +$any($event.target).value : null)">
          @for (o of responsables(); track o.cargo) {
            @if (o.id) { <option [value]="o.id" [selected]="w.resp === o.id">{{ o.nombre }} · {{ o.cargo }}</option> }
            @else { <option value="" disabled>{{ o.cargo }} · por designar</option> }
          }
        </select>
        <div class="err"><svg spIc="alert"></svg>Seleccione el responsable.</div>
      </div>
      <div class="fld c3"><label>Fecha de apertura</label><input class="inp" type="date" [value]="w.ap" (input)="m().set('ap', $any($event.target).value)" /></div>
      <div class="fld c3"><label>Fecha de recepción</label><input class="inp" type="date" [value]="w.rec" (input)="m().set('rec', $any($event.target).value)" /></div>
    </div>
    <div class="divider"></div>
    <div class="row wz-boxh"><div class="sec-title" style="margin:0">Fechas importantes y plazos</div><span class="sp"></span>
      <button type="button" class="btn sm" (click)="agregar()"><svg spIc="plus"></svg>Agregar plazo</button></div>
    <div class="pnl wz-box">
      @for (x of w.fechas; track $index; let i = $index) {
        <div class="wz-plz"><div class="fgrid">
          <div class="fld c4">
            <label>Tipo de actividad</label>
            <select class="sel" (change)="m().plazo(i, { tipo: $any($event.target).value })">
              @for (t of tipos; track t) { <option [value]="t" [selected]="x.tipo === t">{{ t }}</option> }
            </select>
          </div>
          <div class="fld c8"><label>Descripción</label>
            <sp-sel-otro lista="actividades" ph="Ej.: Contestación a la demanda" etiqueta="Descripción" [valor]="x.t" (valorChange)="m().plazo(i, { t: $event })" /></div>
          <div class="fld c3" [class.invalid]="w.err['fe' + i]">
            <label>Fecha límite <span class="req">*</span></label>
            <input class="inp" type="date" [value]="x.d" (input)="m().plazo(i, { d: $any($event.target).value, n: 0 })" />
            <div class="err"><svg spIc="alert"></svg>Indique la fecha.</div>
          </div>
          <div class="fld c3"><label>Hora</label><input class="inp" type="time" [value]="x.h" (input)="m().plazo(i, { h: $any($event.target).value })" /></div>
          <div class="fld c4">
            <label>Referencia de cómputo</label>
            <select class="sel" (change)="m().plazo(i, { comp: $any($event.target).value })">
              @for (t of computos; track t) { <option [value]="t" [selected]="x.comp === t">{{ t }}</option> }
            </select>
          </div>
          <div class="fld c2" style="align-items:flex-end;justify-content:flex-end"><button type="button" class="btn sm dan" (click)="m().quitarPlazo(i)"><svg spIc="trash"></svg>Quitar</button></div>
          <div class="c12 quickd">
            <span class="xs muted b" title="Suma los días a la fecha de recepción: hábiles (sin fines de semana ni feriados) o calendario">Calcular fecha límite sumando:</span>
            @for (n of dias; track n) { <button type="button" class="btn xs" [class.pri]="x.n === n" (click)="m().calcular(i, n)">{{ n }} días</button> }
            <select class="sel sm" style="width:auto" aria-label="Tipo de días" (change)="m().calcular(i, x.n, $any($event.target).value)">
              <option value="hab" [selected]="x.tc !== 'cal'">hábiles</option>
              <option value="cal" [selected]="x.tc === 'cal'">calendario</option>
            </select>
            <span class="xs muted">desde la recepción ({{ fd(w.rec || w.ap) }})@if (x.n && x.d) { → <b style="color:var(--text)">{{ fdl(x.d) }}</b> }</span>
          </div>
        </div></div>
      }
    </div>
  `,
})
export class PasoPlazos {
  readonly m = input.required<ModeloAsistente>();
  readonly modal = input(false);
  private readonly cat = inject(CatalogoServicio);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly tipos = Object.keys(TIPOS_ACTIVIDAD);
  protected readonly computos = COMPUTOS;
  protected readonly dias = DIAS_RAPIDOS;
  protected readonly fd = fd;
  protected readonly fdl = fdl;
  /** Equipo jurídico al que se asigna un expediente (cargos de Administración). */
  protected readonly responsables = computed(() => responsablesDe(this.cat));

  protected agregar(): void {
    this.m().agregarPlazo();
    afterNextRender(() => {
      const b = this.el.querySelector<HTMLElement>('.wz-box');
      if (b) b.scrollTop = b.scrollHeight;
    }, { injector: this.injector });
  }
}

/** Cargos del equipo jurídico con el usuario designado (sin usuario: «por designar»). */
export function responsablesDe(cat: CatalogoServicio): { cargo: string; id: number | null; nombre: string }[] {
  return cat.cargos();
}

// ====================================================================== paso 5

/** Paso 5 · Documentos: los adjuntos del origen arriba y los que se cargan abajo (uno a uno, con su tipo). */
@Component({
  selector: 'div[spPasoDocs]',
  imports: [Icono, CargaBoton, CargaLista, FilaClasificacion],
  template: `
    @let w = m().w();
    @if (!modal()) {
      <div class="sec-title">Clasificación jurídica</div>
      <div spFilaClasificacion class="mb16" [proceso]="w.mod" [grupo]="w.sub" [subproceso]="w.cat" [categoria]="w.subcat" [seguimiento]="w.seg"></div>
    }
    @if (w.sis || w.correo) {
      <div class="row wz-boxh"><div class="sec-title" style="margin:0">Adjuntos {{ w.sis ? 'de sissol' : 'del documento externo' }} · {{ orig().length }}</div></div>
      <div class="pnl wz-orig">
        @for (d of orig(); track $index) {
          <div class="li click" style="align-items:center;padding:8px 14px" (click)="d.ver()">
            <div [class]="'icn ' + icono(d.n)[0]" style="width:28px;height:28px"><svg [spIc]="icono(d.n)[1]"></svg></div>
            <div class="grow small b ellipsis">{{ d.n }}</div><svg spIc="eye"></svg>
          </div>
        } @empty {
          <div class="small muted" style="padding:10px 14px">Sin adjuntos.</div>
        }
      </div>
    }
    <div class="row wz-boxh"><div class="sec-title" style="margin:0">{{ w.origin === 'B' && !w.correo ? 'Documento recibido (PDF) y anexos' : 'Documentos cargados' }}</div><span class="sp"></span>
      <sp-carga-boton [archivos]="w.stg" (archivosChange)="cambiar($event)" /></div>
    <div class="pnl wz-box" (dragover)="$event.preventDefault()" (drop)="soltar($event)">
      <sp-carga-lista [archivos]="w.stg" (archivosChange)="m().set('stg', $event)" />
    </div>
  `,
})
export class PasoDocs {
  readonly m = input.required<ModeloAsistente>();
  readonly modal = input(false);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly icono = iconoDoc;
  protected readonly orig = computed(() => this.m().adjuntosOrigen());

  protected cambiar(l: ReturnType<ModeloAsistente['w']>['stg']): void {
    const n0 = this.m().w().stg.length;
    this.m().set('stg', l);
    if (l.length > n0) {
      afterNextRender(() => {
        const b = this.el.querySelector<HTMLElement>('.wz-box');
        if (b) b.scrollTop = b.scrollHeight;
      }, { injector: this.injector });
    }
  }

  protected soltar(e: DragEvent): void {
    e.preventDefault();
    if (e.dataTransfer?.files.length) {
      this.cambiar([...this.m().w().stg, ...cargados(e.dataTransfer.files)]);
    }
  }
}
