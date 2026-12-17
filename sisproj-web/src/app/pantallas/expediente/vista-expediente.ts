import { Component, computed, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedientesApi } from '../../nucleo/api/expedientes.api';
import { mensajeError } from '../../nucleo/api/http';
import { ExpedienteDetalle } from '../../nucleo/api/modelos';
import { SissolApi } from '../../nucleo/api/sissol.api';
import { dinero, fd, pl } from '../../nucleo/formato/formato';
import { camposDe } from '../../nucleo/formularios/campos';
import { DIALOGO, DialogoRef, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { FuenteDocumento, Visor } from '../../nucleo/ui/visor';
import { codigoCategoria, etiquetaSeguimiento } from '../nuevo/filas';

/** Valor de un campo del formulario para leer: fechas dd/mm/aaaa y montos en USD. */
export function valorCampo(t: string, v: string): string {
  if (t === 'date' && /^\d{4}-\d{2}-\d{2}/.test(v)) return fd(v);
  if (t === 'money' && v !== '' && !isNaN(Number(v.replace(',', '.')))) return dinero(Number(v.replace(',', '.')));
  return v;
}

/** Documento del expediente en la vista previa (propio, de un documento externo o de un trámite sissol vinculado). */
interface DocVista {
  nombre: string;
  fecha?: string;
  origen: string;
  cargar: () => Promise<Blob>;
}

/**
 * Vista previa de un expediente (para confirmar que es el correcto antes de vincular): a la izquierda sus datos,
 * números de trámite y oficio, partes, próxima actividad y documentos; a la derecha el documento elegido.
 */
@Component({
  selector: 'sp-vista-expediente',
  imports: [MdlH, Icono, Visor],
  host: { class: 'mdl xl alto vis2 mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH><span titulo>Expediente <span class="mono">{{ d.datos }}</span></span></div>
    <div class="mdl-b">
      @if (e(); as e) {
        @let r = e.resumen;
        <div class="xp-grid">
          <div class="xp-izq"><div class="sis-ficha xp-ficha">
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Código:</span><span class="sf-v mono b">{{ r.codigo }}</span></div>
              <div class="sf-row"><span class="sf-k">Estado:</span><span class="sf-v">{{ r.estado }}</span></div>
              <div class="sf-row"><span class="sf-k">Prioridad:</span><span class="sf-v">{{ r.prioridad || '—' }}</span></div>
              <div class="sf-row"><span class="sf-k">F. Apertura:</span><span class="sf-v">{{ fd(r.fechaApertura) }}</span></div>
              <div class="sf-row"><span class="sf-k">Responsable:</span><span class="sf-v">{{ cat.usuario(r.responsableId)?.nombre || '—' }}</span></div>
              @if (e.colaboradores.length) {
                <div class="sf-row"><span class="sf-k">Colaboradores:</span><span class="sf-v">{{ colaboradores() }}</span></div>
              }
            </div>
            <div class="sf-sec">
              @for (x of clasif(); track x[0]) { <div class="sf-row"><span class="sf-k">{{ x[0] }}:</span><span class="sf-v">{{ x[1] }}</span></div> }
            </div>
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Asunto:</span><span class="sf-v">{{ r.asunto }}</span></div>
              <div class="sf-row"><span class="sf-k">Nº de causa:</span><span class="sf-v mono">@if (r.numCausa) { {{ r.numCausa }} } @else { <span class="muted">Pendiente de asignar</span> }</span></div>
              @for (x of campos(); track x[0]) { <div class="sf-row"><span class="sf-k">{{ x[0] }}:</span><span class="sf-v">{{ x[1] }}</span></div> }
            </div>
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Nº trámite sissol:</span><span class="sf-v mono">
                @for (t of r.tramites; track t) { {{ t }}<br /> } @empty { <span class="muted">No aplica</span> }</span></div>
              <div class="sf-row"><span class="sf-k">Nº de oficio:</span><span class="sf-v mono">
                @for (o of r.oficios; track $index) { {{ o }}<br /> } @empty { <span class="muted">No aplica</span> }</span></div>
            </div>
            <div class="sf-sec">
              <div class="sf-k mb4">Partes:</div>
              @if (partes().length) {
                <ul class="sf-list">@for (p of partes(); track $index) { <li>{{ p.nombre }} <span class="muted">· {{ p.rol }}</span></li> }</ul>
              } @else {
                <div class="small muted">Sin partes registradas.</div>
              }
            </div>
            <div class="sf-sec">
              <div class="sf-row"><span class="sf-k">Próxima actividad:</span><span class="sf-v">
                @if (proxima(); as a) { {{ a.descripcion }} · {{ fd(a.fechaLimite) }}{{ a.hora ? ' ' + a.hora : '' }} } @else { <span class="muted">Sin plazos</span> }</span></div>
              <div class="sf-row"><span class="sf-k">Pendientes:</span><span class="sf-v">
                @if (pendientes().length) { {{ pl(pendientes().length, 'actividad', 'actividades') }} } @else { <span class="muted">Ninguna</span> }</span></div>
              @if (r.ultimaActuacion) {
                <div class="sf-row"><span class="sf-k">Última actuación:</span><span class="sf-v">{{ r.ultimaActuacion }} · {{ fd(r.ultimaFecha) }}</span></div>
              }
            </div>
            @if (e.antecedentes) {
              <div class="sf-sec"><div class="sf-k mb4">Antecedentes:</div><div class="small" style="line-height:1.5">{{ e.antecedentes }}</div></div>
            }
            <div class="sf-sec">
              <div class="sf-k mb4">Documentos ({{ docs().length }}):</div>
              @if (docs().length) {
                <ol class="sf-list sf-adj">
                  @for (x of docs(); track $index) {
                    <li class="click" [class.pv-on]="sel() === $index" (click)="sel.set($index)">{{ x.nombre }} <span class="muted">· {{ fd(x.fecha) }}{{ x.origen }}</span></li>
                  }
                </ol>
              } @else {
                <div class="small muted">Sin documentos.</div>
              }
            </div>
          </div></div>
          <div class="pnl xp-der">
            @if (docs()[sel()]; as x) { <div class="pnl-h"><h3><svg spIc="eye"></svg>{{ x.nombre }}</h3></div> }
            <sp-visor [fuente]="fuente()" />
          </div>
        </div>
      } @else if (error()) {
        <div class="alert bad"><svg spIc="xcircle"></svg><div>{{ error() }}</div></div>
      } @else {
        <div class="small muted"><span class="spin"></span> Cargando…</div>
      }
    </div>
  `,
})
export class VistaExpediente {
  protected readonly d = inject(DIALOGO) as DialogoRef<string>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(ExpedientesApi);
  private readonly sissol = inject(SissolApi);
  protected readonly e = signal<ExpedienteDetalle | null>(null);
  protected readonly docs = signal<DocVista[]>([]);
  protected readonly sel = signal(0);
  protected readonly error = signal('');
  protected readonly fd = fd;
  protected readonly pl = pl;

  protected readonly colaboradores = computed(() => (this.e()?.colaboradores ?? []).map(c => this.cat.usuario(c)?.nombre ?? '—').join(', '));
  protected readonly partes = computed(() => (this.e()?.partes ?? []).filter(p => p.nombre && p.rol !== 'EEASA'));
  protected readonly pendientes = computed(() =>
    (this.e()?.actividades ?? []).filter(a => a.estado !== 'CUMPLIDA').sort((a, b) => (a.fechaLimite + (a.hora || '')).localeCompare(b.fechaLimite + (b.hora || ''))));
  protected readonly proxima = computed(() => this.pendientes()[0]);
  protected readonly clasif = computed<[string, string][]>(() => {
    const r = this.e()?.resumen;
    if (!r) return [];
    const p = this.cat.proceso(r.procesoId);
    const g = this.cat.grupo(r.grupoId);
    const s = this.cat.subproceso(r.subprocesoId);
    const c = this.cat.categoria(r.categoriaId);
    const out: [string, string][] = [['Proceso', p ? `${p.numero}. ${p.nombre}` : '—'], ['Grupo', g ? `${g.codigo}. ${g.nombre}` : '—'], ['Subproceso', s ? `${s.codigo}. ${s.nombre}` : '—']];
    if (c) out.push(['Categoría', `${codigoCategoria(this.cat, r.subprocesoId, r.categoriaId)}. ${c.nombre}`]);
    if (r.seguimiento) out.push([etiquetaSeguimiento(s?.seguimientoTipo) || 'Seguimiento', r.seguimiento]);
    return out;
  });
  /** Campos del formulario con dato (sin repetir el Nº de causa). */
  protected readonly campos = computed<[string, string][]>(() => {
    const e = this.e();
    if (!e) return [];
    const causa = String(e.resumen.numCausa || '').trim();
    return camposDe(this.cat, e.resumen.procesoId, e.resumen.grupoId).campos
      .map(f => [f, String(e.datos[f.k] ?? '').trim()] as const)
      .filter(([, v]) => v && v !== causa)
      .map(([f, v]) => [f.l, valorCampo(f.t, v)] as [string, string]);
  });
  protected readonly fuente = computed<FuenteDocumento | null>(() => {
    const x = this.docs()[this.sel()];
    return x ? { nombre: x.nombre, cargar: x.cargar } : null;
  });

  constructor() {
    void this.cat.cargar();
    void this.cargar();
  }

  private async cargar(): Promise<void> {
    const cod = this.d.datos;
    try {
      const e = await this.api.detalle(cod);
      this.e.set(e);
      const propios: DocVista[] = e.documentos.filter(x => x.archivoId).map(x => ({
        nombre: x.nombre, fecha: x.fecha, origen: x.origen === 'EXTERNO' ? ' · documento externo' : '',
        cargar: () => this.api.archivo(cod, x.archivoId!),
      }));
      const fichas = await Promise.all(e.vinculos.map(v => this.sissol.ficha(v.emtrId).catch(() => null)));
      const desdeSissol: DocVista[] = fichas.flatMap(f => (f?.adjuntos ?? []).map(a => ({
        nombre: a.nombre, fecha: a.fechaRegistro, origen: ' · sissol', cargar: () => this.sissol.documento(a.emtrId, a.etadId),
      })));
      this.docs.set([...desdeSissol, ...propios]);
    } catch (err) {
      this.error.set(mensajeError(err, 'No se pudo abrir el expediente.'));
    }
  }
}
