import { Component, ElementRef, afterNextRender, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApi } from '../../nucleo/api/admin.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { ConfigAlertas, CorreoAviso, ReglaAlerta } from '../../nucleo/api/modelos';
import { NotificacionesApi } from '../../nucleo/api/notificaciones.api';
import { fd } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Vacio } from '../../nucleo/ui/presentacion';
import { Solo } from '../../nucleo/ui/solo';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { PnlCtl, WinCtl } from '../../nucleo/ventanas/win-ctl';
import { CorreoVista } from '../comunes/correo-vista';
import { AdminEstado } from './dialogos-admin';

const AVISOS: [number, string][] = [[15, '15 días antes'], [10, '10 días antes'], [5, '5 días antes'], [3, '3 días antes'], [1, '1 día antes'], [0, 'Vence hoy'], [-1, 'Vencida']];
/** Actividad y aviso de la vista previa: se recuerdan mientras la sesión esté abierta (ST.ag.mail del prototipo). */
const recuerdo: { act: number | null; dias: number } = { act: null, dias: 3 };

/**
 * Administración › Configuración de alertas: reglas de recordatorio por correo (las dos generales y las que cree el administrador),
 * preferencias de envío y la vista previa del correo automático para cualquier actividad pendiente. Se guarda al cambiar cada opción.
 */
@Component({
  selector: 'sp-alertas',
  imports: [CorreoVista, Icono, PnlCtl, Vacio, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Administración</div>
        <h1>Configuración de alertas</h1>
        <div class="sub">Avisos generales por correo. Los recordatorios previos los elige cada abogada al programar su actividad (1, 3, 5, 10 o 15 días antes).</div>
      </div>
      <span spWinCtl></span>
    </div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,520px);align-items:start" id="ag-alr">
      <div class="stack">
        <section class="pnl">
          <div class="pnl-h">
            <h3><svg spIc="bell"></svg>Reglas de recordatorio</h3>
            <div class="acts"><button type="button" class="btn sm" (click)="nueva()"><svg spIc="plus"></svg>Nueva regla</button></div>
            <span spPnlCtl></span>
          </div>
          <div class="tbl-wrap">
            <table class="tbl compact cards">
              <thead><tr><th>Regla</th><th>Se aplica a</th><th>Envío</th><th class="hm">Destinatarios</th><th>Activa</th></tr></thead>
              <tbody>
                @for (r of cfg()?.reglas ?? []; track r.id) {
                  <tr>
                    <td><div class="b">{{ r.nombre }}</div><div class="sub2">{{ r.hora }} h · correo corporativo</div></td>
                    <td class="small hm">{{ r.aplicaA }}</td>
                    <td class="nowrap"><span class="bdg nodot" [class.bad]="r.momento === 'después'" [class.info]="r.momento !== 'después'">{{ envio(r) }}</span></td>
                    <td class="small hm">{{ r.destinatarios }}</td>
                    <td><label class="tgl"><input type="checkbox" aria-label="Activar regla" [checked]="r.activa" (change)="activa(r, $event)" /><span></span></label></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
        <section class="pnl">
          <div class="pnl-h"><h3><svg spIc="settings"></svg>Preferencias de envío</h3></div>
          @if (cfg(); as c) {
            <div class="pnl-b col gap16">
              <div class="fgrid">
                <div class="fld c6"><label for="al-h">Hora de envío</label><input class="inp" id="al-h" type="time" [value]="c.hora" (change)="hora($event)" /></div>
                <div class="fld c6"><label for="al-z">Zona horaria</label><select class="sel" id="al-z"><option>{{ c.zona }} (UTC-5)</option></select></div>
              </div>
              <label class="chk"><input type="checkbox" [checked]="c.finesSemana" (change)="opcion('finesSemana', $event)" /> Incluir fines de semana y feriados en el envío de recordatorios</label>
              <label class="chk"><input type="checkbox" [checked]="c.resumenDiario" (change)="opcion('resumenDiario', $event)" /> Agrupar los recordatorios del día en un solo correo (resumen diario)</label>
            </div>
          }
        </section>
      </div>
      <section class="pnl" style="position:sticky;top:0">
        <div class="pnl-h"><h3><svg spIc="mail"></svg>Vista previa del correo automático</h3></div>
        <div class="pnl-b" style="padding-bottom:0">
          <div class="fgrid">
            <div class="fld c8">
              <label for="ml-a">Actividad</label>
              <select class="sel" id="ml-a" (change)="elegirActividad($event)">
                @for (a of correo()?.actividades ?? []; track a.id) { <option [value]="a.id" [selected]="a.id === correo()?.actividadId">{{ fd(a.fecha) }} · {{ a.descripcion.slice(0, 44) }}</option> }
              </select>
            </div>
            <div class="fld c4">
              <label for="ml-d">Aviso</label>
              <select class="sel" id="ml-d" (change)="elegirAviso($event)">
                @for (o of avisos; track o[0]) { <option [value]="o[0]" [selected]="o[0] === dias()">{{ o[1] }}</option> }
              </select>
            </div>
          </div>
        </div>
        <div class="pnl-b" id="ml-prev">
          @if (correo(); as c) {
            @if (c.vacio) {
              <sp-vacio icono="calendar" [titulo]="c.vacio" />
            } @else {
              <div class="mail" spCorreo [c]="c"></div>
            }
          }
        </div>
        <div class="pnl-f">
          <span class="xs muted">Mensaje automático · no responder</span><span class="sp"></span>
          <button type="button" class="btn sm" [disabled]="probando()" (click)="prueba()"><svg spIc="send"></svg>Enviar prueba a mi correo</button>
        </div>
      </section>
    </div>
  `,
})
export class AlertasPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(AdminApi);
  private readonly notif = inject(NotificacionesApi);
  private readonly dl = inject(Dialogos);
  private readonly avisosUi = inject(Avisos);
  private readonly estado = inject(AdminEstado);
  private readonly cat = inject(CatalogoServicio);

  protected readonly fd = fd;
  protected readonly avisos = AVISOS;
  protected readonly cfg = signal<ConfigAlertas | null>(null);
  protected readonly correo = signal<CorreoAviso | null>(null);
  protected readonly dias = signal(recuerdo.dias);
  private readonly act = signal<number | null>(recuerdo.act);
  protected readonly probando = signal(false);
  private pedido = 0;

  constructor() {
    effect(() => {
      this.estado.version();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
    effect(() => {
      const a = this.act();
      const d = this.dias();
      untracked(() => void this.previa(a, d));
    });
  }

  private async cargar(): Promise<void> {
    try {
      this.cfg.set(await this.api.alertas());
    } catch (e) {
      this.avisosUi.error(mensajeError(e, 'No se pudo leer la configuración de alertas'));
    }
  }

  private async previa(a: number | null, d: number): Promise<void> {
    const n = ++this.pedido;
    try {
      const c = await this.api.vistaPreviaAlerta(a, d);
      if (n === this.pedido) this.correo.set(c);
    } catch (e) {
      if (n === this.pedido) this.avisosUi.error(mensajeError(e, 'No se pudo preparar la vista previa'));
    }
  }

  protected envio(r: ReglaAlerta): string {
    return (r.dias ? `${r.dias} día${r.dias > 1 ? 's' : ''} ` : '') + r.momento;
  }

  protected elegirActividad(e: Event): void {
    const id = Number((e.target as HTMLSelectElement).value);
    recuerdo.act = id;
    this.act.set(id);
  }

  protected elegirAviso(e: Event): void {
    const d = Number((e.target as HTMLSelectElement).value);
    recuerdo.dias = d;
    this.dias.set(d);
  }

  protected async activa(r: ReglaAlerta, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const on = ch.checked;
    try {
      await this.api.reglaActiva(r.id, on);
      r.activa = on;
      if (r.sistema) await this.cat.cargar(true); // Notificaciones › Preferencias muestra estas dos reglas generales
      this.avisosUi.ok(on ? 'Regla activada' : 'Regla desactivada', r.nombre);
      this.estado.cambio();
    } catch (x) {
      ch.checked = !on;
      this.avisosUi.error(mensajeError(x, 'No se pudo cambiar la regla'));
    }
  }

  protected async hora(e: Event): Promise<void> {
    const inp = e.target as HTMLInputElement;
    const v = inp.value;
    if (!/^\d{2}:\d{2}$/.test(v)) {
      inp.value = this.cfg()?.hora ?? '07:30';
      return;
    }
    await this.guardar({ hora: v }, () => (inp.value = this.cfg()?.hora ?? '07:30'));
  }

  protected async opcion(k: 'finesSemana' | 'resumenDiario', e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    await this.guardar({ [k]: ch.checked }, () => (ch.checked = !ch.checked));
  }

  private async guardar(p: { hora?: string; finesSemana?: boolean; resumenDiario?: boolean }, deshacer: () => void): Promise<void> {
    try {
      await this.api.preferenciasAlertas(p);
      await this.cat.cargar(true);
      await this.cargar();
      void this.previa(this.act(), this.dias());
      this.avisosUi.ok('Preferencias de envío guardadas');
      this.estado.cambio();
    } catch (x) {
      deshacer();
      this.avisosUi.error(mensajeError(x, 'No se pudieron guardar las preferencias'));
    }
  }

  protected async prueba(): Promise<void> {
    this.probando.set(true);
    try {
      await this.notif.correoPrueba();
      this.avisosUi.ok('Correo de prueba enviado', 'Revise su bandeja');
    } catch (x) {
      this.avisosUi.error(mensajeError(x, 'No se pudo enviar el correo de prueba'));
    } finally {
      this.probando.set(false);
    }
  }

  protected nueva(): void {
    this.dl.abrir(NuevaReglaDlg, {
      crear: async (r: { nombre: string; dias: number; momento: string; aplicaA: string; destinatarios: string }) => {
        await this.api.crearRegla(r);
        await this.cargar();
        this.avisosUi.ok('Regla creada', r.nombre);
        this.estado.cambio();
      },
    });
  }
}

/** Nueva regla de recordatorio (ruleNew del prototipo). */
@Component({
  selector: 'sp-nueva-regla',
  imports: [FormsModule, MdlH, Icono, Solo],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Nueva regla de recordatorio"></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c12" [class.invalid]="error()">
          <label for="ru-n">Nombre <span class="req">*</span></label>
          <input class="inp" id="ru-n" maxlength="120" placeholder="Ej.: Aviso a 7 días para audiencias" [(ngModel)]="nombre" (input)="error.set('')" />
          <div class="err"><svg spIc="alert"></svg>{{ error() || 'Indique un nombre.' }}</div>
        </div>
        <div class="fld c6"><label for="ru-d">Días</label><input class="inp" id="ru-d" spSolo="num" maxlength="3" [(ngModel)]="dias" /></div>
        <div class="fld c6"><label for="ru-m">Momento</label><select class="sel" id="ru-m" [(ngModel)]="momento"><option>antes</option><option>después</option></select></div>
        <div class="fld c12">
          <label for="ru-a">Se aplica a</label>
          <select class="sel" id="ru-a" [(ngModel)]="aplicaA">
            <option>Todas las actividades</option><option>Audiencias y diligencias</option><option>Entrega de escritos</option><option>Vencimientos administrativos</option>
          </select>
        </div>
        <div class="fld c12">
          <label for="ru-t">Destinatarios</label>
          <select class="sel" id="ru-t" [(ngModel)]="destinatarios"><option>Responsable</option><option>Responsable y Asesor Jurídico</option></select>
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" id="ru-ok" [disabled]="guardando()" (click)="crear()">Crear regla</button>
    </div>
  `,
})
export class NuevaReglaDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ crear: (r: { nombre: string; dias: number; momento: string; aplicaA: string; destinatarios: string }) => Promise<unknown> }>;
  protected nombre = '';
  protected dias = '7';
  protected momento = 'antes';
  protected aplicaA = 'Todas las actividades';
  protected destinatarios = 'Responsable';
  protected readonly error = signal('');
  protected readonly guardando = signal(false);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => el.querySelector<HTMLInputElement>('#ru-n')?.focus());
  }

  protected async crear(): Promise<void> {
    const n = this.nombre.trim();
    if (!n) {
      this.error.set('Indique un nombre.');
      return;
    }
    this.guardando.set(true);
    try {
      await this.d.datos.crear({ nombre: n, dias: Number(this.dias) || 1, momento: this.momento, aplicaA: this.aplicaA, destinatarios: this.destinatarios });
      this.d.cerrar();
    } catch (e) {
      this.error.set(mensajeError(e, 'No se pudo crear la regla'));
    } finally {
      this.guardando.set(false);
    }
  }
}
