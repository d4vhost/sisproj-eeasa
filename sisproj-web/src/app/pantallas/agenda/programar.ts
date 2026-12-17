import { Component, computed, inject, signal } from '@angular/core';
import { ActividadesApi } from '../../nucleo/api/actividades.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ActividadDto, ExpedienteFila, SolicitudPlazo } from '../../nucleo/api/modelos';
import { NotificacionesApi } from '../../nucleo/api/notificaciones.api';
import { dd, fd, fdl, normalizar, pd, rel, sumarDias } from '../../nucleo/formato/formato';
import { Sesion } from '../../nucleo/sesion/sesion';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { SelOtro } from '../../nucleo/ui/sel-otro';
import { DIAS_AVISO, TIPOS_ACTIVIDAD } from './tipos';

export interface DatosProgramar {
  /** Expediente fijo (desde el expediente); sin él, se elige en la ventana (desde la Agenda). */
  expediente?: { codigo: string; asunto: string };
  /** Actividad a reprogramar. */
  editar?: ActividadDto;
  /** Día elegido en el calendario. */
  fecha?: string;
}

/**
 * Programar o reprogramar una actividad (compartido: Agenda y expediente). Las actividades quedan a nombre de quien las
 * programa. Se indica el día y, si se quiere, la hora; «Recordarme por correo» marca con cuántos días de antelación llega el aviso.
 */
@Component({
  selector: 'sp-programar-actividad',
  imports: [MdlH, Icono, SelOtro],
  host: { class: 'mdl lg mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="a ? 'Reprogramar actividad' : 'Programar actividad'">
      @if (exp(); as e) { <div class="sub"><span class="mono">{{ e.codigo }}</span> · {{ corto(e.asunto) }}</div> }
    </div>
    <div class="mdl-b">
      <div class="fgrid">
        @if (!fijo) {
          <div class="fld c12" [class.invalid]="err()['e']">
            <label for="pg-eq">Expediente <span class="req">*</span></label>
            <div class="combo">
              <div class="inp-ic"><svg spIc="search"></svg>
                <input class="inp" id="pg-eq" placeholder="Busque por código, Nº de causa, parte o asunto, o elíjalo de la lista" autocomplete="off" role="combobox"
                       aria-controls="pg-el" [attr.aria-expanded]="abierto()" [value]="texto()" (focus)="abrir(''); $any($event.target).select()" (click)="!abierto() && abrir('')"
                       (input)="escribir($any($event.target).value)" (blur)="cerrarCombo()" (keydown)="tecla($event)" />
              </div>
              <span class="chev"><svg spIc="chevD"></svg></span>
              @if (abierto()) {
                <div class="combo-l" id="pg-el" role="listbox">
                  @for (x of visibles(); track x.codigo; let i = $index) {
                    <button type="button" class="combo-o" [class.on]="x.codigo === exp()?.codigo" [class.hl]="i === hl()" role="option" (mousedown)="$event.preventDefault()" (click)="elegir(x)">
                      <div><span class="mono b">{{ x.codigo }}</span>@if (x.numCausa) {&ngsp;<span class="muted">·</span>&ngsp;<span class="mono small">{{ x.numCausa }}</span>}@if (x.responsableId !== yo) {&ngsp;<span class="xs muted">· {{ cat.nombreCorto(x.responsableId) }}</span>}</div>
                      <div class="sub2 ellipsis">{{ x.asunto }}</div>
                    </button>
                  } @empty {
                    <div class="small muted" style="padding:8px 10px">Ningún expediente coincide con «{{ q() }}».</div>
                  }
                </div>
              }
            </div>
            <div class="err"><svg spIc="alert"></svg>Elija el expediente.</div>
          </div>
        }
        <div class="fld c4">
          <label for="pg-t">Tipo de actividad <span class="req">*</span></label>
          <select class="sel" id="pg-t" (change)="tipo.set($any($event.target).value)">@for (t of TIPOS; track t) {<option [value]="t" [selected]="tipo() === t">{{ t }}</option>}</select>
        </div>
        <div class="fld c8" [class.invalid]="err()['ds']">
          <label>Descripción <span class="req">*</span></label>
          <sp-sel-otro lista="actividades" ph="Ej.: Contestación al traslado de la prueba" etiqueta="Descripción" [valor]="desc" (valorChange)="desc = $event; quitar('ds')" />
          <div class="err"><svg spIc="alert"></svg>Describa la actividad.</div>
        </div>
        <div class="fld c3" [class.invalid]="err()['d']">
          <label for="pg-d">Fecha límite <span class="req">*</span></label>
          <input class="inp" type="date" id="pg-d" [value]="fecha()" (input)="fecha.set($any($event.target).value); quitar('d')" />
          <div class="err"><svg spIc="alert"></svg>Indique la fecha límite.</div>
        </div>
        <div class="fld c3"><label for="pg-h">Hora</label><input class="inp" type="time" id="pg-h" [value]="horaV" (input)="horaV = $any($event.target).value" /></div>
        <div class="fld c6" [style.opacity]="conLugar() ? 1 : 0.45">
          <label>Lugar (audiencias y diligencias)</label>
          <sp-sel-otro lista="lugares" ph="Sala, unidad judicial o dirección" etiqueta="Lugar" [(valor)]="lugar" />
        </div>
        <div class="c12 recd">
          <span class="xs muted b row gap4"><svg spIc="bell"></svg>Recordarme por correo (antes de la fecha):</span>
          @for (n of DIAS; track n) {
            <button type="button" class="btn xs" [class.pri]="rec().includes(n)" [attr.aria-pressed]="rec().includes(n)" (click)="alternar(n)">{{ n }} día{{ n > 1 ? 's' : '' }}</button>
          }
          <span class="xs muted">{{ recInfo() }}</span>
        </div>
        <div class="c12">
          @if (fecha()) {
            @if (avisos().length) {
              <div class="alert warn" style="padding:8px 12px"><svg spIc="alert"></svg><div class="small"><b>Revise la fecha:</b> {{ avisos().join(' ') }}</div></div>
            } @else {
              <div class="small muted"><svg spIc="checkcircle"></svg> {{ fdl(fecha()) }} · {{ rel(fecha()) }}</div>
            }
          }
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="enviando()" (click)="guardar()"><svg spIc="check"></svg>{{ a ? 'Guardar cambios' : 'Programar' }}</button>
    </div>
  `,
})
export class ProgramarActividad {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosProgramar, ActividadDto>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly actividades = inject(ActividadesApi);
  private readonly notif = inject(NotificacionesApi);
  private readonly sesion = inject(Sesion);
  private readonly avisosUi = inject(Avisos);
  protected readonly TIPOS = Object.keys(TIPOS_ACTIVIDAD);
  protected readonly DIAS = DIAS_AVISO;
  protected readonly fdl = fdl;
  protected readonly rel = rel;
  protected readonly yo = this.sesion.perfil()?.id;
  protected readonly a = this.d.datos.editar;
  protected readonly fijo = !!(this.d.datos.expediente || this.a);

  protected readonly exp = signal<{ codigo: string; asunto: string } | null>(
    this.d.datos.expediente ?? (this.a ? { codigo: this.a.expediente ?? '', asunto: this.a.asuntoExpediente ?? '' } : null),
  );
  protected readonly tipo = signal(this.a?.tipo ?? this.TIPOS[0]);
  protected readonly fecha = signal(this.a?.fechaLimite ?? this.d.datos.fecha ?? '');
  protected readonly rec = signal<number[]>((this.a?.recordatorios ?? []).filter(n => DIAS_AVISO.includes(n)));
  protected readonly err = signal<Record<string, boolean>>({});
  protected readonly enviando = signal(false);
  protected desc = this.a?.descripcion ?? '';
  protected horaV = this.a?.hora ?? '';
  protected lugar = this.a?.lugar ?? '';

  // selector de expediente (desde la Agenda)
  private readonly todos = signal<ExpedienteFila[]>([]);
  protected readonly q = signal('');
  protected readonly abierto = signal(false);
  protected readonly hl = signal(0);
  protected readonly texto = signal('');
  protected readonly visibles = computed(() => {
    const t = normalizar(this.q()).split(/\s+/).filter(Boolean);
    return this.todos()
      .filter(x => {
        const h = normalizar([x.codigo, x.numCausa, x.asunto, ...x.tramites, ...x.oficios].join(' '));
        return t.every(w => h.includes(w));
      })
      .slice(0, 60);
  });

  protected readonly conLugar = computed(() => /Audiencia|Comparecencia|Diligencia/.test(this.tipo()));
  protected readonly avisos = computed(() => {
    const d = this.fecha();
    if (!d) return [];
    const w: string[] = [];
    const dia = pd(d).getDay();
    if (dd(d) < 0) w.push('La fecha límite está en el pasado.');
    if (dia === 0 || dia === 6) w.push('Cae en fin de semana.');
    const f = this.cat.datos()?.feriados?.find(x => x.fecha === d);
    if (f) w.push('Es feriado: ' + f.nombre + '.');
    return w;
  });
  protected readonly recInfo = computed(() => {
    const r = [...this.rec()].sort((x, y) => y - x);
    const d = this.fecha();
    const em = this.sesion.perfil()?.correo ?? 'su correo';
    if (!r.length) return 'Sin avisos previos.';
    if (!d) return `Aviso a ${em}`;
    const l = r.map(n => fd(sumarDias(d, -n)));
    return `Aviso el ${l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0]} a ${em}`;
  });

  constructor() {
    this.texto.set(this.exp() ? `${this.exp()!.codigo} · ${this.exp()!.asunto}` : '');
    if (!this.fijo) {
      // los suyos primero
      this.api.opciones(false).then(l => this.todos.set(l.sort((p, q) => (q.responsableId === this.yo ? 1 : 0) - (p.responsableId === this.yo ? 1 : 0))), () => undefined);
    }
    if (!this.a) {
      // nueva: los días elegidos en Preferencias
      this.notif.preferencias().then(p => this.rec.set((p.diasRecordatorio ?? []).filter(n => DIAS_AVISO.includes(n))), () => undefined);
    }
  }

  protected corto(s: string): string {
    return s.length > 80 ? s.slice(0, 80) : s;
  }

  protected quitar(k: string): void {
    if (this.err()[k]) this.err.set({ ...this.err(), [k]: false });
  }

  protected alternar(n: number): void {
    this.rec.set(this.rec().includes(n) ? this.rec().filter(x => x !== n) : [...this.rec(), n]);
  }

  protected abrir(q: string): void {
    this.q.set(q);
    this.abierto.set(true);
    this.hl.set(Math.max(0, this.visibles().findIndex(x => x.codigo === this.exp()?.codigo)));
  }

  protected escribir(v: string): void {
    this.exp.set(null);
    this.texto.set(v);
    this.abrir(v);
    this.hl.set(0);
  }

  protected cerrarCombo(): void {
    this.abierto.set(false);
    const e = this.exp();
    this.texto.set(e ? `${e.codigo} · ${e.asunto}` : '');
  }

  protected elegir(x: ExpedienteFila): void {
    this.exp.set({ codigo: x.codigo, asunto: x.asunto });
    this.texto.set(`${x.codigo} · ${x.asunto}`);
    this.abierto.set(false);
    this.quitar('e');
  }

  protected tecla(ev: KeyboardEvent): void {
    const l = this.visibles();
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (!this.abierto()) {
        this.abrir('');
        return;
      }
      this.hl.set(Math.min(Math.max(0, this.hl() + (ev.key === 'ArrowDown' ? 1 : -1)), l.length - 1));
    } else if (ev.key === 'Enter' && this.abierto() && l[this.hl()]) {
      ev.preventDefault();
      this.elegir(l[this.hl()]);
    } else if (ev.key === 'Escape' && this.abierto()) {
      ev.stopPropagation();
      this.abierto.set(false);
    }
  }

  protected async guardar(): Promise<void> {
    const ds = this.desc.trim();
    const d = this.fecha();
    const e = this.exp();
    const err = { ds: !ds, d: !d, e: !e };
    this.err.set(err);
    if (err.ds || err.d || err.e) return;
    const rec = [...this.rec()].sort((x, y) => y - x);
    const s: SolicitudPlazo = { tipo: this.tipo(), descripcion: ds, fechaLimite: d, hora: this.horaV || undefined, lugar: this.lugar.trim() || undefined, recordatorios: rec };
    this.enviando.set(true);
    try {
      let r: ActividadDto;
      if (this.a) {
        r = await this.actividades.editar(this.a.id, { ...s, computo: this.a.computo, responsableId: this.a.responsableId });
      } else {
        r = await this.api.programar(e!.codigo, s);
      }
      const n = rec.length === 1 && rec[0] === 1 ? 'día' : 'días';
      this.avisosUi.ok(this.a ? 'Actividad reprogramada' : 'Actividad programada', `${fdl(d)} · ${rec.length ? `aviso ${rec.join(', ')} ${n} antes` : 'sin recordatorio'}`);
      this.d.cerrar(r);
    } catch (er) {
      this.avisosUi.error(this.a ? 'No se reprogramó' : 'No se programó la actividad', mensajeError(er));
    } finally {
      this.enviando.set(false);
    }
  }
}
