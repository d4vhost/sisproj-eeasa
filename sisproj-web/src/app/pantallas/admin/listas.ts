import { Component, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApi } from '../../nucleo/api/admin.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { Lista, ListaItem } from '../../nucleo/api/modelos';
import { normalizar, pl } from '../../nucleo/formato/formato';
import { esc } from '../../nucleo/impresion/impresion';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Vacio } from '../../nucleo/ui/presentacion';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { PnlCtl, WinCtl } from '../../nucleo/ventanas/win-ctl';
import { AdminEstado } from './dialogos-admin';
import { NombreDlg, VariasDlg } from './dialogos-catalogo';

/** Grupos del árbol, en el orden del prototipo; un grupo desconocido va al final. */
const GRUPOS = ['Datos del asunto', 'Partes involucradas', 'Plazos y agenda', 'Actuaciones y documentos', 'Correos y trámites', 'Reportes', 'Listas propias'];

/** Lista elegida: se recuerda mientras la sesión esté abierta (como ST.ls del prototipo). */
const recuerdo: { id: string; lq: string } = { id: '', lq: '' };

/**
 * Administración › Listas de selección: las opciones que se eligen en lugar de escribir al crear expedientes y registrar partes,
 * plazos, actuaciones, documentos y correos. Las opciones se editan en la misma tabla (al salir del campo se guardan); quitar una
 * opción no cambia los expedientes que ya la usan. Llega con ?l=<lista> desde «Configuración de formularios».
 */
@Component({
  selector: 'sp-listas',
  imports: [FormsModule, Icono, PnlCtl, Vacio, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Administración</div>
        <h1>Listas de selección</h1>
        <div class="sub">Opciones que las abogadas eligen en lugar de escribir al crear expedientes y registrar partes, plazos, actuaciones, documentos y correos.</div>
      </div>
      <div class="acts"><button type="button" class="btn pri" (click)="nuevaLista()"><svg spIc="plus"></svg>Nueva lista</button></div>
      <span spWinCtl></span>
    </div>
    <div class="grid ls-grid" style="grid-template-columns:300px minmax(0,1fr);align-items:start">
      <section class="pnl">
        <div class="tree" style="padding:6px 8px 10px">
          @for (g of arbol(); track g.grupo) {
            <div class="sec-title" style="margin:12px 8px 4px">{{ g.grupo }}</div>
            @for (l of g.listas; track l.id) {
              <div class="tn" [class.on]="l.id === lista()?.id" role="button" tabindex="0" (click)="elegir(l.id)" (keydown.enter)="elegir(l.id)">
                <svg spIc="list"></svg><span class="ellipsis">{{ l.nombre }}</span><span class="cc">{{ activas(l) }}</span>
              </div>
            }
          }
        </div>
      </section>
      @if (lista(); as L) {
        <section class="pnl" style="min-width:0">
          <div class="pnl-h">
            <h3><svg spIc="list"></svg>{{ L.nombre }}</h3>
            <div class="acts">
              <button type="button" class="btn sm ghost icon" title="Cambiar nombre" aria-label="Cambiar nombre" (click)="renombrar(L)"><svg spIc="edit"></svg></button>
              @if (!L.sistema) {
                <button type="button" class="btn sm ghost icon" title="Eliminar lista" aria-label="Eliminar lista" (click)="eliminarLista(L)"><svg spIc="trash"></svg></button>
              }
            </div>
            @if (filas().length) { <span spPnlCtl></span> }
          </div>
          <div class="pnl-b" style="border-bottom:1px solid var(--line)">
            <div class="kv">
              <span class="k">Dónde se usa</span>
              <span class="v">{{ L.uso }}@if (enFormularios().length) {<div class="xs muted mt4">También en formularios: {{ enFormularios().join(' · ') }}</div>}</span>
            </div>
            <label class="row mt8" style="gap:10px;cursor:pointer">
              <span class="tgl"><input type="checkbox" aria-label="Permitir Otro" [checked]="L.permiteOtro" (change)="otro(L, $event)" /><span></span></span>
              <span class="small"><b>Permitir «Otro (escribir)»</b></span>
            </label>
          </div>
          <div class="toolbar">
            <input class="inp" id="ls-new" placeholder="Nueva opción" style="flex:1;min-width:200px" maxlength="250" [(ngModel)]="nueva" (keydown.enter)="agregar(L)" />
            @if (L.etiquetaExtra) {
              <input class="inp" id="ls-newx" style="width:260px" maxlength="250" [placeholder]="L.etiquetaExtra" [(ngModel)]="nuevaX" />
            }
            <button type="button" class="btn pri" (click)="agregar(L)"><svg spIc="plus"></svg>Agregar</button>
            <button type="button" class="btn" (click)="varias(L)"><svg spIc="list"></svg>Agregar varias</button>
          </div>
          @if (L.items.length > 8) {
            <div class="toolbar" style="padding-top:0">
              <div class="inp-ic" style="width:320px"><svg spIc="search"></svg><input class="inp" id="ls-q" placeholder="Buscar en la lista…" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
              <span class="sp"></span><span class="xs muted">{{ filas().length }} de {{ L.items.length }} opciones</span>
            </div>
          }
          @if (filas().length) {
            <div class="tbl-wrap">
              <table class="tbl compact">
                <thead>
                  <tr>
                    <th style="width:48px">Nº</th><th>Opción</th>
                    @if (L.etiquetaExtra) { <th style="width:34%">{{ L.etiquetaExtra }}</th> }
                    <th style="width:72px">Activa</th><th class="acts">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of filas(); track r.it.id) {
                    <tr [class.dim]="!r.it.activo">
                      <td class="mono muted">{{ r.i + 1 }}</td>
                      <td><input class="inp sm" maxlength="250" [value]="r.it.valor" [attr.aria-label]="'Opción ' + (r.i + 1)" (change)="editar(L, r.it, $event)" /></td>
                      @if (L.etiquetaExtra) {
                        <td><input class="inp sm" maxlength="250" placeholder="—" [value]="r.it.extra ?? ''" [attr.aria-label]="L.etiquetaExtra" (change)="editarExtra(L, r.it, $event)" /></td>
                      }
                      <td><label class="tgl"><input type="checkbox" aria-label="Activa" [checked]="r.it.activo" (change)="activa(L, r.it, $event)" /><span></span></label></td>
                      <td class="acts nowrap">
                        @if (r.i > 0) {
                          <button type="button" class="btn sm icon ghost" title="Subir" aria-label="Subir" (click)="mover(L, r.it, -1)"><svg spIc="chevU"></svg></button>
                        } @else {
                          <button type="button" class="btn sm icon ghost" style="visibility:hidden" tabindex="-1" aria-hidden="true"><svg spIc="chevU"></svg></button>
                        }
                        @if (r.i < L.items.length - 1) {
                          <button type="button" class="btn sm icon ghost" title="Bajar" aria-label="Bajar" (click)="mover(L, r.it, 1)"><svg spIc="chevD"></svg></button>
                        } @else {
                          <button type="button" class="btn sm icon ghost" style="visibility:hidden" tabindex="-1" aria-hidden="true"><svg spIc="chevD"></svg></button>
                        }
                        <button type="button" class="btn sm icon ghost" title="Quitar" aria-label="Quitar" (click)="quitar(L, r.it)"><svg spIc="trash"></svg></button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="pnl-b"><sp-vacio icono="list" [titulo]="q().trim() ? 'Ninguna opción coincide' : 'La lista está vacía'" /></div>
          }
        </section>
      }
    </div>
  `,
})
export class ListasPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(AdminApi);
  private readonly dl = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  private readonly estado = inject(AdminEstado);
  private readonly cat = inject(CatalogoServicio);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly listas = computed(() => this.cat.datos()?.listas ?? []);
  private readonly id = signal(recuerdo.id);
  protected readonly q = signal('');
  protected nueva = '';
  protected nuevaX = '';
  private readonly uso = signal<Record<string, string[]>>({});

  protected readonly lista = computed(() => this.listas().find(l => l.id === this.id()) ?? this.listas()[0]);
  protected readonly arbol = computed(() => {
    const ls = this.listas();
    const grupos = [...GRUPOS, ...new Set(ls.map(l => l.grupo ?? 'Listas propias').filter(g => !GRUPOS.includes(g)))];
    return grupos.map(grupo => ({ grupo, listas: ls.filter(l => (l.grupo ?? 'Listas propias') === grupo) })).filter(g => g.listas.length);
  });
  protected readonly filas = computed(() => {
    const L = this.lista();
    const q = normalizar(this.q().trim());
    return (L?.items ?? []).map((it, i) => ({ it, i })).filter(r => !q || normalizar(r.it.valor).includes(q));
  });
  protected readonly enFormularios = computed(() => this.uso()[this.lista()?.id ?? ''] ?? []);

  constructor() {
    // «Configuración de formularios» abre la lista de un campo con ?l=
    effect(() => {
      const l = this.v.ruta().q['l'];
      if (l && l !== recuerdo.lq) {
        untracked(() => {
          recuerdo.lq = l;
          if (this.listas().some(x => x.id === l)) this.elegir(l);
        });
      }
    });
    effect(() => {
      this.estado.version();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargarUso());
      }
    });
  }

  private async cargarUso(): Promise<void> {
    try {
      this.uso.set(await this.api.usoListas());
    } catch {
      // sin el detalle de formularios la pantalla sigue funcionando
    }
  }

  protected activas(l: Lista): number {
    return l.items.filter(i => i.activo).length;
  }

  protected elegir(id: string): void {
    this.id.set(id);
    recuerdo.id = id;
    this.q.set('');
    this.nueva = this.nuevaX = '';
  }

  private async listo(titulo: string, detalle?: string, tipo: 'ok' | 'info' = 'ok'): Promise<void> {
    await this.cat.cargar(true);
    if (tipo === 'ok') this.avisos.ok(titulo, detalle);
    else this.avisos.mostrar(titulo, 'info', detalle);
    this.estado.cambio();
  }

  private fallo(e: unknown, defecto: string): void {
    this.avisos.error(mensajeError(e, defecto));
  }

  protected async otro(L: Lista, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const on = ch.checked;
    try {
      await this.api.permiteOtro(L.id, on);
      await this.listo(on ? 'Se permite «Otro (escribir)»' : 'Solo se elige de la lista', L.nombre);
    } catch (x) {
      ch.checked = !on;
      this.fallo(x, 'No se pudo cambiar la lista');
    }
  }

  protected async agregar(L: Lista): Promise<void> {
    const inp = this.el.querySelector<HTMLInputElement>('#ls-new');
    const v = this.nueva.trim().replace(/\s+/g, ' ');
    if (!v) {
      inp?.focus();
      return;
    }
    if (L.items.some(o => normalizar(o.valor) === normalizar(v))) {
      inp?.select();
      this.avisos.mostrar('Esa opción ya está en la lista', 'info', v);
      return;
    }
    try {
      await this.api.agregarOpcion(L.id, v, L.etiquetaExtra ? this.nuevaX.trim() : undefined);
      this.nueva = this.nuevaX = '';
      await this.listo('Opción agregada', v);
      setTimeout(() => this.el.querySelector<HTMLInputElement>('#ls-new')?.focus(), 0);
    } catch (x) {
      this.fallo(x, 'No se pudo agregar la opción');
    }
  }

  protected varias(L: Lista): void {
    this.dl.abrir(VariasDlg, {
      lista: L.nombre,
      guardar: async (l: string[]) => {
        const { agregadas: n } = l.length ? await this.api.agregarVarias(L.id, l) : { agregadas: 0 };
        await this.listo(n ? (n === 1 ? '1 opción agregada' : `${n} opciones agregadas`) : 'No había opciones nuevas', L.nombre, n ? 'ok' : 'info');
      },
    });
  }

  protected async editar(L: Lista, it: ListaItem, e: Event): Promise<void> {
    const inp = e.target as HTMLInputElement;
    const v = inp.value.trim().replace(/\s+/g, ' ');
    if (!v) {
      inp.value = it.valor;
      return;
    }
    if (v === it.valor) return;
    try {
      await this.api.editarOpcion(L.id, it.id, { valor: v });
      await this.listo('Opción actualizada', v);
    } catch (x) {
      inp.value = it.valor;
      this.fallo(x, 'No se pudo cambiar la opción');
    }
  }

  protected async editarExtra(L: Lista, it: ListaItem, e: Event): Promise<void> {
    const inp = e.target as HTMLInputElement;
    try {
      await this.api.editarOpcion(L.id, it.id, { extra: inp.value.trim() });
      await this.listo('Dato actualizado', it.valor);
    } catch (x) {
      inp.value = it.extra ?? '';
      this.fallo(x, 'No se pudo cambiar el dato');
    }
  }

  protected async activa(L: Lista, it: ListaItem, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const on = ch.checked;
    try {
      await this.api.opcionActiva(L.id, it.id, on);
      await this.listo(on ? 'Opción activada' : 'Opción desactivada', it.valor);
    } catch (x) {
      ch.checked = !on;
      this.fallo(x, 'No se pudo cambiar la opción');
    }
  }

  protected async mover(L: Lista, it: ListaItem, d: -1 | 1): Promise<void> {
    try {
      await this.api.moverOpcion(L.id, it.id, d);
      await this.cat.cargar(true);
      this.estado.cambio();
    } catch (x) {
      this.fallo(x, 'No se pudo mover la opción');
    }
  }

  protected async quitar(L: Lista, it: ListaItem): Promise<void> {
    const ok = await this.dl.confirmar({
      titulo: 'Quitar opción',
      peligro: true,
      ok: 'Quitar',
      html: `Se quitará «${esc(it.valor)}» de la lista. Los expedientes que ya la usan conservan el dato. Si solo quiere ocultarla, desactívela.`,
    });
    if (!ok) return;
    try {
      await this.api.quitarOpcion(L.id, it.id);
      await this.listo('Opción quitada', it.valor);
    } catch (x) {
      this.fallo(x, 'No se pudo quitar la opción');
    }
  }

  protected renombrar(L: Lista): void {
    this.dl.abrir(NombreDlg, {
      titulo: 'Cambiar nombre de la lista',
      etiqueta: 'Nombre',
      valor: L.nombre,
      guardar: async (v: string) => {
        await this.api.renombrarLista(L.id, v);
        await this.listo('Lista actualizada', v);
      },
    });
  }

  protected nuevaLista(): void {
    this.dl.abrir(NombreDlg, {
      titulo: 'Nueva lista de selección',
      etiqueta: 'Nombre de la lista',
      guardar: async (v: string) => {
        const { id } = await this.api.crearLista(v);
        await this.cat.cargar(true);
        this.elegir(id);
        this.avisos.ok('Lista creada', 'Agregue sus opciones y vincúlela a un campo en «Configuración de formularios»');
        this.estado.cambio();
      },
    });
  }

  protected async eliminarLista(L: Lista): Promise<void> {
    const u = this.enFormularios();
    if (u.length) {
      await this.dl.confirmar({
        titulo: 'No se puede eliminar',
        ok: 'Entendido',
        html: `La lista «${esc(L.nombre)}» está en uso en: <b>${esc(u.join(' · '))}</b>. Cambie primero el origen de opciones de esos campos en «Configuración de formularios».`,
      });
      return;
    }
    const ok = await this.dl.confirmar({
      titulo: 'Eliminar lista',
      peligro: true,
      ok: 'Eliminar',
      html: `Se eliminará la lista «${esc(L.nombre)}» con ${pl(L.items.length, 'opción', 'opciones')}.`,
    });
    if (!ok) return;
    try {
      await this.api.eliminarLista(L.id);
      this.elegir(this.listas().find(x => x.id !== L.id)?.id ?? '');
      await this.listo('Lista eliminada', L.nombre);
    } catch (x) {
      this.fallo(x, 'No se pudo eliminar la lista');
    }
  }
}
