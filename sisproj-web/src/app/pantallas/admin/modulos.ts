import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../nucleo/api/admin.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { Grupo, Proceso, UsoCatalogo } from '../../nucleo/api/modelos';
import { pl } from '../../nucleo/formato/formato';
import { esc } from '../../nucleo/impresion/impresion';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { WinCtl } from '../../nucleo/ventanas/win-ctl';
import { AdminEstado } from './dialogos-admin';
import { EtapasDlg, NombreDlg } from './dialogos-catalogo';

/** El módulo desplegado se recuerda mientras la sesión esté abierta (como ST.mcOpen del prototipo). */
const recuerdo: { abierto: string | null } = { abierto: 'ADM' };

/**
 * Administración › Configuración de módulos: cada proceso jurídico con su interruptor (desactivado: sus expedientes siguen
 * consultables, pero no se crean nuevos), sus grupos (activar, agregar, ir a su formulario), sus etapas y su responsable.
 */
@Component({
  selector: 'sp-modulos',
  imports: [RouterLink, Icono, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Administración</div>
        <h1>Configuración de módulos</h1>
        <div class="sub">Active procesos y grupos del catálogo jurídico V2, y defina las etapas de cada proceso. No requiere modificar el código.</div>
      </div>
      <span spWinCtl></span>
    </div>
    <div class="stack">
      @for (m of cat.procesos(); track m.id) {
        <section class="pnl" [style.opacity]="m.activo ? null : '.7'">
          <div class="pnl-h" style="cursor:pointer" (click)="desplegar(m.id)">
            <span class="icn" [style.background]="(m.color || '#646464') + '1A'" [style.color]="m.color"><svg [spIc]="m.icono || 'folder'"></svg></span>
            <div class="grow"><div class="b">Módulo {{ m.numero }} · {{ m.nombre }}</div><div class="xs muted">{{ m.descripcion }}</div></div>
            <span class="small muted hide-sm">{{ pl(n(uso()?.procesos, m.id), 'expediente') }} · {{ gruposActivos(m) }}/{{ m.grupos.length }} grupos</span>
            <label class="tgl" (click)="$event.stopPropagation()">
              <input type="checkbox" aria-label="Módulo activo" [checked]="m.activo" (change)="modulo(m, $event)" /><span></span>
            </label>
            <svg [spIc]="abierto() === m.id ? 'chevU' : 'chevD'"></svg>
          </div>
          @if (abierto() === m.id) {
            <div class="pnl-b">
              <div class="grid g2" style="gap:24px">
                <div>
                  <div class="sec-title">Grupos · catálogo V2</div>
                  @for (g of m.grupos; track g.id) {
                    <div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)" [style.opacity]="g.activo ? null : '.6'">
                      <span class="grow small"><span class="mono muted">{{ g.codigo }}.</span> {{ g.nombre }}<span class="xs muted"> · {{ n(uso()?.grupos, g.id) }} exp. · {{ g.subprocesos.length }} subprocesos</span></span>
                      <a class="btn xs ghost" routerLink="/formularios" [queryParams]="{ proceso: m.id, grupo: g.id }"><svg spIc="form"></svg>Formulario</a>
                      <label class="tgl" [title]="g.activo ? 'Desactivar grupo' : 'Activar grupo'">
                        <input type="checkbox" aria-label="Grupo activo" [checked]="g.activo" (change)="grupo(g, $event)" /><span></span>
                      </label>
                    </div>
                  }
                  <button type="button" class="btn sm mt12" (click)="agregarGrupo(m)"><svg spIc="plus"></svg>Agregar grupo</button>
                </div>
                <div>
                  <div class="sec-title">Etapas del proceso</div>
                  <div class="stepper mb12" style="overflow:visible;flex-wrap:wrap;gap:6px 0">
                    @for (s of m.etapas; track $index) {
                      <div class="stp done" style="min-width:80px"><span class="o">{{ $index + 1 }}</span><span>{{ s }}</span></div>
                    }
                  </div>
                  <button type="button" class="btn sm" (click)="editarEtapas(m)"><svg spIc="edit"></svg>Editar etapas</button>
                  <div class="sec-title mt24">Responsable del módulo</div>
                  <select class="sel" aria-label="Responsable del módulo" (change)="responsable(m, $any($event.target).value)">
                    <option value="" [selected]="!m.responsableId">Sin responsable</option>
                    @for (u of cat.juridicos(); track u.id) {
                      <option [value]="u.id" [selected]="u.id === m.responsableId">{{ u.nombreCorto }}{{ u.cargo ? ' · ' + u.cargo : '' }}</option>
                    }
                  </select>
                </div>
              </div>
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class ModulosPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(AdminApi);
  private readonly dl = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  private readonly estado = inject(AdminEstado);
  protected readonly cat = inject(CatalogoServicio);
  protected readonly pl = pl;
  protected readonly abierto = signal<string | null>(recuerdo.abierto);
  protected readonly uso = signal<UsoCatalogo | null>(null);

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

  protected n(m: Record<string, number> | undefined, k: string | number): number {
    return m?.[String(k)] ?? 0;
  }

  protected gruposActivos(m: Proceso): number {
    return m.grupos.filter(g => g.activo).length;
  }

  protected desplegar(id: string): void {
    this.abierto.set(this.abierto() === id ? null : id);
    recuerdo.abierto = this.abierto();
  }

  /** Tras cada cambio: el catálogo de toda la sesión, los contadores y las demás ventanas de Administración. */
  private async listo(titulo: string, detalle?: string): Promise<void> {
    await this.cat.cargar(true);
    this.avisos.ok(titulo, detalle);
    this.estado.cambio();
  }

  protected async modulo(m: Proceso, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const on = ch.checked;
    ch.checked = m.activo;
    const activos = this.n(this.uso()?.procesosActivos, m.id);
    if (!on && activos) {
      const ok = await this.dl.confirmar({
        titulo: 'Desactivar módulo',
        peligro: true,
        ok: 'Desactivar',
        html: `<b>${esc(m.nombre)}</b> tiene ${pl(activos, 'expediente activo', 'expedientes activos')}. Seguirán consultables, pero no se podrán crear nuevos.`,
      });
      if (!ok) return;
    }
    try {
      await this.api.procesoActivo(m.id, on);
      await this.listo(on ? 'Módulo activado' : 'Módulo desactivado', m.nombre);
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo cambiar el módulo'));
    }
  }

  protected async grupo(g: Grupo, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const on = ch.checked;
    try {
      await this.api.grupoActivo(g.id, on);
      await this.listo(on ? 'Grupo activado' : 'Grupo desactivado', `${g.codigo}. ${g.nombre}`);
    } catch (x) {
      ch.checked = !on;
      this.avisos.error(mensajeError(x, 'No se pudo cambiar el grupo'));
    }
  }

  protected agregarGrupo(m: Proceso): void {
    this.dl.abrir(NombreDlg, {
      titulo: 'Agregar grupo',
      sub: m.nombre,
      etiqueta: 'Nombre',
      guardar: async (v: string) => {
        await this.api.crearGrupo(m.id, v);
        await this.listo('Grupo agregado', v);
      },
    });
  }

  protected editarEtapas(m: Proceso): void {
    this.dl.abrir(EtapasDlg, {
      modulo: m.nombre,
      etapas: m.etapas,
      guardar: async (l: string[]) => {
        await this.api.etapas(m.id, l);
        await this.listo('Etapas actualizadas', m.nombre);
      },
    });
  }

  protected async responsable(m: Proceso, v: string): Promise<void> {
    try {
      await this.api.responsableModulo(m.id, v ? +v : null);
      await this.listo('Responsable actualizado', v ? this.cat.nombreCorto(+v) : 'Sin responsable');
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo cambiar el responsable'));
    }
  }
}
