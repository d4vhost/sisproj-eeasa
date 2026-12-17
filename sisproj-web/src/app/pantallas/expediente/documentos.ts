import { Component, computed, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { DocumentoDto } from '../../nucleo/api/modelos';
import { dd, fd, fdt, hora, hoyIso, pl, tamano } from '../../nucleo/formato/formato';
import { Avisos } from '../../nucleo/ui/avisos';
import { ArchivoCargado, Carga } from '../../nucleo/ui/carga';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { claseSissol } from '../../nucleo/ui/presentacion';
import { SelOtro } from '../../nucleo/ui/sel-otro';
import { FuenteDocumento, Visor } from '../../nucleo/ui/visor';
import { VistaTramite } from '../sissol/vista-tramite';
import { ExpedienteCtx } from './contexto';
import { DatosCtx, VincularTramite } from './dialogos-exp';
import { FilaDs, ListaDs } from './lista-ds';

/** «Hoy», «Ayer», «Hace 5 días». */
export function haceTx(d?: string | null): string {
  if (!d) return '';
  const n = -dd(d);
  return n === 0 ? 'Hoy' : n === 1 ? 'Ayer' : n > 1 ? `Hace ${n} días` : `En ${pl(-n, 'día')}`;
}

/** PDF, Word, Excel, Correo, Imagen… por la extensión. */
export function tipoArchivo(n: string): string {
  const x = (String(n).split('.').pop() || '').toLowerCase();
  return ({ pdf: 'PDF', doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', eml: 'Correo', msg: 'Correo', jpg: 'Imagen', jpeg: 'Imagen', png: 'Imagen' } as Record<string, string>)[x] || x.toUpperCase() || 'Archivo';
}

export function origenDoc(d: DocumentoDto): string {
  if (d.origen === 'EXTERNO') return /correo/i.test(d.medio ?? '') ? 'Correo empresarial' : 'Documento externo';
  return d.medio || 'Carga manual';
}

const revision = (s: string) => (s === 'REVISADO' ? 'Revisado' : s === 'OBSERVADO' ? 'Observado' : 'Por revisar');

/** «Documentos adjuntos»: trámites sissol vinculados | documentos externos, lado a lado. */
@Component({
  selector: 'sp-xp-documentos',
  imports: [ListaDs],
  host: { class: 'xf xf-sc xf-2' },
  template: `
    <section spListaDs titulo="Trámites sissol vinculados" icono="inbox" [n]="(x.det()?.tramites ?? []).length" boton="Vincular trámite" botonIcono="link" [botonOff]="!x.puede()"
             ph="Buscar trámite…" nada="Sin trámites sissol vinculados." singular="trámite" plural="trámites"
             [columnas]="COL_SIS" [filas]="sis()" (accion)="vincular()" (abrir)="verTramite(+$event)" (actualizar)="x.recargar()"></section>
    <section spListaDs titulo="Documentos externos" icono="file" [n]="x.externos().length" boton="Registrar documento" botonIcono="upload" [botonOff]="!x.puede()"
             ph="Buscar documento…" nada="Sin documentos externos." singular="documento" plural="documentos"
             [columnas]="COL_EXT" [filas]="ext()" (accion)="registrar()" (abrir)="verDocumento(+$event)" (actualizar)="x.recargar()"></section>
  `,
})
export class TabDocumentos {
  protected readonly x = inject(ExpedienteCtx);
  private readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly dialogos = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  protected readonly COL_SIS: [string, number?][] = [['Trámite', 130], ['Ingreso', 88], ['Asunto · Solicitante'], ['Estado sissol', 162]];
  protected readonly COL_EXT: [string, number?][] = [['Documento'], ['Recepción', 92], ['Origen', 140], ['Responsable', 124], ['Revisión', 112]];

  protected readonly sis = computed<FilaDs[]>(() =>
    (this.x.det()?.tramites ?? []).map(t => ({
      id: t.emtrId,
      titulo: 'Doble clic para ver el trámite',
      hay: [t.numeroTramite, t.numeroOficio, t.asunto, t.solicitante].join(' '),
      celdas: [
        { a: t.numeroTramite, ac: 'code', b: t.numeroOficio || 'Sin N. Oficio', bc: 'mono' },
        { a: fd(t.fechaIngreso), b: hora(t.fechaIngreso) },
        { a: t.asunto ?? '', b: t.solicitante ?? '', t: t.asunto },
        { a: t.estadoCalculado ?? '—', bdg: claseSissol(t.estadoCalculado), bi: 'clip', b2: pl(t.numAdjuntos, 'adjunto') },
      ],
    })),
  );
  protected readonly ext = computed<FilaDs[]>(() =>
    this.x.externos().map(d => {
      const quien = d.responsableId ? this.cat.nombreCorto(d.responsableId) : d.subidoPor || 'sissol (automático)';
      return {
        id: d.id,
        titulo: 'Doble clic para ver el documento',
        hay: [d.nombre, d.tipoDocumento, origenDoc(d), d.actuacion, quien].join(' '),
        celdas: [
          { a: d.nombre, b: `${d.tipoDocumento ?? 'Documento'}${d.bytes ? ' · ' + tamano(d.bytes) : ''}`, t: d.nombre },
          { a: fd(d.fecha), b: haceTx(d.fecha) },
          { a: origenDoc(d), b: d.actuacion ?? '', t: d.actuacion },
          { a: quien, b: this.cat.usuario(d.responsableId)?.cargo ?? '' },
          { a: revision(d.estadoRevision), bi: 'file', b2: `${tipoArchivo(d.nombre)} · ${pl(d.paginas || 1, 'pág.', 'pág.')}` },
        ],
      };
    }),
  );

  protected vincular(): void {
    this.dialogos.abrir(VincularTramite, { ctx: this.x }, { pestana: 'Vincular trámite · ' + this.x.codigo(), icono: 'inbox' });
  }

  protected registrar(): void {
    this.dialogos.abrir(RegistrarDocumento, { ctx: this.x }, { pestana: 'Registrar documento', icono: 'upload' });
  }

  protected async verTramite(emtrId: number): Promise<void> {
    const t = this.x.det()?.tramites.find(z => z.emtrId === emtrId);
    if (!t) return;
    const r = await this.dialogos.abrir<string>(VistaTramite, { emtrId, desvincular: this.x.puede() }, { pestana: 'Trámite ' + t.numeroTramite, icono: 'inbox' }).resultado;
    if (r !== 'desvincular') return;
    const ok = await this.dialogos.confirmar({
      titulo: 'Desvincular trámite',
      mensaje: `El trámite ${t.numeroTramite} volverá a la bandeja como «Sin vincular». La desvinculación queda registrada en la auditoría.`,
      ok: 'Desvincular',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.api.desvincularTramite(this.x.codigo(), emtrId);
      await this.x.recargar();
      this.avisos.ok('Trámite desvinculado', t.numeroTramite);
    } catch (e) {
      this.avisos.error('No se desvinculó el trámite', mensajeError(e));
    }
  }

  protected verDocumento(id: number): void {
    const d = this.x.externos().find(z => z.id === id);
    if (d) {
      this.dialogos.abrir(VistaDocumento, { ctx: this.x, doc: d }, { pestana: d.nombre, icono: 'file' });
    }
  }
}

// ====================================================================== registrar documento

/** «Registrar documento» del expediente: archivos, tipo, fecha de recepción, responsable y con qué se relaciona. */
@Component({
  selector: 'sp-registrar-documento',
  imports: [MdlH, Icono, Carga, SelOtro],
  host: { class: 'mdl lg mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Registrar documento"><div class="sub"><span class="mono">{{ x.codigo() }}</span></div></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c12" [class.invalid]="faltan()">
          <label>Archivo <span class="req">*</span></label>
          <sp-carga [sinTipo]="true" [(archivos)]="archivos" (cambio)="faltan.set(false)" />
          <div class="err"><svg spIc="alert"></svg>Seleccione al menos un archivo.</div>
        </div>
        <div class="fld c4">
          <label for="rd-t">Tipo de documento</label>
          <select class="sel" id="rd-t" (change)="tipo = $any($event.target).value">@for (t of tipos(); track t) {<option [value]="t" [selected]="tipo === t">{{ t }}</option>}</select>
        </div>
        <div class="fld c4"><label for="rd-d">Fecha de recepción</label><input class="inp" type="date" id="rd-d" [value]="fecha" (change)="fecha = $any($event.target).value" /></div>
        <div class="fld c4">
          <label for="rd-r">Responsable</label>
          <select class="sel" id="rd-r" (change)="resp = +$any($event.target).value">
            @for (o of cat.cargos(); track $index) {
              @if (o.id) { <option [value]="o.id" [selected]="resp === o.id">{{ o.nombre }} · {{ o.cargo }}</option> }
              @else { <option value="" disabled>{{ o.cargo }} · por designar</option> }
            }
          </select>
        </div>
        <div class="fld c12">
          <label>Relacionado con (actuación o trámite)</label>
          <sp-sel-otro lista="actividades" ph="Ej.: Contestación a la demanda" etiqueta="Relacionado con" [(valor)]="relacionado" />
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="enviando()" (click)="registrar()"><svg spIc="check"></svg>Registrar documento</button>
    </div>
  `,
})
export class RegistrarDocumento {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosCtx, boolean>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  protected readonly x = this.d.datos.ctx;
  protected readonly tipos = computed(() => this.cat.lista('tipos_doc'));
  protected readonly archivos = signal<ArchivoCargado[]>([]);
  protected readonly faltan = signal(false);
  protected readonly enviando = signal(false);
  protected tipo = this.cat.lista('tipos_doc')[0] ?? 'Documento de respaldo';
  protected fecha = hoyIso();
  protected resp = this.x.e()?.responsableId ?? 0;
  protected relacionado = '';

  protected async registrar(): Promise<void> {
    const l = this.archivos();
    if (!l.length) {
      this.faltan.set(true);
      return;
    }
    this.enviando.set(true);
    try {
      for (const a of l) {
        await this.api.cargarDocumento(this.x.codigo(), a.file, this.tipo, this.relacionado.trim() || 'Registro manual', undefined, this.fecha || undefined, this.resp || undefined);
      }
      await this.x.recargar();
      this.avisos.ok(l.length > 1 ? l.length + ' documentos registrados' : 'Documento registrado', this.x.codigo());
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se registró el documento', mensajeError(e));
      await this.x.recargar();
    } finally {
      this.enviando.set(false);
    }
  }
}

// ====================================================================== vista del documento

/**
 * Documento externo del expediente (doble clic): a la izquierda la información (documento, expediente, origen) y la lista de
 * documentos de ese mismo origen; a la derecha el documento. Al pie, «Desvincular documento» (si puede editar el expediente).
 */
@Component({
  selector: 'sp-vista-documento',
  imports: [MdlH, Icono, Visor],
  host: { class: 'mdl xl alto vis2 mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="d.datos.doc.nombre"></div>
    <div class="mdl-b">
      @let s = actual();
      <div class="row" style="align-items:flex-start;gap:16px;flex-wrap:wrap">
        <div class="sis-ficha vis-izq">
          <div class="sf-sec">
            <div class="sf-row"><span class="sf-k">Documento:</span><span class="sf-v">{{ s.nombre }}</span></div>
            <div class="sf-row"><span class="sf-k">Tipo:</span><span class="sf-v">{{ s.tipoDocumento || '—' }}</span></div>
            <div class="sf-row"><span class="sf-k">Archivo:</span><span class="sf-v">{{ tipoArchivo(s.nombre) }} · {{ pl(s.paginas || 1, 'pág.', 'pág.') }}{{ s.bytes ? ' · ' + tamano(s.bytes) : '' }}</span></div>
            <div class="sf-row"><span class="sf-k">Recepción:</span><span class="sf-v">{{ fd(s.fecha) }} · {{ haceTx(s.fecha) }}</span></div>
            <div class="sf-row"><span class="sf-k">Revisión:</span><span class="sf-v">{{ revision(s.estadoRevision) }}</span></div>
          </div>
          <div class="sf-sec">
            <div class="sf-row"><span class="sf-k">Expediente:</span><span class="sf-v mono">{{ x.codigo() }}</span></div>
            <div class="sf-row"><span class="sf-k">Asunto:</span><span class="sf-v">{{ x.e()?.asunto }}</span></div>
            <div class="sf-row"><span class="sf-k">Relacionado con:</span><span class="sf-v">{{ s.actuacion || '—' }}</span></div>
            <div class="sf-row"><span class="sf-k">Responsable:</span><span class="sf-v">{{ quien(s) }}</span></div>
          </div>
          @if (externo(); as c) {
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Origen:</span><span class="sf-v">{{ origenDoc(s) }}</span></div>
              <div class="sf-row"><span class="sf-k">Remitente:</span><span class="sf-v">{{ c.remitente }}</span></div>
              <div class="sf-row"><span class="sf-k">N. Oficio:</span><span class="sf-v mono">{{ c.numOficio || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">Asunto del documento:</span><span class="sf-v">{{ c.asunto }}</span></div>
              <div class="sf-row"><span class="sf-k">Recibido:</span><span class="sf-v">{{ fd(c.fechaRecepcion) }}</span></div>
            </div>
          } @else {
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Origen:</span><span class="sf-v">{{ origenDoc(s) }}</span></div>
              @if (s.fechaRegistro) { <div class="sf-row"><span class="sf-k">Registrado:</span><span class="sf-v">{{ fdt(s.fechaRegistro) }} · {{ s.subidoPor || '—' }}</span></div> }
            </div>
          }
          <div class="sf-sec">
            <div class="sf-k mb4">{{ externo() ? 'Adjuntos del documento externo en este expediente' : 'Documento' }}:</div>
            <ol class="sf-list sf-adj">
              @for (g of grupo(); track g.id; let i = $index) {
                <li class="click" [class.pv-on]="i === sel()" (click)="sel.set(i)">{{ g.nombre }} <span class="muted">· {{ fd(g.fecha) }}</span></li>
              }
            </ol>
          </div>
        </div>
        <div class="pnl vis-der">
          <div class="pnl-h"><h3><svg spIc="eye"></svg>{{ s.nombre }}</h3></div>
          <sp-visor [fuente]="fuente()" />
        </div>
      </div>
    </div>
    @if (x.activo()) {
      <div class="mdl-f"><span class="sp"></span><button type="button" class="btn" [disabled]="enviando()" (click)="desvincular()"><svg spIc="link"></svg>Desvincular documento</button></div>
    }
  `,
})
export class VistaDocumento {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ ctx: ExpedienteCtx; doc: DocumentoDto }, boolean>;
  private readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  protected readonly x = this.d.datos.ctx;
  protected readonly fd = fd;
  protected readonly fdt = fdt;
  protected readonly pl = pl;
  protected readonly tamano = tamano;
  protected readonly haceTx = haceTx;
  protected readonly tipoArchivo = tipoArchivo;
  protected readonly origenDoc = origenDoc;
  protected readonly revision = revision;
  protected readonly enviando = signal(false);
  protected readonly externo = computed(() => {
    const c = this.d.datos.doc.documentoExternoCodigo;
    return c ? this.x.det()?.externos.find(e => e.codigo === c) ?? null : null;
  });
  /** Los documentos del mismo origen (los adjuntos del mismo documento externo) o solo este. */
  protected readonly grupo = computed(() => {
    const d0 = this.d.datos.doc;
    const c = d0.documentoExternoCodigo;
    return c ? this.x.externos().filter(z => z.documentoExternoCodigo === c) : [d0];
  });
  protected readonly sel = signal(Math.max(0, this.grupo().findIndex(z => z.id === this.d.datos.doc.id)));
  protected readonly actual = computed(() => this.grupo()[this.sel()] ?? this.d.datos.doc);
  protected readonly fuente = computed<FuenteDocumento | null>(() => {
    const s = this.actual();
    const id = s.archivoId;
    return id ? { nombre: s.nombre, cargar: () => this.api.archivo(this.x.codigo(), id) } : null;
  });

  protected quien(s: DocumentoDto): string {
    const u = this.cat.usuario(s.responsableId);
    return u ? `${u.nombreCorto}${u.cargo ? ' · ' + u.cargo : ''}` : s.subidoPor || '—';
  }

  protected async desvincular(): Promise<void> {
    const s = this.actual();
    const c = this.externo();
    const ok = await this.dialogos.confirmar({
      titulo: 'Desvincular documento',
      mensaje: c
        ? `El documento externo ${c.numOficio || c.codigo} y sus adjuntos dejarán de estar en el expediente ${this.x.codigo()} y volverá a la bandeja externa como «Sin vincular». La desvinculación queda registrada en el historial del expediente.`
        : `El documento ${s.nombre} dejará de estar en el expediente ${this.x.codigo()}. La desvinculación queda registrada en el historial del expediente.`,
      ok: 'Desvincular',
      peligro: true,
    });
    if (!ok) return;
    this.enviando.set(true);
    try {
      if (c) {
        await this.api.desvincularExterno(this.x.codigo(), c.codigo);
      } else {
        await this.api.quitarDocumento(this.x.codigo(), s.id);
      }
      await this.x.recargar();
      this.avisos.ok('Documento desvinculado', s.nombre);
      this.d.cerrar(true);
    } catch (e) {
      this.avisos.error('No se desvinculó el documento', mensajeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}
