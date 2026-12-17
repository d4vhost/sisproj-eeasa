import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../nucleo/api/admin.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { EditorFormulario, EstadoFormulario } from '../../nucleo/api/modelos';
import { pl } from '../../nucleo/formato/formato';
import { esc } from '../../nucleo/impresion/impresion';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Menus } from '../../nucleo/ui/menu';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { AdminEstado } from './dialogos-admin';
import { VersionesFormDlg, VistaPreviaFormDlg } from './formularios-dialogos';
import { Ancho, CampoE, SeccionE, TIPOS, TIPOS_L, aDefinicion, aEditor, buscar, choques, listaSugerida, nuevaClave, nuevoId, tipo } from './formularios-modelo';

/** Grupo elegido, módulos desplegados y panel de propiedades: se recuerdan mientras la sesión esté abierta (ST.fb del prototipo). */
const recuerdo: { grupo: number | null; abierto: Record<string, boolean> } = { grupo: null, abierto: { JUR: true } };
const CLASIF = ['Proceso', 'Grupo', 'Subproceso', 'Categoría específica'];
const ANCHOS: [Ancho, string][] = [['third', '1/3'], ['half', '1/2'], ['full', 'Completo']];

/**
 * Administración › Configuración de formularios: los campos propios de cada grupo del catálogo V2. Árbol de módulos y grupos con
 * la paleta de tipos de campo, el lienzo con las secciones (arrastrar y soltar) y el panel de propiedades. Cada cambio se guarda
 * como borrador en el servidor; solo al publicar se aplica a la creación y edición de expedientes. «Datos generales» y la
 * clasificación V2 los pone el asistente: se muestran bloqueados.
 */
@Component({
  selector: 'sp-formularios',
  imports: [RouterLink, Icono, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page fbw' },
  template: `
    <div class="ph">
      <div><div class="eyebrow">Administración</div><h1>Configuración de formularios</h1></div>
      <span spWinCtl></span>
    </div>
    <div class="fbw-b" [attr.data-rev]="rev()">
      <div class="fb-top" id="fb-top">
        @if (proceso(); as p) {
          <span class="icn" [style.background]="(p.color || '#646464') + '1A'" [style.color]="p.color"><svg [spIc]="p.icono || 'folder'"></svg></span>
          <div>
            <div class="b" style="font-size:14px">{{ nombre || 'Sin nombre' }}</div>
            <div class="xs muted">{{ p.nombre }} › {{ grupo()?.nombre }} · {{ pl(nCampos(), 'campo') }}@if (nOff()) { · {{ nOff() }} desactivado{{ nOff() > 1 ? 's' : '' }}}</div>
          </div>
          @if (ed(); as e) {
            <span class="bdg" [class.warn]="sucio()" [class.ok]="!sucio()">{{ sucio() ? 'Borrador v' + (e.version + 1) + ' · cambios sin publicar' : 'Publicado v' + e.version }}</span>
          }
        }
        <span class="sp"></span>
        <button type="button" class="btn" [disabled]="!ed()" (click)="versiones()"><svg spIc="history"></svg>Versiones</button>
        <button type="button" class="btn" [disabled]="!ed()" (click)="vistaPrevia()"><svg spIc="eye"></svg>Vista previa</button>
        <button type="button" class="btn" [disabled]="!sucio() || ocupado()" (click)="descartar()"><svg spIc="undo"></svg>Descartar</button>
        <button type="button" class="btn pri" [disabled]="!sucio() || ocupado()" (click)="publicar()"><svg spIc="send"></svg>Publicar</button>
        <button type="button" class="btn icon show-md" aria-label="Panel de propiedades" title="Propiedades" (click)="props.set(!props())"><svg spIc="panel"></svg></button>
      </div>
      <div class="fb" id="fb" style="flex:1">
        <aside class="fb-l" id="fb-l" style="display:flex;flex-direction:column">
          <div class="pnl-h" style="border-radius:0"><h3><svg spIc="layers"></svg>Formularios</h3></div>
          <div class="tree" style="flex:1;overflow:auto;min-height:0">
            @for (m of cat.procesos(); track m.id) {
              <div class="tn" role="button" tabindex="0" (click)="desplegar(m.id)" (keydown.enter)="desplegar(m.id)">
                <svg [spIc]="abierto()[m.id] ? 'chevD' : 'chevR'"></svg><i style="width:8px;height:8px;border-radius:2px;flex:none" [style.background]="m.color"></i><b style="font-weight:600">{{ m.nombre }}</b>
              </div>
              @if (abierto()[m.id]) {
                @for (g of m.grupos; track g.id) {
                  <div class="tn lv1" [class.on]="g.id === grupoId()" [title]="g.nombre" role="button" tabindex="0" (click)="elegir(g.id)" (keydown.enter)="elegir(g.id)">
                    <svg spIc="form"></svg><span class="ellipsis">{{ g.codigo }}. {{ g.nombre }}</span>
                    @if (conBorrador(g.id)) {
                      <i style="margin-left:auto;width:7px;height:7px;border-radius:50%;background:#FF9C00;flex:none" title="Cambios sin publicar"></i>
                    } @else {
                      <span class="cc">{{ g.subprocesos.length }}</span>
                    }
                  </div>
                }
              }
            }
            <div class="divider" style="margin:8px 4px"></div>
            <a class="tn" routerLink="/categorias"><svg spIc="tag"></svg>Subprocesos y categorías</a>
            <a class="tn" routerLink="/modulos"><svg spIc="settings"></svg>Configuración de módulos</a>
          </div>
          <div style="border-top:1px solid var(--line)">
            <div class="sec-title" style="margin:12px 14px 0">Agregar campo</div>
            <div class="palette">
              @for (t of tipos; track t.k) {
                <button type="button" class="pal" draggable="true" title="Arrastre al formulario o haga clic para agregar" [disabled]="!ed()"
                  (click)="agregar(null, t.k)" (dragstart)="arrastrarTipo($event, t.k)" (dragend)="finArrastre()"><svg [spIc]="t.i"></svg>{{ t.l }}</button>
              }
            </div>
          </div>
        </aside>

        <div class="fb-c" id="fb-c">
          <div style="max-width:880px;margin:0 auto">
            <section class="fsec">
              <div class="fsec-h">
                <span class="faint"><svg spIc="lock"></svg></span><input value="Clasificación · catálogo jurídico V2" readonly aria-label="Clasificación (no editable)" />
                <span class="bdg neu nodot" title="Definida por el catálogo oficial; no se configura en los formularios"><svg spIc="lock"></svg>Catálogo oficial</span><span class="xs muted">4 campos</span>
              </div>
              <div class="fsec-b">
                @for (l of clasif; track l) {
                  <div class="ff w-half" style="cursor:default;opacity:.75">
                    <span class="icn" style="width:26px;height:26px;background:var(--brand-50);color:var(--brand-600)"><svg spIc="list"></svg></span>
                    <div class="grow" style="min-width:0"><div class="fl">{{ l }}</div><div class="ft2">Lista dependiente · no editable</div></div>
                    <span class="lock"><svg spIc="lock"></svg></span>
                  </div>
                }
              </div>
            </section>
            @for (s of secciones; track s.id; let si = $index) {
              <section class="fsec" [attr.data-sec]="s.id">
                <div class="fsec-h">
                  <span class="faint"><svg spIc="grip"></svg></span>
                  <input [value]="s.t" aria-label="Título de la sección" [readOnly]="!!s.sys" (input)="tituloSeccion(s, $event)" />
                  @if (s.sys) { <span class="bdg neu nodot" title="Sección base del sistema: la completa el asistente en todos los expedientes"><svg spIc="lock"></svg>Sistema</span> }
                  <span class="xs muted">{{ pl(s.fields.length, 'campo') }}</span>
                  <button type="button" class="btn xs icon ghost" aria-label="Subir sección" [disabled]="s.sys || si === 0 || secciones[si - 1].sys" (click)="moverSeccion(si, -1)"><svg spIc="chevU"></svg></button>
                  <button type="button" class="btn xs icon ghost" aria-label="Bajar sección" [disabled]="s.sys || si === secciones.length - 1" (click)="moverSeccion(si, 1)"><svg spIc="chevD"></svg></button>
                  @if (!s.sys) {
                    <button type="button" class="btn xs icon ghost" aria-label="Eliminar sección" (click)="eliminarSeccion(s)"><svg spIc="trash"></svg></button>
                  }
                </div>
                <div class="fsec-b" [attr.data-drop]="s.id" (dragover)="sobre($event, null, s)" (drop)="soltar($event, null, s)">
                  @for (x of s.fields; track x.id) {
                    <div [class]="'ff w-' + x.w" [class.on]="sel() === x.id" [class.off]="!x.on" [attr.draggable]="x.sys ? null : 'true'" [attr.data-ff]="x.id"
                      (click)="seleccionar(x, $event)" (dragstart)="arrastrar($event, x)" (dragover)="sobre($event, x, s)" (drop)="soltar($event, x, s)" (dragend)="finArrastre()">
                      <span class="gh"><svg spIc="grip"></svg></span>
                      <span class="icn" style="width:26px;height:26px;background:var(--brand-50);color:var(--brand-600)"><svg [spIc]="tipo(x.type).i"></svg></span>
                      <div class="grow" style="min-width:0">
                        <div class="fl">{{ x.l || 'Sin etiqueta' }}@if (x.req) {&ngsp;<span style="color:var(--bad)">*</span>}</div>
                        <div class="ft2">{{ detalle(x) }}</div>
                      </div>
                      <span class="ac">
                        @if (!x.sys) {
                          <button type="button" class="btn xs icon ghost" aria-label="Subir" (click)="mover($event, x, -1)"><svg spIc="chevU"></svg></button>
                          <button type="button" class="btn xs icon ghost" aria-label="Bajar" (click)="mover($event, x, 1)"><svg spIc="chevD"></svg></button>
                        }
                        <button type="button" class="btn xs icon ghost" [attr.aria-label]="x.on ? 'Desactivar' : 'Activar'" [title]="x.on ? 'Desactivar campo' : 'Activar campo'" (click)="alternar($event, x)"><svg [spIc]="x.on ? 'eye' : 'ban'"></svg></button>
                      </span>
                      @if (x.sys) { <span class="lock"><svg spIc="lock"></svg></span> }
                    </div>
                  }
                  @if (!s.sys) {
                    <button type="button" class="addf" (click)="menuAgregar($event, s)"><svg spIc="plus"></svg> Agregar campo en esta sección</button>
                  }
                </div>
              </section>
            }
            @if (ed()) {
              <button type="button" class="btn" style="width:100%;border-style:solid" (click)="agregarSeccion()"><svg spIc="plus"></svg>Agregar sección</button>
            }
          </div>
        </div>

        <aside class="fb-r" id="fb-r" [class.closed]="!props()">
          @if (campo(); as x) {
            <div class="pnl-h" style="border-radius:0">
              <h3><svg [spIc]="tipo(x.type).i"></svg>Campo</h3>
              <div class="acts"><button type="button" class="btn ghost xs icon" aria-label="Cerrar propiedades" (click)="deseleccionar()"><svg spIc="x"></svg></button></div>
            </div>
            <div class="prop-sec">
              <h5>General</h5>
              <div class="fld mb12"><label for="pp-l">Etiqueta <span class="req">*</span></label><input class="inp" id="pp-l" maxlength="200" [value]="x.l" [readOnly]="!!x.sys" (input)="etiqueta(x, $event)" /></div>
              <div class="fld mb12">
                <label for="pp-t">Tipo de campo</label>
                <select class="sel" id="pp-t" [disabled]="!!x.sys" (change)="cambiarTipo(x, $event)">
                  @for (t of tipos; track t.k) { <option [value]="t.k" [selected]="x.type === t.k">{{ t.l }}</option> }
                  @if (!conocido(x.type)) { <option [value]="x.type" selected>{{ tipo(x.type).l }}</option> }
                </select>
              </div>
              <div class="fld mb12"><label for="pp-h">Texto de ayuda</label><input class="inp" id="pp-h" maxlength="200" placeholder="Aparece bajo el campo" [value]="x.help ?? ''" [readOnly]="!!x.sys" (input)="ayuda(x, $event)" /></div>
              <div class="fld">
                <label>Ancho en el formulario</label>
                <div class="seg" style="width:100%">
                  @for (a of anchos; track a[0]) {
                    <button type="button" style="flex:1;justify-content:center" [class.on]="x.w === a[0]" [disabled]="!!x.sys" (click)="ancho(x, a[0])">{{ a[1] }}</button>
                  }
                </div>
              </div>
            </div>
            <div class="prop-sec">
              <h5>Comportamiento</h5>
              <label class="row" style="justify-content:space-between;padding:6px 0"><b class="small">Obligatorio</b><span class="tgl"><input type="checkbox" id="pp-r" [checked]="x.req" [disabled]="!!x.sys" (change)="obligatorio(x, $event)" /><span></span></span></label>
              <label class="row" style="justify-content:space-between;padding:6px 0"><b class="small">Activo</b><span class="tgl"><input type="checkbox" id="pp-a" [checked]="x.on" [disabled]="!!x.sys" (change)="activo(x, $event)" /><span></span></span></label>
            </div>
            @if (x.type === 'select' || x.type === 'multi') {
              <div class="prop-sec">
                <h5>Opciones</h5>
                <div class="fld mb12">
                  <label for="pp-src">Origen de las opciones</label>
                  <select class="sel" id="pp-src" [disabled]="!!x.sys" (change)="origen(x, $event)">
                    <option value="">Opciones propias de este campo</option>
                    @for (l of listas(); track l.id) { <option [value]="l.id" [selected]="x.lista === l.id">Lista · {{ l.nombre }}</option> }
                  </select>
                </div>
                @if (x.lista && lista(x.lista); as L) {
                  <div class="small muted mb8">{{ pl(activas(x.lista).length, 'opción activa', 'opciones activas') }}: {{ activas(x.lista).slice(0, 4).join(' · ') }}{{ activas(x.lista).length > 4 ? '…' : '' }}</div>
                  <a class="btn sm" routerLink="/listas" [queryParams]="{ l: x.lista }"><svg spIc="edit"></svg>Editar la lista</a>
                } @else {
                  <div id="pp-opts">
                    @for (o of x.opts ?? []; track $index) {
                      <div class="optrow">
                        <input class="inp sm" maxlength="250" [value]="o" [attr.aria-label]="'Opción ' + ($index + 1)" [readOnly]="!!x.sys" (input)="opcion(x, $index, $event)" />
                        @if (!x.sys) { <button type="button" class="btn xs icon ghost" aria-label="Quitar opción" (click)="quitarOpcion(x, $index)"><svg spIc="x"></svg></button> }
                      </div>
                    }
                  </div>
                  @if (!x.sys) { <div class="row mt8"><button type="button" class="btn sm" (click)="agregarOpcion(x)"><svg spIc="plus"></svg>Agregar opción</button></div> }
                }
                @if (x.type === 'select' && !x.lista && !x.sys) {
                  <label class="row mt12" style="justify-content:space-between;padding:6px 0"><b class="small">Permitir «Otro (escribir)»</b><span class="tgl"><input type="checkbox" id="pp-otro" [checked]="!!x.otro" (change)="otro(x, $event)" /><span></span></span></label>
                }
              </div>
            }
            @if (x.type === 'text' && !x.sys) {
              <div class="prop-sec"><button type="button" class="btn sm" (click)="aLista(x)"><svg spIc="list"></svg>Convertir en lista desplegable</button></div>
            }
            @if (x.type === 'causa') {
              <div class="prop-sec"><h5>Validación</h5><div class="fld"><label for="pp-fmt">Formato</label><input class="inp mono" id="pp-fmt" readonly [value]="formatoCausa" /></div></div>
            }
            @if (x.type === 'number' || x.type === 'money') {
              <div class="prop-sec">
                <h5>Validación</h5>
                <div class="fgrid">
                  <div class="fld c6"><label for="pp-min">Mínimo</label><input class="inp" id="pp-min" placeholder="0" [value]="x.min ?? ''" (input)="limite(x, 'min', $event)" /></div>
                  <div class="fld c6"><label for="pp-max">Máximo</label><input class="inp" id="pp-max" placeholder="—" [value]="x.max ?? ''" (input)="limite(x, 'max', $event)" /></div>
                </div>
              </div>
            }
            <div class="prop-sec">
              <div class="row">
                <button type="button" class="btn sm" [disabled]="!!x.sys" (click)="duplicar(x)"><svg spIc="copy"></svg>Duplicar</button>
                <button type="button" class="btn sm dan" [disabled]="!!x.sys" (click)="eliminar(x)"><svg spIc="trash"></svg>Eliminar</button>
              </div>
            </div>
          } @else {
            <div class="pnl-h" style="border-radius:0"><h3><svg spIc="settings"></svg>Propiedades</h3></div>
            <div class="prop-sec">
              <h5>Formulario</h5>
              <div class="fld mb12"><label for="pf-n">Nombre</label><input class="inp" id="pf-n" maxlength="200" [value]="nombre" [disabled]="!ed()" (input)="renombrar($event)" /></div>
              <div class="fld"><label for="pf-a">Aplica a</label><input class="inp" id="pf-a" readonly [value]="(proceso()?.nombre ?? '') + ' › ' + (grupo()?.nombre ?? '')" /></div>
            </div>
          }
        </aside>
      </div>
    </div>
  `,
})
export class FormulariosPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(AdminApi);
  private readonly dl = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  private readonly menus = inject(Menus);
  private readonly estado = inject(AdminEstado);
  protected readonly cat = inject(CatalogoServicio);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly pl = pl;
  protected readonly tipo = tipo;
  protected readonly tipos = TIPOS_L;
  protected readonly anchos = ANCHOS;
  protected readonly clasif = CLASIF;
  protected readonly formatoCausa = '^\\d{5}-\\d{4}-\\d{5}$';
  protected readonly conocido = (t: string) => !!TIPOS[t];

  protected readonly grupoId = signal<number | null>(recuerdo.grupo);
  protected readonly abierto = signal<Record<string, boolean>>({ ...recuerdo.abierto });
  protected readonly ed = signal<EditorFormulario | null>(null);
  private readonly estados = signal<EstadoFormulario[]>([]);
  /** Hay un borrador (en el servidor o por guardar). */
  protected readonly sucio = signal(false);
  protected readonly ocupado = signal(false);
  protected readonly props = signal(true);
  protected readonly sel = signal<string | null>(null);
  /** Se incrementa con cada cambio del formulario (el lienzo y el panel se vuelven a dibujar). */
  protected readonly rev = signal(0);
  protected secciones: SeccionE[] = [];
  protected nombre = '';

  protected readonly grupo = computed(() => this.cat.grupo(this.grupoId()));
  protected readonly proceso = computed(() => this.cat.procesoDeGrupo(this.grupoId()));
  protected readonly listas = computed(() => this.cat.datos()?.listas ?? []);
  protected readonly campo = computed(() => {
    this.rev();
    return buscar(this.secciones, this.sel())?.fld ?? null;
  });
  protected readonly nCampos = computed(() => {
    this.rev();
    return this.secciones.reduce((a, s) => a + s.fields.length, 0);
  });
  protected readonly nOff = computed(() => {
    this.rev();
    return this.secciones.reduce((a, s) => a + s.fields.filter(x => !x.on).length, 0);
  });

  private tGuardar: ReturnType<typeof setTimeout> | undefined;
  private cola: Promise<void> = Promise.resolve();
  private arrastre: { id?: string; t?: string } | null = null;

  constructor() {
    afterNextRender(() => {
      if (this.el.clientWidth <= 1180) this.props.set(false);
    });
    // desde «Configuración de módulos» llega ?proceso=&grupo=
    effect(() => {
      const g = Number(this.v.ruta().q['grupo']);
      const procesos = this.cat.procesos();
      untracked(() => {
        if (g && this.cat.grupo(g) && g !== this.grupoId()) {
          this.elegir(g);
        } else if (!this.grupoId() && procesos.length) {
          const jur = procesos.find(p => p.id === 'JUR') ?? procesos[0];
          const primero = jur.grupos[0] ?? procesos.flatMap(p => p.grupos)[0];
          if (primero) this.elegir(primero.id);
        } else if (this.grupoId() && !this.ed()) {
          void this.cargar(this.grupoId()!);
        }
      });
    });
    effect(() => {
      this.estado.version();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargarEstados());
      }
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.tGuardar) void this.guardar();
    });
  }

  // ------------------------------------------------------------------ carga y guardado

  private async cargarEstados(): Promise<void> {
    try {
      this.estados.set(await this.api.estadosFormularios());
    } catch {
      // el árbol sigue sin el punto de «cambios sin publicar»
    }
  }

  protected conBorrador(g: number): boolean {
    return g === this.grupoId() ? this.sucio() : !!this.estados().find(e => e.grupoId === g)?.borrador;
  }

  protected desplegar(id: string): void {
    this.abierto.update(a => ({ ...a, [id]: !a[id] }));
    recuerdo.abierto = this.abierto();
  }

  protected async elegir(g: number): Promise<void> {
    const p = this.cat.procesoDeGrupo(g);
    if (p && !this.abierto()[p.id]) {
      this.abierto.update(a => ({ ...a, [p.id]: true }));
      recuerdo.abierto = this.abierto();
    }
    if (g === this.grupoId() && this.ed()) return;
    await this.vaciar();
    this.grupoId.set(g);
    recuerdo.grupo = g;
    await this.cargar(g);
  }

  private async cargar(g: number): Promise<void> {
    try {
      const e = await this.api.editorFormulario(g);
      if (g !== this.grupoId()) return;
      this.ed.set(e);
      this.secciones = aEditor(e.borrador ?? e.publicada);
      this.nombre = e.nombreBorrador ?? e.nombre;
      this.sucio.set(!!e.borrador);
      this.sel.set(null);
      this.rev.update(n => n + 1);
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo abrir el formulario'));
    }
  }

  /** Marca el cambio, vuelve a dibujar y guarda el borrador poco después. */
  private cambio(): void {
    this.sucio.set(true);
    this.rev.update(n => n + 1);
    clearTimeout(this.tGuardar);
    this.tGuardar = setTimeout(() => void this.guardar(), 600);
  }

  private guardar(): Promise<void> {
    clearTimeout(this.tGuardar);
    this.tGuardar = undefined;
    const g = this.grupoId();
    if (g == null) return this.cola;
    const nombre = this.nombre.trim() || this.ed()?.nombre || 'Formulario';
    const def = aDefinicion(this.secciones);
    this.cola = this.cola.then(() => this.api.guardarBorrador(g, nombre, def)).catch(x => {
      this.avisos.error(mensajeError(x, 'No se pudieron guardar los cambios'));
    });
    return this.cola;
  }

  /** Espera a que el borrador quede guardado. */
  private async vaciar(): Promise<void> {
    if (this.tGuardar) await this.guardar();
    else await this.cola;
  }

  // ------------------------------------------------------------------ barra superior

  protected vistaPrevia(): void {
    this.dl.abrir(VistaPreviaFormDlg, { nombre: this.nombre, secciones: this.secciones });
  }

  protected versiones(): void {
    const e = this.ed();
    const g = this.grupoId();
    if (!e || g == null) return;
    this.dl.abrir(VersionesFormDlg, {
      nombre: this.nombre,
      versiones: e.versiones,
      restaurar: async (ver: number) => {
        if (this.sucio()) {
          const ok = await this.dl.confirmar({
            titulo: `Restaurar versión ${ver}`,
            ok: 'Restaurar',
            mensaje: `Los cambios sin publicar se reemplazarán por la versión ${ver}.`,
          });
          if (!ok) return;
        }
        try {
          await this.vaciar();
          await this.api.restaurarVersion(g, ver);
          await this.cargar(g);
          void this.cargarEstados();
          this.avisos.ok(`Versión ${ver} restaurada como borrador`, 'Revise los cambios y publique para aplicarlos');
        } catch (x) {
          this.avisos.error(mensajeError(x, 'No se pudo restaurar la versión'));
        }
      },
    });
  }

  protected async descartar(): Promise<void> {
    const g = this.grupoId();
    if (g == null) return;
    const ok = await this.dl.confirmar({
      titulo: 'Descartar cambios',
      peligro: true,
      ok: 'Descartar',
      mensaje: 'Se perderán los cambios hechos desde la última versión publicada.',
    });
    if (!ok) return;
    this.ocupado.set(true);
    try {
      await this.vaciar();
      await this.api.descartarBorrador(g);
      await this.cargar(g);
      void this.cargarEstados();
      this.avisos.ok('Cambios descartados');
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudieron descartar los cambios'));
    } finally {
      this.ocupado.set(false);
    }
  }

  protected async publicar(): Promise<void> {
    const g = this.grupoId();
    const e = this.ed();
    if (g == null || !e) return;
    const ch = choques(this.secciones);
    if (ch.length) {
      await this.dl.confirmar({
        titulo: 'Campos no permitidos',
        ok: 'Entendido',
        html: `Los campos ${ch.map(x => '«' + esc(x.l) + '»').join(', ')} repiten la jerarquía oficial del catálogo V2 (proceso, grupo, subproceso o categoría). Esa clasificación se registra con las listas oficiales; renombre o elimine estos campos antes de publicar.`,
      });
      return;
    }
    const off = this.secciones.filter(s => !s.sys).reduce((a, s) => a + s.fields.filter(x => !x.on).length, 0);
    const ok = await this.dl.confirmar({
      titulo: `Publicar versión ${e.version + 1}`,
      ok: 'Publicar',
      html: `La nueva versión de <b>${esc(this.nombre)}</b> se aplicará a los expedientes nuevos y a las ediciones desde este momento.`
        + (off ? ` Hay <b>${off}</b> campo${off > 1 ? 's' : ''} desactivado${off > 1 ? 's' : ''}: se ocultan pero sus datos se conservan.` : ''),
    });
    if (!ok) return;
    this.ocupado.set(true);
    try {
      await this.vaciar();
      const r = await this.api.publicarFormulario(g);
      await this.cat.cargar(true);
      await this.cargar(g);
      void this.cargarEstados();
      this.avisos.ok(`Versión ${r.version} publicada`, this.nombre);
      this.estado.cambio();
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo publicar el formulario'));
    } finally {
      this.ocupado.set(false);
    }
  }

  protected renombrar(e: Event): void {
    this.nombre = (e.target as HTMLInputElement).value;
    this.cambio();
  }

  // ------------------------------------------------------------------ lienzo

  protected detalle(x: CampoE): string {
    const L = x.lista ? this.lista(x.lista) : undefined;
    const otro = x.lista ? !!L?.permiteOtro : !!x.otro;
    return tipo(x.type).l
      + (L ? ' · lista «' + L.nombre + '»' : x.opts && ['select', 'multi'].includes(x.type) ? ' · ' + x.opts.length + ' opc.' : '')
      + (otro && ['select', 'multi'].includes(x.type) ? ' · admite «Otro»' : '')
      + (x.sys ? ' · sistema' : '');
  }

  protected lista(id: string) {
    return this.listas().find(l => l.id === id);
  }

  protected activas(id: string): string[] {
    return this.cat.lista(id);
  }

  protected seleccionar(x: CampoE, e: Event): void {
    if ((e.target as HTMLElement).closest('.ac')) return;
    this.sel.set(x.id);
    this.props.set(true);
  }

  protected deseleccionar(): void {
    this.sel.set(null);
    if (this.el.clientWidth <= 1180) this.props.set(false);
  }

  protected tituloSeccion(s: SeccionE, e: Event): void {
    s.t = (e.target as HTMLInputElement).value;
    this.cambio();
  }

  protected moverSeccion(i: number, d: -1 | 1): void {
    const j = i + d;
    if (j < 0 || j >= this.secciones.length || this.secciones[i].sys || this.secciones[j].sys) return;
    [this.secciones[i], this.secciones[j]] = [this.secciones[j], this.secciones[i]];
    this.cambio();
  }

  protected async eliminarSeccion(s: SeccionE): Promise<void> {
    const ok = await this.dl.confirmar({
      titulo: 'Eliminar sección',
      peligro: true,
      ok: 'Eliminar',
      html: `Se eliminará la sección «${esc(s.t)}» con ${pl(s.fields.length, 'campo')}.`,
    });
    if (!ok) return;
    this.secciones.splice(this.secciones.indexOf(s), 1);
    if (!buscar(this.secciones, this.sel())) this.sel.set(null);
    this.cambio();
  }

  protected agregarSeccion(): void {
    this.secciones.push({ id: nuevoId('s'), t: 'Nueva sección', fields: [] });
    this.cambio();
    setTimeout(() => {
      const i = [...this.el.querySelectorAll<HTMLInputElement>('.fsec-h input:not([readonly])')].pop();
      i?.focus();
      i?.select();
    }, 30);
  }

  private nuevoCampo(t: string): CampoE {
    return { id: nuevoId('f'), clave: nuevaClave(), l: 'Nuevo campo', type: t, req: false, on: true, w: 'half', opts: ['select', 'multi'].includes(t) ? ['Opción 1', 'Opción 2'] : undefined };
  }

  /** Agrega un campo en la sección indicada, o en la del campo elegido, o en la primera sección propia. */
  protected agregar(s: SeccionE | null, t: string): void {
    if (!this.ed()) return;
    const actual = buscar(this.secciones, this.sel())?.s;
    let sec = s ?? (actual && !actual.sys ? actual : this.secciones.find(x => !x.sys));
    if (!sec) {
      sec = { id: nuevoId('s'), t: 'Datos específicos del proceso', fields: [] };
      this.secciones.push(sec);
    }
    const f = this.nuevoCampo(t);
    sec.fields.push(f);
    this.sel.set(f.id);
    this.props.set(true);
    this.cambio();
    setTimeout(() => {
      const i = this.el.querySelector<HTMLInputElement>('#pp-l');
      i?.focus();
      i?.select();
      this.el.querySelector(`[data-ff="${f.id}"]`)?.scrollIntoView({ block: 'nearest' });
    }, 30);
  }

  protected menuAgregar(e: Event, s: SeccionE): void {
    this.menus.abrir(e.currentTarget as HTMLElement, TIPOS_L.map(t => ({ texto: t.l, icono: t.i, accion: () => this.agregar(s, t.k) })), { ancho: 230 });
  }

  protected mover(e: Event, x: CampoE, d: -1 | 1): void {
    e.stopPropagation();
    const r = buscar(this.secciones, x.id);
    if (!r) return;
    const j = r.i + d;
    if (j < 0 || j >= r.s.fields.length) return;
    [r.s.fields[r.i], r.s.fields[j]] = [r.s.fields[j], r.s.fields[r.i]];
    this.cambio();
  }

  protected alternar(e: Event, x: CampoE): void {
    e.stopPropagation();
    if (x.sys) {
      this.avisos.mostrar('Campo del sistema', 'info', 'No puede desactivarse');
      return;
    }
    x.on = !x.on;
    this.cambio();
  }

  // ------------------------------------------------------------------ arrastrar y soltar

  protected arrastrar(e: DragEvent, x: CampoE): void {
    if (x.sys) {
      e.preventDefault();
      return;
    }
    this.arrastre = { id: x.id };
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', x.id);
    }
  }

  protected arrastrarTipo(e: DragEvent, t: string): void {
    this.arrastre = { t };
    e.dataTransfer?.setData('text/plain', t);
  }

  protected sobre(e: DragEvent, x: CampoE | null, s: SeccionE): void {
    if (!this.arrastre || s.sys) return;
    e.preventDefault();
    e.stopPropagation();
    this.limpiarMarcas();
    (e.currentTarget as HTMLElement).classList.add('drag-over');
  }

  protected soltar(e: DragEvent, x: CampoE | null, s: SeccionE): void {
    const a = this.arrastre;
    if (!a || s.sys) return;
    e.preventDefault();
    e.stopPropagation();
    this.finArrastre();
    let f: CampoE;
    if (a.id) {
      const r = buscar(this.secciones, a.id);
      if (!r || (x && x.id === a.id)) return;
      f = r.fld;
      r.s.fields.splice(r.i, 1);
    } else {
      f = this.nuevoCampo(a.t!);
    }
    const t = x ? buscar(this.secciones, x.id) : null;
    if (t) t.s.fields.splice(t.i, 0, f);
    else s.fields.push(f);
    this.sel.set(f.id);
    this.cambio();
  }

  protected finArrastre(): void {
    this.arrastre = null;
    this.limpiarMarcas();
  }

  private limpiarMarcas(): void {
    this.el.querySelectorAll('.drag-over').forEach(n => n.classList.remove('drag-over'));
  }

  // ------------------------------------------------------------------ propiedades del campo

  protected etiqueta(x: CampoE, e: Event): void {
    x.l = (e.target as HTMLInputElement).value;
    this.cambio();
  }

  protected cambiarTipo(x: CampoE, e: Event): void {
    x.type = (e.target as HTMLSelectElement).value;
    if (['select', 'multi'].includes(x.type) && !x.opts && !x.lista) x.opts = ['Opción 1', 'Opción 2'];
    this.cambio();
  }

  protected ayuda(x: CampoE, e: Event): void {
    x.help = (e.target as HTMLInputElement).value;
    this.cambio();
  }

  protected ancho(x: CampoE, w: Ancho): void {
    x.w = w;
    this.cambio();
  }

  protected obligatorio(x: CampoE, e: Event): void {
    x.req = (e.target as HTMLInputElement).checked;
    this.cambio();
  }

  protected activo(x: CampoE, e: Event): void {
    x.on = (e.target as HTMLInputElement).checked;
    this.cambio();
  }

  protected origen(x: CampoE, e: Event): void {
    x.lista = (e.target as HTMLSelectElement).value || undefined;
    if (x.lista) x.otro = !!this.lista(x.lista)?.permiteOtro;
    if (!x.lista && !x.opts) x.opts = ['Opción 1', 'Opción 2'];
    this.cambio();
  }

  protected opcion(x: CampoE, i: number, e: Event): void {
    (x.opts ??= [])[i] = (e.target as HTMLInputElement).value;
    this.cambio();
  }

  protected agregarOpcion(x: CampoE): void {
    (x.opts ??= []).push('Opción ' + (x.opts.length + 1));
    this.cambio();
  }

  protected quitarOpcion(x: CampoE, i: number): void {
    x.opts?.splice(i, 1);
    this.cambio();
  }

  protected otro(x: CampoE, e: Event): void {
    x.otro = (e.target as HTMLInputElement).checked;
    this.cambio();
  }

  protected limite(x: CampoE, k: 'min' | 'max', e: Event): void {
    x[k] = (e.target as HTMLInputElement).value;
    this.cambio();
  }

  protected aLista(x: CampoE): void {
    const L = listaSugerida(this.listas(), x.l);
    x.type = 'select';
    x.otro = true;
    if (L) {
      x.lista = L.id;
      x.otro = L.permiteOtro;
    } else {
      x.opts ??= ['Opción 1', 'Opción 2'];
    }
    this.cambio();
    this.avisos.ok('Campo convertido en lista', L ? 'Usa la lista «' + L.nombre + '»' : 'Elija el origen de las opciones');
  }

  protected duplicar(x: CampoE): void {
    const r = buscar(this.secciones, x.id);
    if (!r || x.sys) return;
    const c: CampoE = { ...x, id: nuevoId('f'), clave: nuevaClave(), l: x.l + ' (copia)', sys: false, opts: x.opts ? [...x.opts] : undefined, orig: undefined };
    r.s.fields.splice(r.i + 1, 0, c);
    this.sel.set(c.id);
    this.cambio();
  }

  protected async eliminar(x: CampoE): Promise<void> {
    const ok = await this.dl.confirmar({
      titulo: 'Eliminar campo',
      peligro: true,
      ok: 'Eliminar',
      html: `Se eliminará «${esc(x.l)}» del formulario. Los datos ya registrados en expedientes se conservan; si prefiere ocultarlo, desactívelo.`,
    });
    if (!ok) return;
    const r = buscar(this.secciones, x.id);
    if (!r) return;
    r.s.fields.splice(r.i, 1);
    this.sel.set(null);
    this.cambio();
    this.avisos.ok('Campo eliminado');
  }
}
