import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { AdminApi } from '../../nucleo/api/admin.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { Categoria, Subproceso, UsoCatalogo } from '../../nucleo/api/modelos';
import { pl } from '../../nucleo/formato/formato';
import { esc } from '../../nucleo/impresion/impresion';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Vacio } from '../../nucleo/ui/presentacion';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { etiquetaSeguimiento } from '../nuevo/filas';
import { AdminEstado } from './dialogos-admin';
import { NombreDlg } from './dialogos-catalogo';

/** Módulo y grupo elegidos: se recuerdan mientras la sesión esté abierta (como ST.cg del prototipo). */
const recuerdo: { m: string; g: number | null } = { m: 'ADM', g: null };

/**
 * Administración › Subprocesos y categorías: el catálogo jurídico V2 (proceso › grupo › subproceso › categoría específica). A la
 * izquierda el árbol de módulos y grupos; a la derecha los subprocesos del grupo, con sus categorías y su información de seguimiento.
 * Lo que está en uso no se elimina: se desactiva (los expedientes conservan su clasificación).
 */
@Component({
  selector: 'sp-categorias',
  imports: [Icono, Vacio, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Administración</div>
        <h1>Subprocesos y categorías</h1>
        <div class="sub">Catálogo de procesos y subprocesos jurídicos V2: proceso › grupo › subproceso › categoría específica. Se usa en la creación y edición de expedientes, filtros y reportes.</div>
      </div>
      <div class="acts"><button type="button" class="btn pri" [disabled]="!grupo()" (click)="nuevoSubproceso()"><svg spIc="plus"></svg>Nuevo subproceso</button></div>
      <span spWinCtl></span>
    </div>
    <div class="grid" style="grid-template-columns:280px minmax(0,1fr);align-items:start" id="cg-grid">
      <section class="pnl">
        <div class="tree" style="padding:8px">
          @for (x of cat.procesos(); track x.id) {
            <div class="tn" role="button" tabindex="0" (click)="elegirModulo(x.id)" (keydown.enter)="elegirModulo(x.id)">
              <svg [spIc]="m() === x.id ? 'chevD' : 'chevR'"></svg><i style="width:8px;height:8px;border-radius:2px" [style.background]="x.color"></i><b style="font-weight:600">{{ x.numero }} · {{ x.nombre }}</b>
            </div>
            @if (m() === x.id) {
              @for (g of x.grupos; track g.id) {
                <div class="tn lv1" [class.on]="g.id === grupo()?.id" role="button" tabindex="0" [style.opacity]="g.activo ? null : '.6'" (click)="elegirGrupo(g.id)" (keydown.enter)="elegirGrupo(g.id)">
                  <span class="ellipsis">{{ g.codigo }}. {{ g.nombre }}</span><span class="cc">{{ g.subprocesos.length }}</span>
                </div>
              }
            }
          }
        </div>
      </section>
      <section class="stack">
        @if (proceso(); as p) {
          @if (grupo(); as g) {
            <div class="small muted">{{ p.numero }} · {{ p.nombre }} › <b style="color:var(--text)">{{ g.codigo }}. {{ g.nombre }}</b></div>
            @for (s of g.subprocesos; track s.id) {
              <section class="pnl" [style.opacity]="s.activo ? null : '.6'">
                <div class="pnl-h">
                  <h3><svg spIc="tag"></svg><span class="mono muted">{{ s.codigo }}.</span>&ngsp;{{ s.nombre }}@if (!s.activo) {&ngsp;<span class="bdg neu nodot">Inactivo</span>}</h3>
                  <span class="xs muted">{{ usado(s) }}</span>
                  <div class="acts">
                    <button type="button" class="btn xs ghost icon" title="Renombrar" aria-label="Renombrar" (click)="renombrar(s)"><svg spIc="edit"></svg></button>
                    <label class="tgl" [title]="s.activo ? 'Desactivar subproceso' : 'Activar subproceso'">
                      <input type="checkbox" aria-label="Activo" [checked]="s.activo" (change)="activo(s, $event)" /><span></span>
                    </label>
                    <button type="button" class="btn xs ghost icon" title="Eliminar" aria-label="Eliminar" (click)="eliminar(s)"><svg spIc="trash"></svg></button>
                  </div>
                </div>
                <div class="pnl-b">
                  <div class="sec-title">Categorías específicas</div>
                  <div class="row wrap">
                    @if (!s.categorias.length) { <span class="small muted">Sin categorías específicas.</span> }
                    @for (c of s.categorias; track c.id) {
                      <span class="chip" [style.opacity]="c.activo ? null : '.6'" [title]="c.activo ? '' : 'Inactiva'"><span class="mono" style="opacity:.7">{{ s.codigo }}.{{ $index + 1 }}</span>&ngsp;{{ c.nombre }}<button type="button" aria-label="Quitar" (click)="quitarCategoria(s, c)"><svg spIc="x"></svg></button></span>
                    }
                    <button type="button" class="btn xs" (click)="nuevaCategoria(s)"><svg spIc="plus"></svg>Categoría</button>
                  </div>
                  @if (s.seguimientoTipo && s.seguimientos.length) {
                    <div class="sec-title mt12">{{ s.seguimientoTipo }}@if (seleccionable(s.seguimientoTipo)) {&ngsp;<span class="bdg dashed nodot">Dato seleccionable del expediente</span>}</div>
                    <div class="row wrap">
                      @for (i of s.seguimientos; track $index) {
                        <span class="bdg outline nodot" style="white-space:normal;height:auto;padding:3px 8px">{{ i }}</span>
                      }
                    </div>
                  }
                </div>
              </section>
            } @empty {
              <div class="pnl">
                <sp-vacio icono="tag" titulo="Sin subprocesos">
                  <button type="button" class="btn pri" (click)="nuevoSubproceso()"><svg spIc="plus"></svg>Nuevo subproceso</button>
                </sp-vacio>
              </div>
            }
          } @else {
            <div class="pnl"><sp-vacio icono="tag" titulo="Sin grupos" texto="Agregue grupos al módulo en «Configuración de módulos»." /></div>
          }
        }
      </section>
    </div>
  `,
})
export class CategoriasPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(AdminApi);
  private readonly dl = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  private readonly estado = inject(AdminEstado);
  protected readonly cat = inject(CatalogoServicio);

  protected readonly m = signal(recuerdo.m);
  private readonly gId = signal<number | null>(recuerdo.g);
  protected readonly uso = signal<UsoCatalogo | null>(null);
  protected readonly proceso = computed(() => this.cat.proceso(this.m()) ?? this.cat.procesos()[0]);
  /** El grupo elegido (o el primero del módulo). */
  protected readonly grupo = computed(() => {
    const p = this.proceso();
    return p?.grupos.find(g => g.id === this.gId()) ?? p?.grupos[0];
  });
  protected readonly seleccionable = etiquetaSeguimiento;

  constructor() {
    effect(() => {
      this.estado.version();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
  }

  async cargar(): Promise<void> {
    try {
      this.uso.set(await this.api.uso());
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer el uso del catálogo'));
    }
  }

  protected elegirModulo(id: string): void {
    this.m.set(id);
    this.gId.set(null);
    recuerdo.m = id;
    recuerdo.g = null;
  }

  protected elegirGrupo(id: number): void {
    this.gId.set(id);
    recuerdo.g = id;
  }

  private usos(s: Subproceso): number {
    return this.uso()?.subprocesos[String(s.id)] ?? 0;
  }

  protected usado(s: Subproceso): string {
    const n = this.usos(s);
    return n ? `En uso por ${pl(n, 'expediente')}` : 'Sin uso';
  }

  private async listo(titulo: string, detalle?: string): Promise<void> {
    await this.cat.cargar(true);
    this.avisos.ok(titulo, detalle);
    this.estado.cambio();
  }

  protected nuevoSubproceso(): void {
    const g = this.grupo();
    if (!g) return;
    this.dl.abrir(NombreDlg, {
      titulo: 'Nuevo subproceso',
      etiqueta: 'Nombre del subproceso',
      guardar: async (v: string) => {
        await this.api.crearSubproceso(g.id, v);
        await this.listo('Subproceso creado', v);
      },
    });
  }

  protected renombrar(s: Subproceso): void {
    this.dl.abrir(NombreDlg, {
      titulo: 'Renombrar subproceso',
      etiqueta: 'Nombre',
      valor: s.nombre,
      guardar: async (v: string) => {
        await this.api.renombrarSubproceso(s.id, v);
        await this.listo('Subproceso actualizado', v);
      },
    });
  }

  protected async activo(s: Subproceso, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const on = ch.checked;
    try {
      await this.api.subprocesoActivo(s.id, on);
      await this.listo(on ? 'Subproceso activado' : 'Subproceso desactivado', s.nombre);
    } catch (x) {
      ch.checked = !on;
      this.avisos.error(mensajeError(x, 'No se pudo cambiar el subproceso'));
    }
  }

  protected async eliminar(s: Subproceso): Promise<void> {
    const n = this.usos(s);
    if (n) {
      await this.dl.confirmar({
        titulo: 'No se puede eliminar',
        ok: 'Entendido',
        html: `«${esc(s.nombre)}» está en uso por <b>${n}</b> expediente${n > 1 ? 's' : ''}. Para dejar de usarlo, <b>desactívelo</b>: los expedientes existentes conservan su clasificación.`,
      });
      return;
    }
    const ok = await this.dl.confirmar({
      titulo: 'Eliminar subproceso',
      peligro: true,
      ok: 'Eliminar',
      html: `Se eliminará «${esc(s.nombre)}»` + (s.categorias.length === 1 ? ' y su categoría específica.'
        : s.categorias.length ? ` y sus ${s.categorias.length} categorías específicas.` : '.'),
    });
    if (!ok) return;
    try {
      await this.api.eliminarSubproceso(s.id);
      await this.listo('Subproceso eliminado', s.nombre);
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo eliminar el subproceso'));
    }
  }

  protected nuevaCategoria(s: Subproceso): void {
    this.dl.abrir(NombreDlg, {
      titulo: 'Nueva categoría específica',
      sub: `${s.codigo}. ${s.nombre}`,
      etiqueta: 'Nombre',
      guardar: async (v: string) => {
        await this.api.crearCategoria(s.id, v);
        await this.listo('Categoría agregada', v);
      },
    });
  }

  protected async quitarCategoria(s: Subproceso, c: Categoria): Promise<void> {
    try {
      await this.api.eliminarCategoria(c.id);
      await this.listo('Categoría quitada', c.nombre);
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo quitar la categoría'));
    }
  }
}
