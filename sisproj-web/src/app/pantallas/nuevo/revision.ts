import { Component, computed, inject, input, output } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { fd, pl } from '../../nucleo/formato/formato';
import { esCausa } from '../../nucleo/formularios/campos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Who } from '../../nucleo/ui/presentacion';
import { valorCampo } from '../expediente/vista-expediente';
import { FilaExterno, FilaTramite, codigoCategoria } from './filas';
import { ModeloAsistente, PASOS } from './modelo';
import { PasoDatos, PasoDocs, PasoOrigen, PasoPartes, PasoPlazos, VistasPrevias } from './pasos';

/** Un recuadro de la revisión con su «Editar». */
@Component({
  selector: 'section[spSecRev]',
  imports: [Icono],
  host: { class: 'pnl' },
  template: `
    <div class="pnl-h">
      <h3><svg [spIc]="icono()"></svg>{{ titulo() }}@if (n() != null) { <span class="n">{{ n() }}</span> }</h3>
      <div class="acts"><button type="button" class="btn ghost xs" (click)="editar.emit()"><svg spIc="edit"></svg>Editar</button></div>
    </div>
    <div class="pnl-b"><ng-content /></div>
  `,
})
export class SecRev {
  readonly titulo = input.required<string>();
  readonly icono = input.required<string>();
  readonly n = input<number | null>(null);
  readonly editar = output<void>();
}

/**
 * Paso 6 · Revisión y guardado: todo lo registrado, en el orden de los pasos, en dos columnas (pasos 1-2 | pasos 3-5).
 * «Editar» abre los campos de ese paso en una ventana encima (sin volver a los pasos).
 */
@Component({
  selector: 'div[spPasoRevision]',
  imports: [Icono, Who, SecRev, FilaTramite, FilaExterno],
  template: `
    @let w = m().w();
    @if (faltan().length) {
      <div class="alert bad mb12"><svg spIc="alert"></svg>
        <div><div class="at">Faltan datos obligatorios</div>
          <ul class="small" style="margin:4px 0 0;padding-left:16px">
            @for (x of faltan(); track $index) { <li><a href="#" (click)="$event.preventDefault(); editar.emit(x[0])">{{ x[1] }}</a></li> }
          </ul>
        </div>
      </div>
    }
    <div class="wz-rev wz-rev2">
      <section spSecRev class="mb12 wz-org wz-big" [titulo]="pasos[0][1]" icono="rows" (editar)="editar.emit(0)">
        @if (w.sis) {
          <div class="sec-title">Trámite sissol de origen</div>
          <div spFilaTramite class="mb16" [t]="w.sis" (ver)="vp.tramite(w.sis)"></div>
        } @else if (w.correo) {
          <div class="sec-title">Documento externo de origen</div>
          <div spFilaExterno class="mb16" [d]="w.correo" (ver)="vp.externo(w.correo)"></div>
        } @else {
          <div class="sec-title">Documento externo</div>
          <dl class="dl" style="margin-bottom:16px">
            <div><dt>Nº de oficio</dt><dd>@if (w.extOfi.trim()) { <span class="mono b">{{ w.extOfi.trim() }}</span> } @else { <span class="falta">Falta</span> }</dd></div>
            <div><dt>Remitente o entidad externa</dt><dd>@if (w.extDe.trim()) { {{ w.extDe.trim() }} } @else { <span class="falta">Falta</span> }</dd></div>
            <div><dt>Correo del remitente</dt><dd>@if (w.extEm.trim()) { <span class="mono">{{ w.extEm.trim() }}</span> } @else { <span class="muted">—</span> }</dd></div>
            <div><dt>Fecha de recepción</dt><dd>{{ fd(w.rec) }}</dd></div>
          </dl>
        }
        <div class="sec-title">Clasificación jurídica</div>
        <dl class="dl wz-dl2">
          @for (x of clasif(); track x[0]) {
            <div><dt>{{ x[0] }}</dt><dd>@if (x[1] === null) { <span class="falta">Falta</span> } @else { {{ x[1] }} }</dd></div>
          }
        </dl>
      </section>
      <div class="wz-rev2-a">
        <section spSecRev class="mb12 wz-dat wz-big" [titulo]="pasos[1][1]" icono="form" (editar)="editar.emit(1)">
          <dl class="dl">
            <div><dt>{{ m().campoCausa() ? 'Número de causa' : 'Nº de causa o referencia / Expediente Fiscal' }}</dt>
              <dd>@if (m().causa()) { <span class="mono b">{{ m().causa() }}</span> } @else if (m().campoCausa()?.req) { <span class="falta">Falta</span> } @else { <span class="muted">Pendiente de asignar</span> }</dd></div>
            <div><dt>Prioridad</dt><dd>{{ w.prio }}</dd></div>
            <div style="grid-column:1/-1"><dt>Título del expediente</dt><dd>{{ m().asunto() }}</dd></div>
          </dl>
          @if (campos().length) {
            <div class="divider"></div>
            <dl class="dl">
              @for (f of campos(); track f.k) {
                @if (f.secT) { <div class="sec-title" style="grid-column:1/-1;margin:4px 0 -6px">{{ f.secT }}</div> }
                <div [style.grid-column]="f.t === 'textarea' ? '1/-1' : null"><dt>{{ f.l }}</dt>
                  <dd>@if (valor(f.k, f.t); as v) { {{ v }} } @else if (f.req) { <span class="falta">Falta</span> } @else { <span class="muted">—</span> }</dd></div>
              }
            </dl>
          }
        </section>
        <div class="wz-rev2-b">
          <section spSecRev class="mb12" [titulo]="pasos[2][1]" icono="users" [n]="w.partes.length" (editar)="editar.emit(2)">
            @if (w.partes.length) { <div class="small"><b>{{ pl(w.partes.length, 'parte registrada', 'partes registradas') }}</b></div> }
            @else { <div class="small muted">Sin partes registradas.</div> }
          </section>
          <section spSecRev class="mb12" [titulo]="pasos[3][1]" icono="calendar" (editar)="editar.emit(3)">
            <dl class="dl">
              <div><dt>Responsable</dt><dd>@if (w.resp) { <span [spWho]="w.resp"></span> } @else { <span class="falta">Falta</span> }</dd></div>
              <div><dt>Fecha de apertura</dt><dd>{{ fd(w.ap) }}</dd></div>
              <div><dt>Fecha de recepción</dt><dd>{{ fd(w.rec) }}</dd></div>
            </dl>
            <div class="divider"></div>
            <div class="sec-title">Fechas importantes y plazos</div>
            @if (w.fechas.length) {
              <div class="small"><b>{{ pl(w.fechas.length, 'plazo registrado', 'plazos registrados') }}</b>
                @if (sinFecha()) { <span class="falta"> · {{ sinFecha() }} sin fecha límite</span> }</div>
            } @else {
              <div class="small muted">Sin plazos registrados.</div>
            }
          </section>
          <section spSecRev class="mb12" [titulo]="pasos[4][1]" icono="clip" [n]="m().docsRevision().length" (editar)="editar.emit(4)">
            @if (m().docsRevision().length) {
              <div class="small"><b>{{ pl(m().docsRevision().length, 'documento adjunto', 'documentos adjuntos') }}</b><span class="muted"> · {{ docsDet() }}</span></div>
            } @else {
              <div class="small muted">Sin documentos adjuntos.</div>
            }
          </section>
        </div>
      </div>
    </div>
  `,
})
export class PasoRevision {
  readonly m = input.required<ModeloAsistente>();
  readonly editar = output<number>();
  private readonly cat = inject(CatalogoServicio);
  protected readonly vp = new VistasPrevias(inject(Dialogos));
  protected readonly pasos = PASOS;
  protected readonly fd = fd;
  protected readonly pl = pl;
  protected readonly faltan = computed(() => this.m().faltan());
  protected readonly campos = computed(() => this.m().campos().filter(f => !esCausa(f)));
  protected readonly sinFecha = computed(() => this.m().w().fechas.filter(f => !f.d).length);

  /** [rótulo, valor] de la clasificación (null = falta). */
  protected readonly clasif = computed<[string, string | null][]>(() => {
    const m = this.m();
    const w = m.w();
    const p = m.proceso();
    const g = m.grupo();
    const s = m.subproceso();
    const c = this.cat.categoria(w.subcat);
    const req = m.clasifReq().map(r => r[0]);
    const out: [string, string | null][] = [
      ['Proceso jurídico', p ? `${p.numero} · ${p.nombre}` : null],
      ['Grupo', g ? `${g.codigo}. ${g.nombre}` : null],
      ['Subproceso', s ? `${s.codigo}. ${s.nombre}` : null],
      ['Categoría específica', c ? `${codigoCategoria(this.cat, w.cat, w.subcat)}. ${c.nombre}` : req.includes('subcat') ? null : 'No aplica'],
    ];
    const et = m.etiquetaSeg();
    if (et) {
      out.push([et, w.seg || null]);
    }
    return out;
  });

  protected readonly docsDet = computed(() => {
    const n: Record<string, number> = {};
    this.m().docsRevision().forEach(d => (n[d.o] = (n[d.o] || 0) + 1));
    return Object.entries(n).map(([o, k]) => `${k} ${o === 'sissol' ? 'de sissol' : o === 'Cargado' ? (k === 1 ? 'cargado' : 'cargados') : 'del documento externo'}`).join(' · ');
  });

  protected valor(k: string, t: string): string {
    const v = String(this.m().w().f[k] ?? '').trim();
    return v ? valorCampo(t, v) : v;
  }
}

/** Datos de la ventana «Editar»: el asistente y el paso. */
export interface DatosEditar {
  m: ModeloAsistente;
  paso: number;
}

/**
 * Paso 6 · «Editar»: los campos del paso en una ventana encima de la revisión. «Actualizar cambios» los deja; la X, Esc o
 * cerrarla desde su pestaña dejan todo como estaba (se guarda una copia al abrir).
 */
@Component({
  selector: 'sp-editar-paso',
  imports: [MdlH, Icono, PasoOrigen, PasoDatos, PasoPartes, PasoPlazos, PasoDocs],
  host: { class: 'mdl xl wz-mdl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="'Editar · ' + nombre"></div>
    <div class="mdl-b">
      @switch (d.datos.paso) {
        @case (0) { <div id="wz-mroot" spPasoOrigen [m]="d.datos.m"></div> }
        @case (1) { <div id="wz-mroot" spPasoDatos [m]="d.datos.m" [modal]="true"></div> }
        @case (2) { <div id="wz-mroot" spPasoPartes [m]="d.datos.m" [modal]="true"></div> }
        @case (3) { <div id="wz-mroot" spPasoPlazos [m]="d.datos.m" [modal]="true"></div> }
        @case (4) { <div id="wz-mroot" spPasoDocs [m]="d.datos.m" [modal]="true"></div> }
      }
    </div>
    <div class="mdl-f"><button type="button" class="btn" (click)="actualizar()"><svg spIc="check"></svg>Actualizar cambios</button></div>
  `,
})
export class EditarPaso {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosEditar, boolean>;
  protected readonly nombre = PASOS[this.d.datos.paso][1];
  private readonly copia = this.d.datos.m.w();

  constructor() {
    const m = this.d.datos.m;
    m.cambiar({ err: {} });
    this.d.titulo.set('Editar · ' + this.nombre);
    // la X, Esc o cerrarla desde su pestaña = cancelar
    this.d.antesDeCerrar = () => {
      m.w.set({ ...this.copia, err: {} });
      return true;
    };
  }

  protected actualizar(): void {
    const m = this.d.datos.m;
    if (!m.validar(this.d.datos.paso)) {
      setTimeout(() => document.querySelector('.wz-mdl .fld.invalid, .wz-mdl .bad')?.scrollIntoView({ block: 'center' }), 0);
      return;
    }
    m.cambiar({ err: {} });
    this.d.cerrar(true);
  }
}
