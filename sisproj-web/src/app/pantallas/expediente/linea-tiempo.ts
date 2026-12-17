import { Component, computed, inject, input, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { DocumentoDto, EventoDto, TramiteFila } from '../../nucleo/api/modelos';
import { MESL, dd, fd, fdl, hora, hoyIso, normalizar, pd } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Menus } from '../../nucleo/ui/menu';
import { Vacio, Who } from '../../nucleo/ui/presentacion';
import { VisorVentana, guardarArchivo } from '../../nucleo/ui/visor';
import { VistaTramite } from '../sissol/vista-tramite';

/** Tipos de evento: ícono, colores y nombre. */
export const TLK: Record<string, { i: string; bg: string; fg: string; l: string }> = {
  sis: { i: 'inbox', bg: '#E3F2FD', fg: '#2C6DA0', l: 'sissol' },
  exp: { i: 'folder', bg: '#15428B', fg: '#FFFFFF', l: 'Expediente' },
  doc: { i: 'file', bg: '#EEEEEE', fg: '#646464', l: 'Documentos' },
  act: { i: 'send', bg: '#F5E6FA', fg: '#9400BF', l: 'Actuaciones' },
  not: { i: 'bell', bg: '#E3F2FD', fg: '#2C6DA0', l: 'Notificaciones' },
  aud: { i: 'calendar', bg: '#FFF4E0', fg: '#A86400', l: 'Audiencias y plazos' },
  res: { i: 'gavel', bg: '#EEF7E3', fg: '#3A7300', l: 'Resoluciones' },
  arc: { i: 'archive', bg: '#333333', fg: '#FFFFFF', l: 'Archivo' },
};
const GRUPOS: [string, string[] | null][] = [
  ['Todos', null], ['sissol', ['sis']], ['Documentos', ['doc']], ['Actuaciones', ['act']], ['Notificaciones', ['not']],
  ['Audiencias y plazos', ['aud']], ['Resolución y archivo', ['res', 'arc', 'exp']],
];
export const claseEvento = (s?: string) => (/Presentado|Completado|Aprobado|Revisado|Favorable|Vinculado|Archivado/.test(s ?? '') ? 'ok' : /Pendiente|Programado/.test(s ?? '') ? 'warn' : 'neu');

interface Ev {
  n: number;
  d: string;
  h: string;
  c: string;
  tp: string;
  t: string;
  ds: string;
  u: number | null;
  st: string;
  doc?: string;
  ref?: string;
  fut: boolean;
  extra: [string, string][];
}

/**
 * Historial y trazabilidad de un expediente: buscador, usuario, orden, expandir, exportar, grupos por tipo y, al lado,
 * el resumen (eventos, por tipo y participantes). La próxima actividad aparece como evento futuro.
 */
@Component({
  selector: 'sp-linea-tiempo',
  imports: [Icono, Who, Vacio],
  template: `
    <div class="th">
      <section class="pnl th-main">
        <div class="toolbar">
          <div class="inp-ic" style="width:280px"><svg spIc="search"></svg><input class="inp" placeholder="Buscar en el historial…" [value]="q()" (input)="q.set($any($event.target).value)" /></div>
          <select class="sel" style="width:190px" aria-label="Usuario" (change)="usuario.set($any($event.target).value)">
            <option value="">Todos los usuarios</option>
            @for (u of usuarios(); track u) { <option [value]="u" [selected]="usuario() === u">{{ u === 'sis' ? 'sissol (automático)' : cat.nombreCorto(+u) }}</option> }
          </select>
          <div class="seg">
            <button type="button" [class.on]="orden() === 'desc'" (click)="orden.set('desc')">Recientes primero</button>
            <button type="button" [class.on]="orden() === 'asc'" (click)="orden.set('asc')">Cronológico</button>
          </div>
          <span class="sp"></span>
          <button type="button" class="btn sm" (click)="todos(true)"><svg spIc="maximize"></svg>Expandir todo</button>
          <button type="button" class="btn sm" (click)="todos(false)">Contraer</button>
          <button type="button" class="btn sm" (click)="exportar($event)"><svg spIc="download"></svg>Exportar</button>
        </div>
        <div class="fchips" style="background:#fff">
          @for (g of GRUPOS; track g[0]; let i = $index) {
            <button type="button" class="chip" [attr.style]="grupo() === i ? null : 'background:#fff;color:var(--text-2);border-color:var(--line-2)'" (click)="grupo.set(i)">{{ g[0] }}<span style="opacity:.7">{{ cuenta(i) }}</span></button>
          }
        </div>
        <div class="th-sc">
          <div class="tl">
            @for (x of vista(); track x.n; let last = $last) {
              @if (x.mes) { <div class="tl-month">{{ x.mes }}</div> }
              @let k = tipo(x.e.c);
              <div class="tl-ev" [class.future]="x.e.fut" [class.last]="last">
                <div class="tl-node" [style.background]="k.bg" [style.color]="k.fg"><svg [spIc]="k.i"></svg></div>
                <div class="tl-card" [class.open]="abiertos().has(x.e.n)">
                  <div class="hd2">
                    <span class="tp" [style.color]="k.bg === '#FFFFFF' ? k.fg : k.fg === '#FFFFFF' ? k.bg : k.fg">{{ x.e.tp }}</span>
                    <span [class]="'bdg ' + claseEvento(x.e.st)">{{ x.e.st }}</span>
                    <span class="tm">{{ x.e.fut ? fd(x.e.d) + ' ' : '' }}{{ x.e.h || 'Sin hora' }}{{ !x.e.fut ? ' · ' + fd(x.e.d) : '' }}</span>
                  </div>
                  <div class="tt2">{{ x.e.t }}</div>
                  <div class="ds">{{ x.e.ds }}</div>
                  <div class="ft">
                    <span [spWho]="x.e.u"></span>
                    @if (x.e.doc) { <button type="button" class="doclink" (click)="abrirDoc(x.e)"><svg spIc="file"></svg>{{ x.e.doc.length > 34 ? x.e.doc.slice(0, 32) + '…' : x.e.doc }}</button> }
                    @if (x.e.ref) { <a href="" class="row gap4 mono" (click)="abrirRef(x.e.ref, $event)"><svg spIc="link"></svg>{{ x.e.ref }}</a> }
                    <span class="sp"></span>
                    <button type="button" class="btn xs ghost" [attr.aria-expanded]="abiertos().has(x.e.n)" (click)="alternar(x.e.n)">
                      {{ abiertos().has(x.e.n) ? 'Ocultar' : 'Detalle' }}<svg [spIc]="abiertos().has(x.e.n) ? 'chevU' : 'chevD'"></svg>
                    </button>
                  </div>
                  <div class="xp"><dl class="dl two">@for (p of x.e.extra; track $index) {<div><dt>{{ p[0] }}</dt><dd>{{ p[1] }}</dd></div>}</dl></div>
                </div>
              </div>
            } @empty {
              <sp-vacio icono="history" titulo="Sin eventos para estos filtros"><button type="button" class="btn" (click)="limpiar()">Limpiar filtros</button></sp-vacio>
            }
          </div>
        </div>
      </section>
      <aside class="th-side">
        <section class="pnl">
          <div class="pnl-h"><h3>Resumen del historial</h3></div>
          <div class="pnl-b">
            <div class="kv"><span class="k">Eventos registrados</span><span class="v">{{ pasados().length }}</span></div>
            <div class="kv"><span class="k">Primer evento</span><span class="v">{{ fd(evs()[0]?.d) }}</span></div>
            <div class="kv"><span class="k">Último evento</span><span class="v">{{ fd(pasados()[pasados().length - 1]?.d) }}</span></div>
            <div class="kv"><span class="k">Duración</span><span class="v">{{ duracion() }} días</span></div>
          </div>
        </section>
        <section class="pnl">
          <div class="pnl-h"><h3>Por tipo</h3></div>
          <div class="pnl-b col" style="gap:4px">
            @for (t of porTipo(); track t.c) {
              <div class="row small"><span class="icn" style="width:22px;height:22px" [style.background]="t.k.bg" [style.color]="t.k.fg"><svg [spIc]="t.k.i"></svg></span><span class="grow">{{ t.k.l }}</span><b>{{ t.n }}</b></div>
            }
          </div>
        </section>
        <section class="pnl">
          <div class="pnl-h"><h3>Participantes</h3></div>
          <div class="pnl-b col" style="gap:8px">
            @for (p of participantes(); track p.u) { <div class="row"><span [spWho]="p.u === 'sis' ? null : +p.u"></span><span class="sp"></span><span class="xs muted">{{ p.n }}</span></div> }
          </div>
        </section>
      </aside>
    </div>
  `,
})
export class LineaTiempo {
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly menus = inject(Menus);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  readonly eventos = input<EventoDto[]>([]);
  readonly codigo = input('');
  readonly proxima = input<{ fecha: string; hora?: string; titulo: string; tipo: string } | null>(null);
  readonly documentos = input<DocumentoDto[]>([]);
  readonly tramites = input<TramiteFila[]>([]);
  protected readonly GRUPOS = GRUPOS;
  protected readonly fd = fd;
  protected readonly claseEvento = claseEvento;

  protected readonly q = signal('');
  protected readonly usuario = signal('');
  protected readonly orden = signal<'desc' | 'asc'>('desc');
  protected readonly grupo = signal(0);
  protected readonly abiertos = signal(new Set<number>());

  /** Eventos en orden cronológico, numerados; el futuro (próxima actividad) al final. */
  protected readonly evs = computed<Ev[]>(() => {
    const hoy = hoyIso();
    const l: Ev[] = this.eventos().map((e, i) => {
      const d = e.fechaHora.slice(0, 10);
      const h = hora(e.fechaHora);
      const u = e.usuarioId ?? null;
      const extra: [string, string][] = [
        ['Fecha y hora', `${fdl(d)}${h ? ', ' + h : ''}`],
        ['Registrado por', u ? this.cat.usuario(u)?.nombre ?? this.cat.nombreCorto(u) : 'sissol (proceso automático)'],
        ['Origen', e.categoria === 'sis' ? 'sissol' : 'SISPROJ'],
        ['Evento', '#' + String(i + 1).padStart(4, '0')],
      ];
      try {
        const det = e.detalle ? (JSON.parse(e.detalle) as Record<string, unknown>) : null;
        if (det) Object.entries(det).forEach(([k, v]) => extra.push([k, String(v)]));
      } catch {
        /* detalle sin formato */
      }
      return { n: i + 1, d, h, c: e.categoria, tp: e.tipo, t: e.titulo, ds: e.descripcion ?? '', u, st: e.estado ?? 'Registrado', doc: e.documento, ref: e.referencia, fut: d > hoy, extra };
    });
    const p = this.proxima();
    if (p && !l.some(x => x.fut)) {
      const n = l.length + 1;
      l.push({ n, d: p.fecha, h: p.hora ?? '', c: 'aud', tp: 'Próxima actividad', t: p.titulo, ds: p.tipo, u: null, st: 'Pendiente', fut: true,
        extra: [['Fecha y hora', `${fdl(p.fecha)}${p.hora ? ', ' + p.hora : ''}`], ['Origen', 'SISPROJ'], ['Evento', '#' + String(n).padStart(4, '0')]] });
    }
    return l.sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h));
  });
  protected readonly pasados = computed(() => this.evs().filter(x => !x.fut));
  protected readonly duracion = computed(() => {
    const p = this.pasados();
    return p.length ? Math.max(1, dd(p[p.length - 1].d) - dd(this.evs()[0].d)) : 0;
  });
  protected readonly usuarios = computed(() => [...new Set(this.evs().map(x => (x.u ? String(x.u) : 'sis')))]);
  protected readonly participantes = computed(() => this.usuarios().map(u => ({ u, n: this.evs().filter(x => (x.u ? String(x.u) : 'sis') === u).length })));
  protected readonly porTipo = computed(() =>
    Object.entries(TLK).map(([c, k]) => ({ c, k, n: this.evs().filter(x => x.c === c).length })).filter(t => t.n),
  );
  protected readonly vista = computed(() => {
    const g = GRUPOS[this.grupo()][1];
    const t = normalizar(this.q());
    const u = this.usuario();
    const l = this.evs()
      .filter(x => (!g || g.includes(x.c)) && (!u || (x.u ? String(x.u) : 'sis') === u) && (!t || normalizar(x.t + x.ds + x.tp + (x.doc ?? '') + (x.ref ?? '')).includes(t)))
      .sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h) * (this.orden() === 'desc' ? -1 : 1));
    let mes = '';
    return l.map(e => {
      const f = pd(e.d);
      const m = MESL[f.getMonth()] + ' ' + f.getFullYear();
      const nuevo = m !== mes;
      mes = m;
      return { n: e.n, e, mes: nuevo ? m : '' };
    });
  });

  protected tipo(c: string) {
    return TLK[c] ?? TLK['exp'];
  }

  protected cuenta(i: number): number {
    const g = GRUPOS[i][1];
    return this.evs().filter(x => !g || g.includes(x.c)).length;
  }

  protected alternar(n: number): void {
    const s = new Set(this.abiertos());
    if (s.has(n)) s.delete(n);
    else s.add(n);
    this.abiertos.set(s);
  }

  protected todos(si: boolean): void {
    this.abiertos.set(si ? new Set(this.evs().map(x => x.n)) : new Set());
  }

  protected limpiar(): void {
    this.q.set('');
    this.grupo.set(0);
    this.usuario.set('');
  }

  protected abrirDoc(e: Ev): void {
    const doc = this.documentos().find(x => x.nombre === e.doc && x.archivoId);
    if (doc?.archivoId) {
      const id = doc.archivoId;
      this.dialogos.abrir(VisorVentana, { nombre: doc.nombre, cargar: () => this.api.archivo(this.codigo(), id) }, { pestana: doc.nombre, icono: 'eye' });
      return;
    }
    const t = this.tramites().find(x => x.numeroTramite === e.ref) ?? this.tramites()[0];
    if (t) {
      this.dialogos.abrir(VistaTramite, { emtrId: t.emtrId }, { pestana: 'Trámite ' + t.numeroTramite, icono: 'inbox' });
    } else {
      this.avisos.error('Documento no disponible', e.doc);
    }
  }

  protected abrirRef(ref: string, ev: Event): void {
    ev.preventDefault();
    const t = this.tramites().find(x => x.numeroTramite === ref);
    if (t) {
      this.dialogos.abrir(VistaTramite, { emtrId: t.emtrId }, { pestana: 'Trámite ' + ref, icono: 'inbox' });
    }
  }

  protected exportar(ev: MouseEvent): void {
    const bajar = async (f: 'pdf' | 'xlsx') => {
      try {
        const r = await this.api.exportarHistorial(this.codigo(), f);
        guardarArchivo(r.blob, r.nombre);
        this.avisos.ok('Historial exportado', r.nombre);
      } catch (e) {
        this.avisos.error('No se exportó el historial', mensajeError(e));
      }
    };
    this.menus.abrir(ev.currentTarget as HTMLElement, [
      { texto: 'Historial completo (PDF)', icono: 'pdf', accion: () => void bajar('pdf') },
      { texto: 'Hoja de seguimiento (Excel)', icono: 'file', accion: () => void bajar('xlsx') },
    ], { derecha: true });
  }
}
