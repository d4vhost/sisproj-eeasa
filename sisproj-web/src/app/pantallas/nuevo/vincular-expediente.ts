import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ExpedienteFila, ExternoDto, TramiteFila } from '../../nucleo/api/modelos';
import { Contadores } from '../../nucleo/api/notificaciones.api';
import { fd, normalizar, pl } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Paginador, Vacio } from '../../nucleo/ui/presentacion';
import { VistaExpediente } from '../expediente/vista-expediente';
import { DocumentoExterno } from '../externos/documento-externo';
import { VistaTramite } from '../sissol/vista-tramite';
import { FilaExterno, FilaTramite } from './filas';

export interface DatosVincular {
  /** Trámite sissol a vincular. */
  tramite?: TramiteFila;
  /** O documento externo a vincular. */
  externo?: ExternoDto;
  /** Expediente ya marcado (posible coincidencia). */
  sel?: string | null;
  info?: string;
}

const POR_PAGINA = 5;

/**
 * Buscador único para vincular un trámite sissol o un documento externo a un expediente (activo o archivado): por código,
 * Nº de causa, asunto, personas, y por los trámites y documentos externos que ya tiene vinculados. Clic en la fila = se elige;
 * el ojo (o doble clic) abre el expediente. Tipo de relación obligatorio. Responde el código del expediente.
 */
@Component({
  selector: 'sp-vincular-expediente',
  imports: [MdlH, Icono, Paginador, Vacio, FilaTramite, FilaExterno],
  host: { class: 'mdl xl vinc mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="titulo"></div>
    <div class="mdl-b">
      @if (d.datos.tramite; as t) {
        <div class="small b mb8">Trámite a vincular</div>
        <div spFilaTramite class="mb12" [t]="t" (ver)="verTramite(t)"></div>
      } @else if (d.datos.externo; as c) {
        <div class="small b mb8">Documento a vincular</div>
        <div spFilaExterno class="mb12" [d]="c" (ver)="verExterno(c)"></div>
      }
      @if (d.datos.info) { <div class="alert info mb12" style="padding:8px 12px"><svg spIc="info"></svg><div class="small">{{ d.datos.info }}</div></div> }
      <div class="small b mb8">Expediente al que se vincula</div>
      <section class="pnl vl-box" [class.vl-err]="faltaExp()">
        <div class="toolbar">
          <div class="inp-ic" style="flex:1 1 auto;width:auto">
            <svg spIc="search"></svg>
            <input class="inp" placeholder="Código, Nº de causa, asunto, persona, trámite sissol o remitente…" autocomplete="off" aria-label="Buscar expediente"
                   [value]="q()" (input)="buscar($any($event.target).value)" />
          </div>
        </div>
        @if (lista().length) {
          <div class="tbl-wrap" [style.min-height.px]="alto() || null">
            <table class="tbl compact vl-tbl">
              <colgroup><col style="width:34px" /><col style="width:132px" /><col /><col style="width:168px" /><col style="width:190px" /><col style="width:150px" /><col style="width:76px" /></colgroup>
              <thead><tr><th></th><th>Código</th><th>Asunto</th><th>Nº de causa</th><th>Tipo de proceso</th><th>Estado · Responsable</th><th class="acts">Acciones</th></tr></thead>
              <tbody>
                @for (e of vista(); track e.codigo) {
                  <tr [class.sel]="sel() === e.codigo" [title]="'Clic para elegir el expediente ' + e.codigo + ' · doble clic para verlo'"
                      (click)="elegir(e, $event)" (dblclick)="ver(e.codigo, $event)">
                    <td class="vl-rd"><input type="radio" name="vl" [value]="e.codigo" [checked]="sel() === e.codigo" [attr.aria-label]="'Elegir el expediente ' + e.codigo" /></td>
                    <td><span class="code">{{ e.codigo }}</span><div class="sub2 ellipsis">{{ e.codigo === d.datos.sel ? 'Posible coincidencia' : fd(e.fechaApertura) }}</div></td>
                    <td>
                      <div class="ellipsis" [title]="e.asunto">{{ e.asunto }}</div>
                      <div class="sub2 ellipsis vl-via">
                        @if (via(e); as v) { {{ v[0] }} <span class="mono">{{ v[1] }}</span> }
                        @else if (e.tramites.length || e.numExternos) { <svg spIc="link"></svg>{{ origen(e) }} }
                        @else { Sin trámite sissol ni documento externo }
                      </div>
                    </td>
                    <td><div class="mono small ellipsis" [title]="e.numCausa || ''">{{ e.numCausa || '—' }}</div></td>
                    <td><div class="ellipsis">{{ cat.proceso(e.procesoId)?.nombre }}</div><div class="sub2 ellipsis" [title]="cat.grupo(e.grupoId)?.nombre || ''">{{ cat.grupo(e.grupoId)?.nombre }}</div></td>
                    <td><div class="ellipsis">{{ e.estado }}</div><div class="sub2 ellipsis">{{ cat.nombreCorto(e.responsableId) }}</div></td>
                    <td class="acts"><button type="button" class="btn sm icon ghost" [title]="'Ver el expediente ' + e.codigo" [attr.aria-label]="'Ver el expediente ' + e.codigo" (click)="ver(e.codigo, $event)"><svg spIc="eye"></svg></button></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="lista().length" que="expedientes" singular="expediente" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
        } @else if (cargado()) {
          <div class="vl-vacio" [style.min-height.px]="alto() ? alto() + 38 : null"><sp-vacio icono="search" titulo="Sin coincidencias" /></div>
        }
      </section>
      <div class="fgrid mt12">
        <div class="fld c6" [class.invalid]="faltaRel()">
          <label for="vl-rel">Tipo de relación <span class="req">*</span></label>
          <select class="sel" id="vl-rel" (change)="relacion.set($any($event.target).value); faltaRel.set(false)">
            <option value="">Seleccione el tipo de relación</option>
            @for (r of cat.lista('relaciones'); track r) { <option [value]="r" [selected]="relacion() === r">{{ r }}</option> }
          </select>
          <div class="err"><svg spIc="alert"></svg>Seleccione el tipo de relación.</div>
        </div>
        <div class="fld c6"><label for="vl-nota">Nota (opcional)</label><input class="inp" id="vl-nota" placeholder="Ej.: convocatoria a audiencia" (input)="nota = $any($event.target).value" /></div>
      </div>
      <div class="alert warn mt12" [class.hide]="!archivado()"><svg spIc="alert"></svg><div class="small"><b>Expediente archivado.</b> Al vincular se le solicitará reabrirlo.</div></div>
    </div>
    <div class="mdl-f">
      <span class="muted small">@if (sel()) { Seleccionado: <b class="mono">{{ sel() }}</b> } @else { Seleccione un expediente }</span>
      <span class="sp"></span>
      <button type="button" class="btn" [disabled]="enviando()" (click)="vincular()"><svg spIc="link"></svg>Vincular</button>
    </div>
  `,
})
export class VincularExpediente {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosVincular, string>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly dialogos = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  private readonly cont = inject(Contadores);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly titulo = this.d.datos.tramite ? 'Vincular a un expediente existente' : 'Vincular documento externo';
  protected readonly porPagina = POR_PAGINA;
  protected readonly q = signal('');
  protected readonly todos = signal<ExpedienteFila[]>([]);
  protected readonly cargado = signal(false);
  protected readonly pagina = signal(1);
  protected readonly sel = signal<string | null>(this.d.datos.sel ?? null);
  protected readonly relacion = signal('');
  protected readonly faltaExp = signal(false);
  protected readonly faltaRel = signal(false);
  protected readonly enviando = signal(false);
  /** Alto de una página llena: la ventana no cambia de alto al pasar de página ni al buscar. */
  protected readonly alto = signal(0);
  protected nota = '';
  private tq: ReturnType<typeof setTimeout> | undefined;
  protected readonly fd = fd;

  /** La posible coincidencia (y la ya marcada) van primero. */
  protected readonly lista = computed(() => {
    const top = (c: string) => c === this.d.datos.sel;
    return [...this.todos()].sort((a, b) => (top(b.codigo) ? 1 : 0) - (top(a.codigo) ? 1 : 0));
  });
  protected readonly vista = computed(() => this.lista().slice((this.pagina() - 1) * POR_PAGINA, this.pagina() * POR_PAGINA));
  protected readonly archivado = computed(() => this.todos().find(e => e.codigo === this.sel())?.estado === 'Archivado');

  constructor() {
    this.d.titulo.set('Vincular · ' + (this.d.datos.tramite?.numeroTramite ?? this.d.datos.externo?.numOficio ?? ''));
    void this.cat.cargar();
    void this.cargar();
  }

  async cargar(): Promise<void> {
    try {
      this.todos.set(await this.api.buscar(this.q()));
      this.cargado.set(true);
      const n = Math.max(1, Math.ceil(this.todos().length / POR_PAGINA));
      if (this.pagina() > n) {
        this.pagina.set(n);
      }
      if (!this.alto() && this.vista().length === POR_PAGINA) {
        afterNextRender(() => this.alto.set(this.el.querySelector<HTMLElement>('.vl-box .tbl-wrap')?.offsetHeight ?? 0), { injector: this.injector });
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudieron buscar los expedientes'));
    }
  }

  protected buscar(v: string): void {
    this.q.set(v);
    this.pagina.set(1);
    clearTimeout(this.tq);
    this.tq = setTimeout(() => void this.cargar(), 200);
  }

  /** Por qué apareció un expediente cuando lo encontró un trámite o un documento externo ya vinculado. */
  protected via(e: ExpedienteFila): [string, string] | null {
    const t = normalizar(this.q());
    if (!t || normalizar([e.codigo, e.asunto, e.numCausa].join(' ')).includes(t)) {
      return null;
    }
    const tr = e.tramites.find(x => normalizar(x).includes(t));
    if (tr) {
      return ['Encontrado por el trámite sissol', tr];
    }
    const of = e.oficios.find(x => normalizar(x).includes(t));
    return of ? ['Encontrado por el documento', of] : null;
  }

  protected origen(e: ExpedienteFila): string {
    return [e.tramites.length ? pl(e.tramites.length, 'trámite sissol', 'trámites sissol') : '', e.numExternos ? pl(e.numExternos, 'documento externo', 'documentos externos') : '']
      .filter(Boolean).join(' · ');
  }

  protected elegir(e: ExpedienteFila, ev: MouseEvent): void {
    if ((ev.target as HTMLElement).closest('button')) {
      return;
    }
    this.sel.set(e.codigo);
    this.faltaExp.set(false);
  }

  protected ver(codigo: string, ev: MouseEvent): void {
    ev.stopPropagation();
    if ((ev.type === 'dblclick') && (ev.target as HTMLElement).closest('button,input')) {
      return;
    }
    getSelection()?.removeAllRanges();
    this.dialogos.abrir(VistaExpediente, codigo, { pestana: 'Expediente ' + codigo, icono: 'folder' });
  }

  protected verTramite(t: TramiteFila): void {
    this.dialogos.abrir(VistaTramite, { emtrId: t.emtrId }, { pestana: 'Trámite ' + t.numeroTramite, icono: 'inbox' });
  }

  protected verExterno(c: ExternoDto): void {
    this.dialogos.abrir(DocumentoExterno, { codigo: c.codigo, soloVer: true }, { icono: 'inbox' });
  }

  protected async vincular(): Promise<void> {
    const cod = this.sel();
    const r = this.relacion();
    this.faltaExp.set(!cod);
    this.faltaRel.set(!r);
    if (!cod || !r) {
      return;
    }
    if (this.archivado()) {
      const ok = await this.dialogos.confirmar({
        titulo: 'Reabrir expediente archivado',
        mensaje: `El expediente ${cod} está archivado. ¿Desea reabrirlo y vincular? La reapertura quedará registrada en la trazabilidad.`,
        ok: 'Reabrir y vincular',
      });
      if (!ok) {
        return;
      }
    }
    this.enviando.set(true);
    try {
      if (this.archivado()) {
        await this.api.reabrir(cod);
      }
      const t = this.d.datos.tramite;
      const c = this.d.datos.externo;
      if (t) {
        await this.api.vincularTramite(cod, t.emtrId, r);
        this.avisos.ok('Trámite vinculado', `${t.numeroTramite} → ${cod}`);
      } else if (c) {
        await this.api.vincularExterno(cod, c.codigo, r);
        this.avisos.ok('Documento vinculado', `${c.codigo} → ${cod}`);
      }
      this.cont.refrescar();
      this.d.cerrar(cod);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo vincular'));
    } finally {
      this.enviando.set(false);
    }
  }
}
