import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { ExternosApi } from '../../nucleo/api/externos.api';
import { mensajeError } from '../../nucleo/api/http';
import { ExternoDto, ItemPorVincular, PorVincular, TramiteFila } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { fd, pl, rel } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { DialogoRef, Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador } from '../../nucleo/ui/presentacion';
import { Solo } from '../../nucleo/ui/solo';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { Sesion } from '../../nucleo/sesion/sesion';
import { ModeloAsistente, PASOS, estadoInicial } from './modelo';
import { PasoDatos, PasoDocs, PasoOrigen, PasoPartes, PasoPlazos, candidato, responsablesDe } from './pasos';
import { DatosEditar, EditarPaso, PasoRevision } from './revision';
import { VincularExpediente } from './vincular-expediente';

const FILTROS_V: ('Todos' | 'sissol' | 'Externos')[] = ['Todos', 'sissol', 'Externos'];
const POR_PAGINA_V = 10;

/**
 * Crear o vincular expediente: primero se elige qué hacer; «Crear expediente nuevo» es un asistente de 6 pasos y «Vincular a un
 * expediente existente» un buscador único de trámites sissol y documentos externos pendientes. Lo llenado se conserva mientras
 * la ventana siga abierta; se empieza de cero al entrar desde una bandeja o un enlace (?sis, ?correo, ?manual, ?modo) y al terminar.
 */
@Component({
  selector: 'sp-asistente',
  imports: [Icono, Solo, Paginador, WinCtl, PasoOrigen, PasoDatos, PasoPartes, PasoPlazos, PasoDocs, PasoRevision],
  hostDirectives: [VentanaHost],
  host: { class: 'page wnv wzs' },
  template: `
    @let w = m.w();
    <div class="ph">
      <div>
        @if (!w.modo) { <div class="eyebrow">Expedientes jurídicos</div> }
        <h1>{{ titulo() }}</h1>
        @if (!w.modo) { <div class="sub">Elija si crea un expediente nuevo o vincula un trámite a un expediente que ya existe.</div> }
      </div>
      <span spWinCtl></span>
    </div>
    <div id="wz-root">
      @if (!w.modo) {
        <section class="pnl wz-fill">
          <div class="pnl-b" style="padding:16px">
            <div class="grid g2" style="gap:12px">
              <button type="button" class="opt" [class.on]="w.pre === 'crear'" [attr.aria-pressed]="w.pre === 'crear'" (click)="m.cambiar({ pre: 'crear' })">
                <span class="rd"></span><span><h4 class="row gap4"><svg spIc="plus"></svg>Crear expediente nuevo</h4></span></button>
              <button type="button" class="opt" [class.on]="w.pre === 'vincular'" [attr.aria-pressed]="w.pre === 'vincular'" (click)="m.cambiar({ pre: 'vincular' })">
                <span class="rd"></span><span><h4 class="row gap4"><svg spIc="link"></svg>Vincular a un expediente existente</h4></span></button>
            </div>
          </div>
          <div class="pnl-f"><span class="sp"></span><button type="button" class="btn" (click)="modoOk()">Siguiente<svg spIc="arrowR"></svg></button></div>
        </section>
      } @else if (w.modo === 'vincular') {
        <section class="pnl wz-fill">
          <div id="wz-vtabs">
            <div class="tabs" style="padding:0 8px">
              @for (f of filtrosV; track f) {
                <button type="button" class="tab" [class.on]="w.vf === f" (click)="m.cambiar({ vf: f, vpg: 1 })">{{ f }}<span class="n">{{ vres()?.conteos?.[f] ?? 0 }}</span></button>
              }
            </div>
          </div>
          <div class="toolbar">
            <div class="inp-ic" style="flex:1 1 auto;width:auto">
              <svg spIc="search"></svg>
              <input class="inp mono" id="wz-vq" spSolo="ref" [value]="w.vq" placeholder="Nº de trámite (sissol) o Nº de oficio (externo)…" autocomplete="off"
                     aria-label="Buscar por Nº de trámite o Nº de oficio" (input)="buscarV($any($event.target).value)" (keydown.enter)="enterV($event)" />
            </div>
          </div>
          <div id="wz-vres" (keydown.enter)="enterFila($event)">
            @if (filasV().length) {
              <div class="tbl-wrap">
                <table class="tbl compact dash-tbl">
                  <colgroup><col style="width:92px" /><col style="width:210px" /><col /><col class="c-rec hide-sm" /></colgroup>
                  <thead><tr><th>Origen</th><th>Nº de trámite / oficio</th><th>Asunto</th><th class="hide-sm">Fecha de recepción</th></tr></thead>
                  <tbody>
                    @for (it of filasV(); track $index) {
                      <tr class="wz-vrow" tabindex="0" [class.sel]="selV() === clave(it)" title="Doble clic para vincularlo a un expediente"
                          [attr.data-i]="$index" (click)="selV.set(clave(it))" (dblclick)="vincular(it)">
                        @if (it.tramite; as x) {
                          <td><span class="bdg info nodot">SISSOL</span></td>
                          <td><div class="mono b" style="color:var(--brand-700)">{{ x.numeroTramite }}</div></td>
                          <td><div class="ellipsis" [title]="x.asunto || ''">{{ x.asunto }}</div><div class="sub2 ellipsis">{{ x.solicitante || '' }} · {{ pl(x.numAdjuntos, 'adjunto') }}</div></td>
                          <td class="nowrap hide-sm">{{ rel(x.fechaIngreso) }}<div class="sub2">{{ hora(x.fechaIngreso) }}</div></td>
                        } @else if (it.externo; as c) {
                          <td><span class="bdg neu nodot">EXTERNO</span></td>
                          <td><div class="mono b" style="color:var(--brand-700);overflow-wrap:anywhere">{{ c.numOficio || 'Sin Nº de oficio' }}</div></td>
                          <td><div class="ellipsis" [title]="c.asunto">{{ c.asunto }}</div><div class="sub2 ellipsis">{{ c.remitente }} · {{ pl(c.adjuntos.length, 'adjunto') }}</div></td>
                          <td class="nowrap hide-sm">{{ rel(c.fechaRecepcion) }}<div class="sub2">{{ hora(c.fechaRecepcion) }}</div></td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @for (x of vres()?.otros ?? []; track x.emtrId) { <div class="small muted" style="padding:10px 16px">{{ textoOtro(x) }}</div> }
              <sp-paginador [pagina]="w.vpg" [tamano]="porPaginaV" [total]="vres()?.pagina?.total ?? 0" que="trámites" singular="trámite"
                            (cambiar)="m.cambiar({ vpg: $event })" (actualizar)="cargarV()" />
            } @else if (vres()) {
              @for (x of vres()!.otros; track x.emtrId) { <div class="small muted" style="padding:10px 16px">{{ textoOtro(x) }}</div> }
              @if (!vres()!.otros.length) {
                <div class="small muted" style="padding:14px 16px">@if (w.vq.trim()) { Nada coincide con «{{ w.vq }}». } @else { No hay trámites pendientes de vincular. }</div>
              }
            }
          </div>
          <div class="pnl-f"><button type="button" class="btn" (click)="inicio()"><svg spIc="arrowL"></svg>Atrás</button></div>
        </section>
      } @else {
        @let st = pasos[w.step][0];
        @let ultimo = w.step === pasos.length - 1;
        <div class="grid wz-grid" style="grid-template-columns:minmax(0,1fr);align-items:start">
          <section class="pnl wz-main">
            <div class="pnl-h"><h3>Paso {{ w.step + 1 }} de {{ pasos.length }} · {{ pasos[w.step][1] }}</h3>
              <span class="wz-cod">Código provisional: <b class="mono">{{ w.mod ? m.codigo() || '—' : '—' }}</b></span></div>
            @switch (st) {
              @case ('origen') { <div class="pnl-b wz-p-origen" spPasoOrigen [m]="m"></div> }
              @case ('datos') { <div class="pnl-b wz-p-datos" spPasoDatos [m]="m"></div> }
              @case ('partes') { <div class="pnl-b wz-p-partes" spPasoPartes [m]="m"></div> }
              @case ('plazos') { <div class="pnl-b wz-p-plazos" spPasoPlazos [m]="m"></div> }
              @case ('docs') { <div class="pnl-b wz-p-docs" spPasoDocs [m]="m"></div> }
              @case ('revision') { <div class="pnl-b wz-p-revision" spPasoRevision [m]="m" (editar)="editar($event)"></div> }
            }
            <div class="pnl-f">
              <button type="button" class="btn" (click)="atras()"><svg spIc="arrowL"></svg>Atrás</button>
              <span class="sp"></span>
              @if (ultimo) {
                @if (!m.faltan().length) { <span class="wz-listo">Se asignará el código <b class="mono">{{ m.codigo() }}</b></span> }
                <button type="button" class="btn" id="wz-save" [disabled]="guardando()" (click)="crear()">
                  @if (guardando()) { <span class="spin"></span> } @else { <svg spIc="check"></svg> }Crear expediente</button>
              } @else {
                <button type="button" class="btn" [disabled]="w.step === 0 && !m.paso1Ok()" (click)="siguiente()">Siguiente<svg spIc="arrowR"></svg></button>
              }
            </div>
          </section>
        </div>
      }
    </div>
  `,
})
export class Asistente {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly sissol = inject(SissolApi);
  private readonly externos = inject(ExternosApi);
  private readonly dialogos = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  private readonly cont = inject(Contadores);
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly m = new ModeloAsistente(this.cat, this.dialogos, this.sissol, this.externos);
  protected readonly pasos = PASOS;
  protected readonly filtrosV = FILTROS_V;
  protected readonly porPaginaV = POR_PAGINA_V;
  protected readonly guardando = signal(false);
  protected readonly vres = signal<PorVincular | null>(null);
  protected readonly selV = signal<string | null>(null);
  protected readonly filasV = computed(() => this.vres()?.pagina.contenido ?? []);
  protected readonly titulo = computed(() => {
    const md = this.m.w().modo;
    return md === 'crear' ? 'Crear expediente nuevo' : md === 'vincular' ? 'Vincular a un expediente existente' : 'Crear o vincular expediente';
  });
  /** Ventana «Editar» abierta (una sola a la vez). */
  private editarRef: DialogoRef<DatosEditar, boolean> | null = null;
  private tq: ReturnType<typeof setTimeout> | undefined;
  protected readonly pl = pl;
  protected readonly rel = rel;

  constructor() {
    void this.cat.cargar();
    this.m.w.set(estadoInicial({ resp: this.respPorDefecto() }));
    inject(DestroyRef).onDestroy(() => this.soltarEditar());

    effect(() => this.v.titulo.set(this.titulo()));
    // entrar desde una bandeja o un enlace: ?sis=emtrId · ?correo=COR-… · ?manual · ?modo=crear|vincular
    effect(() => {
      const q = this.v.ruta().q;
      if (q['sis'] || q['correo'] || q['manual'] != null || q['modo']) {
        untracked(() => {
          void this.entrar(q);
          this.vs.actualizarHref(this.v, {});
        });
      }
    });
    // el responsable por defecto, cuando llega el catálogo
    effect(() => {
      const r = this.respPorDefecto();
      untracked(() => {
        if (!this.m.w().resp && r) {
          this.m.cambiar({ resp: r });
        }
      });
    });
    // código provisional del proceso elegido
    const proceso = computed(() => this.m.w().mod);
    effect(() => {
      const p = proceso();
      untracked(() => {
        this.m.codigo.set('');
        if (p) {
          this.api.codigoProvisional(p).then(c => this.m.w().mod === p && this.m.codigo.set(c), () => undefined);
        }
      });
    });
    // adjuntos del trámite sissol elegido
    const sis = computed(() => this.m.w().sis?.emtrId);
    effect(() => {
      if (sis()) {
        untracked(() => this.m.cargarAdjuntos());
      }
    });
    // «Vincular»: la lista se vuelve a leer al cambiar de pestaña o de página, y cuando cambian los pendientes
    const consultaV = computed(() => {
      const w = this.m.w();
      return w.modo === 'vincular' ? `${w.vf}|${w.vpg}` : '';
    });
    effect(() => {
      const c = consultaV();
      this.cont.pendientes();
      if (c && this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargarV());
      }
    });
  }

  /** Quien entra, si es del equipo jurídico; si no, el primero con cargo asignado. */
  private respPorDefecto(): number | null {
    const l = responsablesDe(this.cat).filter(r => r.id);
    const yo = this.sesion.perfil()?.id;
    return l.find(r => r.id === yo)?.id ?? l[0]?.id ?? null;
  }

  private async entrar(q: Record<string, string>): Promise<void> {
    let sis: TramiteFila | null = null;
    let correo: ExternoDto | null = null;
    try {
      if (q['sis']) {
        const f = await this.sissol.ficha(+q['sis']);
        sis = candidato(f.tramite) ? f.tramite : null;
        if (!sis) {
          this.avisos.mostrar('El trámite ya no está pendiente', 'warn', f.tramite.expedientes[0] ? `Está vinculado a ${f.tramite.expedientes[0]}.` : 'Elija otro trámite.');
        }
      } else if (q['correo']) {
        const c = await this.externos.detalle(q['correo']);
        correo = c.estado === 'SIN_VINCULAR' ? c : null;
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer el origen'));
    }
    this.soltarEditar();
    this.m.ofiDuplicado.set(null);
    this.m.w.set(estadoInicial({ sis, correo, manual: q['manual'] != null && !q['sis'] && !q['correo'], modo: q['modo'], resp: this.respPorDefecto() }));
  }

  // ------------------------------------------------------------------ navegación entre pasos

  protected modoOk(): void {
    const w = this.m.w();
    this.m.cambiar({ modo: w.pre, err: {} });
  }

  protected inicio(): void {
    const w = this.m.w();
    this.m.cambiar({ pre: w.modo || 'crear', modo: '', step: 0, err: {} });
  }

  protected atras(): void {
    const w = this.m.w();
    if (w.modo === 'crear' && w.step > 0) {
      this.m.cambiar({ step: w.step - 1, err: {} });
    } else {
      this.inicio();
    }
  }

  protected siguiente(): void {
    const w = this.m.w();
    if (!this.m.validar(w.step)) {
      afterNextRender(() => this.el.querySelector('#wz-root .fld.invalid, #wz-root .bad')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), { injector: this.injector });
      return;
    }
    this.m.cambiar({ step: w.step + 1, max: Math.max(w.max, w.step + 1), err: {} });
  }

  /** Paso 6: «Editar» (y los enlaces de «Faltan datos») abren los campos de ese paso en una ventana encima de la revisión. */
  protected editar(i: number): void {
    if (i < 0 || i >= PASOS.length - 1) {
      return;
    }
    if (this.editarRef) {
      this.editarRef.min.set(false);
      return;
    }
    const d = this.dialogos.abrir<boolean, DatosEditar>(EditarPaso, { m: this.m, paso: i }, { fija: true, pestana: 'Editar · ' + PASOS[i][1], icono: 'edit' });
    this.editarRef = d;
    void d.resultado.then(() => {
      if (this.editarRef === d) {
        this.editarRef = null;
      }
    });
  }

  /** La ventana «Editar» de un asistente que ya no sigue (creado, cancelado o empezado de nuevo): se quita sin más. */
  private soltarEditar(): void {
    const d = this.editarRef;
    this.editarRef = null;
    if (d) {
      d.antesDeCerrar = null;
      d.cerrar();
    }
  }

  protected async crear(): Promise<void> {
    // una ventana «Editar» minimizada: primero se termina (o se cierra) esa edición
    if (this.editarRef) {
      this.editarRef.min.set(false);
      this.avisos.mostrar('Termine la edición abierta', 'warn', 'Pulse «Actualizar cambios» o cierre la ventana «Editar».');
      return;
    }
    const falta = this.m.faltan();
    if (falta.length) {
      this.avisos.mostrar('Complete los datos obligatorios', 'warn', falta[0][1]);
      return;
    }
    this.guardando.set(true);
    try {
      const w = this.m.w();
      const r = await this.api.crear(this.m.solicitud(), w.stg.map(a => a.file));
      this.avisos.ok('Expediente creado', `${r.codigo} · ${this.cat.usuario(w.resp)?.nombre ?? ''}`);
      this.cont.refrescar();
      this.terminar();
      void this.router.navigate(['/expediente', r.codigo]);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo crear el expediente'));
    } finally {
      this.guardando.set(false);
    }
  }

  /** Terminado (creado o vinculado): el asistente vuelve a empezar de cero. */
  private terminar(): void {
    this.soltarEditar();
    this.m.ofiDuplicado.set(null);
    this.m.w.set(estadoInicial({ resp: this.respPorDefecto() }));
    this.vres.set(null);
  }

  // ------------------------------------------------------------------ vincular a un expediente existente

  async cargarV(): Promise<void> {
    const w = this.m.w();
    try {
      const r = await this.api.porVincular(w.vf, w.vq, w.vpg, POR_PAGINA_V);
      if (this.m.w().vq !== w.vq) {
        return;
      }
      this.vres.set(r);
      if (r.pagina.pagina !== w.vpg && r.pagina.total) {
        this.m.cambiar({ vpg: r.pagina.pagina });
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer la lista de pendientes'));
    }
  }

  protected buscarV(v: string): void {
    this.m.cambiar({ vq: v, vpg: 1 });
    clearTimeout(this.tq);
    this.tq = setTimeout(() => void this.cargarV(), 200);
  }

  /** Enter en el buscador con una sola fila: abre la ventana para vincularla. */
  protected enterV(e: Event): void {
    const l = this.filasV();
    if (l.length === 1) {
      e.preventDefault();
      this.vincular(l[0]);
    }
  }

  protected enterFila(e: Event): void {
    const tr = (e.target as HTMLElement).closest?.('tr.wz-vrow') as HTMLElement | null;
    const it = tr ? this.filasV()[+(tr.dataset['i'] ?? -1)] : null;
    if (it) {
      e.preventDefault();
      this.vincular(it);
    }
  }

  protected clave(it: ItemPorVincular): string {
    return it.tramite ? 's' + it.tramite.emtrId : 'e' + it.externo?.codigo;
  }

  protected hora(s?: string | null): string {
    return s && s.length > 15 ? s.slice(11, 16) : '';
  }

  protected textoOtro(x: TramiteFila): string {
    return x.vinculacion === 'Vinculado' && x.expedientes.length
      ? `El trámite ${x.numeroTramite} ya está vinculado a ${x.expedientes.join(', ')}.`
      : `El trámite ${x.numeroTramite} está descartado (${x.motivo || x.vinculacion}).`;
  }

  /** Doble clic (o Enter) en un trámite o documento pendiente: buscador único de expedientes → tipo de relación → listo. */
  protected vincular(it: ItemPorVincular): void {
    getSelection()?.removeAllRanges();
    const t = it.tramite;
    const c = it.externo;
    const d = this.dialogos.abrir<string>(VincularExpediente, t ? { tramite: t, sel: t.sugerido ?? null } : { externo: c }, {
      pestana: 'Vincular · ' + (t?.numeroTramite ?? c?.numOficio ?? ''), icono: 'link',
    });
    void d.resultado.then(cod => {
      if (cod) {
        this.terminar();
        void this.router.navigate(['/expediente', cod], { queryParams: { tab: t ? 'sis' : 'docs' } });
      }
    });
  }

  protected readonly fd = fd;
}
