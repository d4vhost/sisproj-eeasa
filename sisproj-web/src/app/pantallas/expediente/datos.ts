import { Component, ElementRef, computed, effect, inject, untracked } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { CampoDinamico, CampoW, MSG_SOLO, errorDe } from '../../nucleo/formularios/campos';
import { Sesion } from '../../nucleo/sesion/sesion';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { claseEstado } from '../../nucleo/ui/presentacion';
import { Solo } from '../../nucleo/ui/solo';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { ESTADOS } from '../expedientes/estados';
import { ExpedienteCtx, FormDatos } from './contexto';
import { AgregarParte, RelacionarExpediente } from './dialogos-exp';

/**
 * «Datos y partes»: se ven y se editan aquí mismo. Lo cambiado queda como borrador del expediente (aunque se pase a otra
 * pestaña) hasta pulsar «Guardar cambios», al pie de la ventana. Partes y expedientes relacionados se agregan con su botón.
 */
@Component({
  selector: 'sp-xp-datos',
  imports: [Icono, Solo, CampoDinamico],
  host: { style: 'display:block' },
  template: `
    @if (x.form(); as f) {
      @let err = x.errores();
      <section class="pnl ed-inl">
        <div class="pnl-h">
          <h3><svg spIc="form"></svg>Datos del expediente</h3>
          @if (!ed()) { <div class="acts"><span class="bdg outline nodot"><svg spIc="lock"></svg>Solo lectura</span></div> }
        </div>
        <div class="pnl-b">
          <fieldset class="ed-fs" [disabled]="!ed()">
            <div class="fgrid">
              <div class="c12 sec-title" style="margin:0 0 -4px">Datos generales</div>
              <div class="fld c4">
                <label for="ed-e">Estado</label>
                <select class="sel" id="ed-e" (change)="set('estado', $any($event.target).value)">
                  @for (s of estados(); track s) { <option [value]="s" [selected]="f.estado === s">{{ s }}</option> }
                </select>
              </div>
              <div class="fld c4">
                <label for="ed-p">Prioridad</label>
                <select class="sel" id="ed-p" (change)="set('prioridad', $any($event.target).value)">
                  @for (p of PRIORIDADES; track p) { <option [value]="p" [selected]="f.prioridad === p">{{ p }}</option> }
                </select>
              </div>
              <div class="fld c4" id="ed-sw" [class.hide]="x.etapaEsSeg()">
                <label for="ed-s">Etapa del proceso</label>
                <select class="sel" id="ed-s" (change)="set('etapa', +$any($event.target).value)">
                  @for (s of x.etapas(); track $index) { <option [value]="$index" [selected]="f.etapa === $index">{{ s }}</option> }
                </select>
              </div>
              @if (!x.causaForm()) {
                <div class="fld c4" [class.invalid]="err['causa']">
                  <label for="ed-c">Nº de causa o referencia</label>
                  <input class="inp mono" id="ed-c" spSolo="ref" placeholder="Pendiente de asignar" [value]="f.causa === 'Pendiente de asignar' ? '' : f.causa" (input)="set('causa', $any($event.target).value)" />
                  <div class="err"><svg spIc="alert"></svg>{{ MSG_SOLO['ref'] }}</div>
                </div>
              }
              <div class="fld c4">
                <label for="ed-r">Responsable</label>
                <select class="sel" id="ed-r" [disabled]="!reasigna()" [title]="reasigna() ? '' : 'Solo la dirección o el administrador pueden reasignar'"
                        (change)="set('responsableId', +$any($event.target).value)">
                  @for (o of responsables(); track $index) {
                    @if (o.id) { <option [value]="o.id" [selected]="f.responsableId === o.id">{{ o.nombre }} · {{ o.cargo }}</option> }
                    @else { <option value="" disabled>{{ o.cargo }} · por designar</option> }
                  }
                </select>
              </div>
              <div class="fld c4">
                <label for="ed-ap">Fecha de apertura</label>
                <input class="inp" type="date" id="ed-ap" [value]="f.apertura" (change)="set('apertura', $any($event.target).value)" />
              </div>

              <div class="c12 sec-title" style="margin:6px 0 -4px">Clasificación</div>
              <div class="fld c6">
                <label for="ed-g">Grupo</label>
                <select class="sel" id="ed-g" (change)="set('grupoId', +$any($event.target).value)">
                  @for (g of grupos(); track g.id) { <option [value]="g.id" [selected]="f.grupoId === g.id">{{ g.codigo }}. {{ g.nombre }}</option> }
                </select>
              </div>
              <div class="fld c6" [class.invalid]="err['sub']">
                <label for="ed-sp">Subproceso <span class="req">*</span></label>
                <select class="sel" id="ed-sp" (change)="set('subprocesoId', $any($event.target).value ? +$any($event.target).value : null)">
                  <option value="">Seleccione…</option>
                  @for (s of subprocesos(); track s.id) { <option [value]="s.id" [selected]="f.subprocesoId === s.id">{{ s.codigo }}. {{ s.nombre }}</option> }
                </select>
                <div class="err"><svg spIc="alert"></svg>Seleccione el subproceso.</div>
              </div>
              <div class="fld c6" id="ed-ctw" [class.hide]="!categorias().length" [class.invalid]="err['cat']">
                <label for="ed-ct">Categoría específica <span class="req">*</span></label>
                <select class="sel" id="ed-ct" (change)="set('categoriaId', $any($event.target).value ? +$any($event.target).value : null)">
                  <option value="">Seleccione…</option>
                  @for (c of categorias(); track c.id; let j = $index) { <option [value]="c.id" [selected]="f.categoriaId === c.id">{{ x.subprocesoForm()?.codigo }}.{{ j + 1 }}. {{ c.nombre }}</option> }
                </select>
                <div class="err"><svg spIc="alert"></svg>Seleccione la categoría específica.</div>
              </div>
              <div class="fld c6" id="ed-sgw" [class.hide]="!x.etiquetaSeg()" [class.invalid]="err['seg']">
                <label for="ed-sg">{{ x.etiquetaSeg() }}</label>
                <select class="sel" id="ed-sg" (change)="set('seguimiento', $any($event.target).value)">
                  <option value="">Seleccione…</option>
                  @for (s of x.subprocesoForm()?.seguimientos ?? []; track s) { <option [value]="s" [selected]="f.seguimiento === s">{{ s }}</option> }
                </select>
                <div class="err"><svg spIc="alert"></svg>Seleccione una opción.</div>
              </div>

              @if (x.camposForm().length) {
                <div class="c12 sec-title" style="margin:6px 0 -4px">Campos específicos</div>
                @for (c of x.camposForm(); track c.k) {
                  <div [class]="'fld ' + (c.w === 'c4' ? 'c6' : c.w || 'c6')" [class.invalid]="err['f_' + c.k]">
                    <label>{{ c.l }} @if (c.req) {<span class="req">*</span>}</label>
                    <sp-campo [campo]="c" [valor]="f.datos[c.k] || ''" (valorChange)="x.dato(c.k, $event)" />
                    <div class="err"><svg spIc="alert"></svg>{{ errorDe(c) }}</div>
                  </div>
                }
              }
              <div class="fld c12">
                <label for="ed-an">Antecedentes</label>
                <textarea class="ta" id="ed-an" style="min-height:52px" placeholder="Resumen de los hechos y del contexto del caso" [value]="f.antecedentes"
                          (input)="set('antecedentes', $any($event.target).value)"></textarea>
              </div>
              @if (ed()) {
                <div class="fld c12">
                  <label for="ed-m">Motivo del cambio</label>
                  <input class="inp" id="ed-m" placeholder="Opcional" [value]="f.motivo" (input)="set('motivo', $any($event.target).value)" />
                </div>
              }
            </div>
          </fieldset>
        </div>
      </section>
    }
    @if (x.det(); as d) {
      <div class="grid g2 mt16" style="align-items:start">
        <section class="pnl">
          <div class="pnl-h">
            <h3><svg spIc="users"></svg>Partes involucradas<span class="n">{{ d.partes.length }}</span></h3>
            <div class="acts"><button type="button" class="btn sm pri" [disabled]="!x.puede()" (click)="agregarParte()"><svg spIc="plus"></svg>Agregar parte</button></div>
          </div>
          @if (d.partes.length) {
            <div class="tbl-wrap">
              <table class="tbl compact">
                <thead><tr><th>Rol procesal</th><th>Nombre o razón social</th><th>Identificación</th><th>Patrocinio</th></tr></thead>
                <tbody>
                  @for (p of d.partes; track $index) {
                    <tr>
                      <td><span [class]="'bdg nodot ' + (esEeasa(p.rol) ? 'info' : 'outline')">{{ p.rol }}</span></td>
                      <td class="b">{{ p.nombre }}</td>
                      <td class="mono">{{ p.identificacion || '—' }}</td>
                      <td>{{ p.patrocinio || '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="pnl-b small muted">Sin partes registradas.</div>
          }
        </section>
        <section class="pnl">
          <div class="pnl-h">
            <h3><svg spIc="link"></svg>Expedientes relacionados<span class="n">{{ d.relaciones.length }}</span></h3>
            <div class="acts"><button type="button" class="btn sm pri" [disabled]="!x.puede()" (click)="relacionar()"><svg spIc="link"></svg>Relacionar expediente</button></div>
          </div>
          @if (vinculacion(); as v) {
            <div class="pnl-b xs muted" style="padding-bottom:0"><b>Vinculación de expedientes ({{ v[0] }}):</b> {{ v[1] }}.</div>
          }
          @for (r of d.relaciones; track r.id) {
            <a class="li click" href="" style="color:inherit;text-decoration:none;align-items:center;padding:8px 14px" [title]="'Abrir el expediente ' + r.codigo" (click)="abrir(r.codigo, $event)">
              <div class="grow" style="min-width:0">
                <div class="row"><span class="mono b" style="color:var(--brand-700)">{{ r.codigo }}</span><span class="bdg outline nodot">{{ r.tipo }}</span><span [class]="'bdg ' + claseEstado(r.estado)">{{ r.estado }}</span></div>
                <div class="small muted ellipsis">{{ r.asunto }}</div>
              </div>
              <svg spIc="chevR"></svg>
            </a>
          } @empty {
            <div class="pnl-b small muted">Sin expedientes relacionados.</div>
          }
        </section>
      </div>
    }
  `,
})
export class TabDatos {
  protected readonly x = inject(ExpedienteCtx);
  private readonly cat = inject(CatalogoServicio);
  private readonly sesion = inject(Sesion);
  private readonly dialogos = inject(Dialogos);
  private readonly vs = inject(Ventanas);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly PRIORIDADES = ['Baja', 'Media', 'Alta', 'Urgente'];
  protected readonly MSG_SOLO = MSG_SOLO;
  protected readonly claseEstado = claseEstado;
  protected readonly errorDe = (c: CampoW) => errorDe(c);

  protected readonly ed = this.x.activo;
  protected readonly reasigna = computed(() => this.sesion.esAdmin() || this.sesion.esCoordinador());
  protected readonly estados = computed(() => ESTADOS.filter(s => s !== 'Archivado' || this.x.archivado()));
  protected readonly grupos = computed(() => (this.x.proceso()?.grupos ?? []).filter(g => g.activo || g.id === this.x.form()?.grupoId));
  protected readonly subprocesos = computed(() => (this.cat.grupo(this.x.form()?.grupoId)?.subprocesos ?? []).filter(s => s.activo || s.id === this.x.form()?.subprocesoId));
  protected readonly categorias = computed(() => (this.x.subprocesoForm()?.categorias ?? []).filter(c => c.activo || c.id === this.x.form()?.categoriaId));
  /** Cargos del equipo con su usuario; si el responsable actual ya no está en un cargo, igual aparece. */
  protected readonly responsables = computed(() => {
    const l = this.cat.cargos();
    const r = this.x.form()?.responsableId;
    const u = r ? this.cat.usuario(r) : undefined;
    return u && !l.some(c => c.id === r) ? [{ cargo: u.cargo ?? '', id: u.id, nombre: u.nombre }, ...l] : l;
  });
  /** Subproceso cuyo seguimiento es «Vinculación de expedientes»: qué expedientes conviene relacionar. */
  protected readonly vinculacion = computed<[string, string] | null>(() => {
    const sp = this.cat.subproceso(this.x.e()?.subprocesoId);
    return sp?.seguimientoTipo === 'Vinculación de expedientes' && sp.seguimientos.length ? [sp.codigo, sp.seguimientos.join('; ')] : null;
  });

  constructor() {
    // al no guardarse por un error, se lleva la vista al primer campo marcado en rojo
    effect(() => {
      if (Object.keys(this.x.errores()).length) {
        untracked(() => setTimeout(() => this.el.querySelector('.fld.invalid')?.scrollIntoView({ block: 'center' })));
      }
    });
  }

  protected set<K extends keyof FormDatos>(k: K, v: FormDatos[K]): void {
    this.x.set(k, v);
  }

  protected esEeasa(rol: string): boolean {
    return /EEASA|Demandada|Víctima/.test(rol);
  }

  protected agregarParte(): void {
    this.dialogos.abrir<boolean>(AgregarParte, { ctx: this.x }, { icono: 'users' });
  }

  protected relacionar(): void {
    this.dialogos.abrir<boolean>(RelacionarExpediente, { ctx: this.x }, { pestana: 'Relacionar · ' + this.x.codigo(), icono: 'link' });
  }

  protected abrir(codigo: string, ev: Event): void {
    ev.preventDefault();
    this.vs.abrir('#/expediente/' + codigo);
  }
}
