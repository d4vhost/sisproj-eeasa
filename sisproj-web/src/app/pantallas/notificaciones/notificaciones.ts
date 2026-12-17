import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { CorreoAviso, Notificacion, Pagina, Preferencias } from '../../nucleo/api/modelos';
import { Contadores, NotificacionesApi } from '../../nucleo/api/notificaciones.api';
import { fd, hora, rel } from '../../nucleo/formato/formato';
import { Sesion } from '../../nucleo/sesion/sesion';
import { Avisos } from '../../nucleo/ui/avisos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador, Vacio } from '../../nucleo/ui/presentacion';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { PnlCtl, WinCtl } from '../../nucleo/ventanas/win-ctl';
import { DIAS_AVISO } from '../agenda/tipos';
import { CorreoVista } from '../comunes/correo-vista';

/** Máximo 10 notificaciones por página. */
const POR_PAGINA = 10;
const TIPOS: Record<string, string> = {
  sis: 'Bandeja sissol', ext: 'Bandeja externa', venc: 'Vencimiento', hoy: 'Vencimiento', rec: 'Recordatorio', act: 'Actividad',
  doc: 'Documento', asig: 'Asignación', pend: 'Pendientes', sys: 'Sistema',
};

interface DefAviso {
  k: string;
  n: string;
  /** Regla general (Administración › Configuración de alertas): parámetro que la activa; aquí no se apaga. */
  regla?: string;
}
const AVISOS: DefAviso[] = [
  { k: 'rec', n: 'Recordatorio antes del vencimiento' },
  { k: 'hoy', n: 'Actividad que vence hoy', regla: 'alertas.regla_vence_hoy' },
  { k: 'venc', n: 'Actividad vencida sin cumplimiento', regla: 'alertas.regla_vencida' },
  { k: 'sis', n: 'Nuevo trámite en la Bandeja sissol' },
  { k: 'ext', n: 'Nuevo documento en la Bandeja externa' },
  { k: 'pend', n: 'Trámites y documentos sin vincular' },
  { k: 'asig', n: 'Expediente asignado' },
  { k: 'doc', n: 'Documento incorporado a su expediente' },
];
const DE_ACTIVIDAD = ['rec', 'hoy', 'venc'];
const correoOk = (s?: string | null) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((s ?? '').trim());

/**
 * General › Notificaciones: una ventana con dos pestañas. «Todas»: el registro de lo que pasó (solo consulta, 10 por página, lo no
 * leído en negrilla). «Preferencias»: qué avisos llegan también por correo y a qué correos, los días de aviso que se marcan solos
 * al programar, y la vista previa del correo de cada aviso (clic en la fila). Se guarda al cambiar cada opción.
 */
@Component({
  selector: 'sp-notificaciones',
  imports: [CorreoVista, Icono, Paginador, PnlCtl, Vacio, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page nt-page' },
  template: `
    <div class="ph">
      <div>
        <h1>Notificaciones</h1>
        <div class="sub">Registro de lo ocurrido en el SISPROJ: recordatorios, vencimientos, asignaciones y novedades de las bandejas.</div>
      </div>
      <span spWinCtl></span>
    </div>
    <section class="pnl nt-pnl">
      <div class="tabs" style="padding:0 8px" role="tablist">
        <button type="button" class="tab" [class.on]="tab() === 'todas'" (click)="tab.set('todas')">Todas</button>
        <button type="button" class="tab" [class.on]="tab() === 'pref'" (click)="tab.set('pref')">Preferencias</button>
      </div>
      @if (tab() === 'todas') {
        <div class="nt-area nt-todas">
          @if (lista()?.contenido?.length) {
            <div class="tbl-wrap">
              <table class="tbl compact nt-tbl">
                <colgroup><col style="width:140px" /><col style="width:30%" /><col style="width:150px" /><col /><col style="width:110px" /></colgroup>
                <thead><tr><th>Tipo</th><th>Notificación</th><th>Referencia</th><th>Detalle</th><th>Recibido</th></tr></thead>
                <tbody>
                  @for (n of lista()!.contenido; track n.id) {
                    <tr [class.nt-un]="!n.leida">
                      <td class="nowrap">{{ tipo(n) }}</td>
                      <td><div class="row" style="flex-wrap:nowrap;gap:8px">@if (!n.leida) {<i class="nt-dot" title="No leída"></i>}<span [class.b]="!n.leida">{{ n.titulo }}</span></div></td>
                      <td class="nowrap">
                        @if (n.refTexto) {
                          <div [class]="esCodigo(n.refTexto) ? 'mono b' : 'small b'" [style.color]="esExpediente(n.refTexto) ? 'var(--brand-700)' : null">{{ n.refTexto }}</div>
                          @if (n.refSub) { <div class="sub2">{{ n.refSub }}</div> }
                        } @else {
                          <div class="small b">—</div>
                        }
                      </td>
                      <td class="small muted"><div class="clamp2">{{ n.detalle }}</div></td>
                      <td class="nowrap">{{ rel(n.fechaHora) }}<div class="sub2">{{ hora(n.fechaHora) }}</div></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="lista()!.total" que="notificaciones" singular="notificación" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
          } @else if (lista()) {
            <sp-vacio icono="bell" titulo="No hay notificaciones" />
          }
        </div>
      } @else {
        <div class="nt-area np-area">
          @if (pref(); as P) {
            <div class="np-grid" id="np-grid">
              <div class="np-izq">
                <section class="pnl np-avisos">
                  <div class="pnl-h"><h3><svg spIc="bell"></svg>Avisos</h3><span spPnlCtl></span></div>
                  <div class="tbl-wrap">
                    <table class="tbl compact np-tbl">
                      <colgroup><col style="width:42%" /><col /><col style="width:150px" /></colgroup>
                      <thead><tr><th>Aviso</th><th>Cuándo llega</th><th>Por correo</th></tr></thead>
                      <tbody>
                        @for (x of avisos; track x.k) {
                          <tr [class.sel]="x.k === ver()" title="Ver el correo de este aviso" (click)="verAviso(x.k, $event)">
                            <td class="b">{{ x.n }}</td>
                            <td class="small muted">{{ cuando(x) }}</td>
                            <td class="nowrap">
                              @if (x.regla) {
                                <div class="row" style="flex-wrap:nowrap;gap:8px">
                                  <label class="tgl" title="Regla general de Asesoría Jurídica: la define el administrador">
                                    <input type="checkbox" disabled [checked]="porCorreo(x)" [attr.aria-label]="'Por correo: ' + x.n + ' (regla general)'" /><span></span>
                                  </label>
                                  <span class="xs muted">{{ porCorreo(x) ? 'Obligatorio' : 'Desactivado' }}</span>
                                </div>
                              } @else {
                                <label class="tgl">
                                  <input type="checkbox" [checked]="porCorreo(x)" [attr.aria-label]="'Por correo: ' + x.n" (change)="alternar(x, $any($event.target).checked)" /><span></span>
                                </label>
                              }
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </section>
                <section class="pnl np-envio">
                  <div class="pnl-h"><h3><svg spIc="settings"></svg>Envío</h3></div>
                  <div class="pnl-b">
                    <div class="np-env">
                      <label class="chk"><input type="checkbox" [checked]="P.correoInstitucional" (change)="destino('inst', $any($event.target))" /> Correo institucional</label>
                      <input class="inp mono" [value]="P.correo ?? ''" readonly aria-label="Correo institucional" />
                      <label class="chk"><input type="checkbox" [checked]="P.correoPersonal" (change)="destino('pers', $any($event.target))" /> Correo personal</label>
                      <div class="fld" [class.invalid]="P.correoPersonal && !correoOk(personal())">
                        <input class="inp mono" id="np-pe" type="email" [value]="personal()" placeholder="nombre@gmail.com" aria-label="Correo personal"
                               (input)="escribirPersonal($any($event.target).value)" (change)="guardarPersonal()" />
                        <div class="err"><svg spIc="alert"></svg>Escriba su correo personal para recibir ahí los avisos.</div>
                      </div>
                      <span class="small">Hora de envío</span>
                      <div class="row" style="gap:6px 12px;flex-wrap:wrap;align-items:center">
                        <input class="inp" [value]="horaEnvio()" readonly style="width:64px" aria-label="Hora de envío" />
                        <span class="small muted" title="Días de aviso que se marcan solos al programar una actividad">Al programar, avisar antes:</span>
                        @for (n of dias; track n) {
                          <label class="chk small"><input type="checkbox" [checked]="P.diasRecordatorio.includes(n)" (change)="alternarDia(n)" /> {{ n }} día{{ n > 1 ? 's' : '' }}</label>
                        }
                      </div>
                    </div>
                  </div>
                </section>
              </div>
              <section class="pnl np-prev" id="np-prev">
                <div class="pnl-h"><h3><svg spIc="mail"></svg>Vista previa del correo</h3><span class="sp"></span><span class="xs muted">{{ sel().n }}</span></div>
                @if (correo(); as c) {
                  @if (esActividad() && c.actividades.length) {
                    <div class="toolbar np-sel">
                      <span class="small">Actividad</span>
                      <select class="sel sm" style="flex:1;min-width:0" aria-label="Actividad" (change)="actividad.set(+$any($event.target).value)">
                        @for (a of c.actividades; track a.id) { <option [value]="a.id" [selected]="a.id === c.actividadId">{{ fd(a.fecha) }} · {{ a.descripcion.slice(0, 44) }}</option> }
                      </select>
                      @if (ver() === 'rec') {
                        <select class="sel sm" style="width:auto" aria-label="Aviso" (change)="diasPrevia.set(+$any($event.target).value)">
                          @for (n of diasDesc; track n) { <option [value]="n" [selected]="n === diasPrevia()">{{ n }} día{{ n > 1 ? 's' : '' }} antes</option> }
                        </select>
                      }
                    </div>
                  }
                  <div class="np-prev-b">
                    @if (!porCorreo(sel())) {
                      <div class="alert info mb12" style="padding:6px 10px">
                        <svg spIc="info"></svg><div class="small">{{ sel().regla ? 'El administrador desactivó este aviso por correo.' : 'Solo en Notificaciones, no por correo.' }}</div>
                      </div>
                    }
                    @if (c.vacio) {
                      <sp-vacio [icono]="esActividad() ? 'calendar' : 'mail'" [titulo]="c.vacio" />
                    } @else {
                      <div class="mail" spCorreo [c]="c"></div>
                    }
                  </div>
                  <div class="pnl-f">
                    <span class="xs muted">{{ c.envio }}</span><span class="sp"></span>
                    <button type="button" class="btn sm" [disabled]="probando()" (click)="prueba()"><svg spIc="send"></svg>Enviar prueba a mi correo</button>
                  </div>
                }
              </section>
            </div>
          }
        </div>
      }
    </section>
  `,
})
export class NotificacionesPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(NotificacionesApi);
  private readonly avisosUi = inject(Avisos);
  private readonly cont = inject(Contadores);
  private readonly cat = inject(CatalogoServicio);
  private readonly sesion = inject(Sesion);
  protected readonly porPagina = POR_PAGINA;
  protected readonly avisos = AVISOS;
  protected readonly dias = DIAS_AVISO;
  protected readonly diasDesc = [...DIAS_AVISO].reverse();
  protected readonly correoOk = correoOk;
  protected readonly fd = fd;
  protected readonly rel = rel;
  protected readonly hora = hora;

  protected readonly tab = signal<'todas' | 'pref'>('todas');
  protected readonly pagina = signal(1);
  protected readonly lista = signal<Pagina<Notificacion> | null>(null);
  /** Lo que se ve (puede tener «Correo personal» marcado a la espera de un correo válido) y lo guardado. */
  protected readonly pref = signal<Preferencias | null>(null);
  private readonly guardadas = signal<Preferencias | null>(null);
  /** Lo escrito en «Correo personal» (se guarda al salir del campo, si es válido). */
  protected readonly personal = signal('');
  protected readonly ver = signal('rec');
  protected readonly actividad = signal<number | null>(null);
  protected readonly diasPrevia = signal(3);
  protected readonly correo = signal<CorreoAviso | null>(null);
  protected readonly probando = signal(false);

  protected readonly sel = computed(() => AVISOS.find(a => a.k === this.ver()) ?? AVISOS[0]);
  protected readonly esActividad = computed(() => DE_ACTIVIDAD.includes(this.ver()));
  protected readonly horaEnvio = computed(() => this.cat.parametro('alertas.hora_envio', '07:30'));
  private pedido = 0;
  private pedidoPrevia = 0;

  constructor() {
    // «?tab=pref» (y la dirección vieja #/notificaciones/preferencias) abre «Preferencias»; luego la dirección queda limpia
    effect(() => {
      const r = this.v.ruta();
      if (r.q['tab'] || r.args[0] === 'preferencias') {
        untracked(() => {
          this.tab.set(r.q['tab'] === 'pref' || r.args[0] === 'preferencias' ? 'pref' : 'todas');
          this.vs.actualizarHref(this.v, {});
        });
      }
    });
    effect(() => {
      this.pagina();
      this.cont.pendientes();
      if (this.tab() === 'todas' && this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
    effect(() => {
      if (this.tab() === 'pref' && !this.pref()) {
        untracked(() => void this.cargarPref());
      }
    });
    effect(() => {
      const k = this.ver();
      const a = this.actividad();
      const d = this.diasPrevia();
      if (this.tab() === 'pref') {
        untracked(() => void this.cargarPrevia(k, a, d));
      }
    });
  }

  async cargar(): Promise<void> {
    const n = ++this.pedido;
    try {
      const r = await this.api.listar('todas', this.pagina(), POR_PAGINA);
      if (n !== this.pedido) return;
      this.lista.set(r);
      if (r.pagina !== this.pagina()) this.pagina.set(r.pagina);
    } catch (e) {
      this.avisosUi.error(mensajeError(e, 'No se pudieron leer las notificaciones'));
    }
  }

  private async cargarPref(): Promise<void> {
    try {
      const p = await this.api.preferencias();
      this.pref.set(p);
      this.guardadas.set(p);
      this.personal.set(p.direccionPersonal ?? '');
    } catch (e) {
      this.avisosUi.error(mensajeError(e, 'No se pudieron leer sus preferencias'));
    }
  }

  private async cargarPrevia(k: string, a: number | null, d: number): Promise<void> {
    const n = ++this.pedidoPrevia;
    try {
      const c = await this.api.vistaPrevia(k, DE_ACTIVIDAD.includes(k) ? a : null, k === 'rec' ? d : null);
      if (n === this.pedidoPrevia) this.correo.set(c);
    } catch (e) {
      this.avisosUi.error(mensajeError(e, 'No se pudo armar la vista previa del correo'));
    }
  }

  protected tipo(n: Notificacion): string {
    return TIPOS[n.tipo] ?? 'Sistema';
  }

  protected esCodigo(t: string): boolean {
    return /^(JUR|AM|FS|GI|COR)-|^\d{4}-\d+$/.test(t);
  }

  protected esExpediente(t: string): boolean {
    return /^(JUR|AM|FS|GI)-/.test(t);
  }

  protected porCorreo(x: DefAviso): boolean {
    return x.regla ? this.cat.parametro(x.regla, 'S') !== 'N' : !!this.pref()?.avisos[x.k];
  }

  protected cuando(x: DefAviso): string {
    const h = this.horaEnvio();
    switch (x.k) {
      case 'rec': return `Los días que marcó al programar la actividad · ${h} h`;
      case 'hoy': return `El mismo día · ${h} h`;
      case 'venc': return '1 día después · 08:00 h' + (this.sesion.esCoordinador() ? '' : ' · copia al Asesor Jurídico');
      case 'sis': return 'Al llegar el trámite';
      case 'ext': return 'Al registrarse el documento';
      case 'pend': return `Tras ${this.cat.parametro('alertas.dias_sin_vincular', '3')} días sin vincular · 09:00 h`;
      case 'asig': return 'Al asignarle un expediente';
      default: return 'Cuando otra persona lo carga';
    }
  }

  /** Clic en la fila: muestra su correo (el interruptor «Por correo» no cuenta como clic en la fila). */
  protected verAviso(k: string, e: Event): void {
    if ((e.target as HTMLElement).closest('.tgl')) return;
    this.ver.set(k);
  }

  private async guardar(p: Preferencias, ok?: [string, string?]): Promise<boolean> {
    // «Correo personal» marcado sin un correo válido todavía: sigue marcado en pantalla, sin guardarse
    const espera = !!this.pref()?.correoPersonal && !correoOk(this.personal()) && !p.correoPersonal;
    try {
      const r = await this.api.guardarPreferencias(p);
      this.guardadas.set(r);
      this.pref.set(espera ? { ...r, correoPersonal: true } : r);
      if (ok) this.avisosUi.ok(ok[0], ok[1]);
      void this.cargarPrevia(this.ver(), this.actividad(), this.diasPrevia());
      return true;
    } catch (e) {
      this.avisosUi.error('No se guardaron sus preferencias', mensajeError(e));
      return false;
    }
  }

  protected async alternar(x: DefAviso, on: boolean): Promise<void> {
    const p = this.guardadas()!;
    this.ver.set(x.k);
    await this.guardar({ ...p, avisos: { ...p.avisos, [x.k]: on } },
      [on ? 'Recibirá este aviso por correo' : 'Este aviso llegará solo a Notificaciones', x.n]);
  }

  /** Destino de los correos: institucional y/o personal (al menos uno). */
  protected async destino(k: 'inst' | 'pers', el: HTMLInputElement): Promise<void> {
    const p = this.pref()!;
    const otro = k === 'inst' ? p.correoPersonal : p.correoInstitucional;
    if (!el.checked && !otro) {
      el.checked = true;
      this.avisosUi.mostrar('Debe quedar al menos un correo', 'info', 'Los avisos necesitan un correo de destino');
      return;
    }
    const nuevo: Preferencias = k === 'inst' ? { ...p, correoInstitucional: el.checked } : { ...p, correoPersonal: el.checked };
    if (k === 'pers' && el.checked && !correoOk(this.personal())) {
      // se marca; se guarda cuando escriba un correo válido
      this.pref.set(nuevo);
      document.getElementById('np-pe')?.focus();
      return;
    }
    const g = this.guardadas()!;
    await this.guardar({ ...g, correoInstitucional: nuevo.correoInstitucional, correoPersonal: nuevo.correoPersonal,
      direccionPersonal: correoOk(this.personal()) ? this.personal().trim() : g.direccionPersonal });
  }

  protected escribirPersonal(t: string): void {
    this.personal.set(t);
    const p = this.pref()!;
    if (correoOk(t) && !p.correoPersonal) {
      this.pref.set({ ...p, correoPersonal: true });
    }
  }

  /** Al salir del campo: se guarda si es un correo válido (o si se borró y «Correo personal» no está marcado). */
  protected async guardarPersonal(): Promise<void> {
    const p = this.pref()!;
    const g = this.guardadas()!;
    const t = this.personal().trim();
    if ((t && !correoOk(t)) || (!t && p.correoPersonal)) return;
    if (t === (g.direccionPersonal ?? '') && p.correoPersonal === g.correoPersonal) return;
    await this.guardar({ ...g, correoPersonal: p.correoPersonal, direccionPersonal: t || undefined });
  }

  protected async alternarDia(n: number): Promise<void> {
    const p = this.guardadas()!;
    const l = p.diasRecordatorio.includes(n) ? p.diasRecordatorio.filter(x => x !== n) : [...p.diasRecordatorio, n].sort((a, b) => b - a);
    await this.guardar({ ...p, diasRecordatorio: l });
  }

  protected async prueba(): Promise<void> {
    this.probando.set(true);
    try {
      await this.api.correoPrueba();
      this.avisosUi.ok('Correo de prueba enviado', 'Revise su bandeja: ' + (this.correo()?.para ?? []).join(' y '));
    } catch (e) {
      this.avisosUi.error('No se envió el correo de prueba', mensajeError(e));
    } finally {
      this.probando.set(false);
    }
  }
}
