import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminApi } from '../../nucleo/api/admin.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { MatrizPermisos, PaginaAuditoria, RolAdmin, UsuarioAdmin } from '../../nucleo/api/modelos';
import { fdt, iniciales, normalizar, pl } from '../../nucleo/formato/formato';
import { esc } from '../../nucleo/impresion/impresion';
import { Sesion } from '../../nucleo/sesion/sesion';
import { Avisos } from '../../nucleo/ui/avisos';
import { Dialogos } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Menus } from '../../nucleo/ui/menu';
import { Paginador, Vacio } from '../../nucleo/ui/presentacion';
import { guardarArchivo } from '../../nucleo/ui/visor';
import { VENTANA } from '../../nucleo/ventanas/modelo';
import { VentanaHost } from '../../nucleo/ventanas/ventana-host';
import { Ventanas } from '../../nucleo/ventanas/ventanas';
import { PnlCtl, WinCtl } from '../../nucleo/ventanas/win-ctl';
import { AdminEstado, NuevoRolDlg, UsuarioPanel, restablecerClave } from './dialogos-admin';
import { ultimoAcceso } from './formato-admin';

type Pestana = 'usuarios' | 'roles' | 'auditoria';
const PESTANAS: [Pestana, string, string][] = [['usuarios', 'Usuarios', 'users'], ['roles', 'Roles y permisos', 'key'], ['auditoria', 'Auditoría', 'scroll']];
/** Registros de auditoría por página. */
const POR_PAGINA = 15;

/**
 * Administración › Usuarios y permisos: la misma página en tres ventanas (#/usuarios, #/roles, #/auditoria), cada una con su pestaña,
 * como el prototipo. Usuarios: cuentas, rol, módulos y activar o desactivar. Roles: la matriz de permisos (el Administrador no se
 * reduce) y roles personalizados. Auditoría: el registro de lo que se hizo, con filtros, páginas y exportación.
 */
@Component({
  selector: 'sp-usuarios-permisos',
  imports: [RouterLink, Icono, Paginador, PnlCtl, Vacio, WinCtl],
  hostDirectives: [VentanaHost],
  host: { class: 'page' },
  template: `
    <div class="ph">
      <div>
        <div class="eyebrow">Administración</div>
        <h1>Usuarios y permisos</h1>
        <div class="sub">Quién puede entrar, a qué módulos y qué puede hacer. Toda acción queda registrada.</div>
      </div>
      <div class="acts">
        @switch (tab()) {
          @case ('usuarios') {
            <button type="button" class="btn" (click)="exportarUsuarios()"><svg spIc="download"></svg>Exportar</button>
            <button type="button" class="btn pri" (click)="registrar()"><svg spIc="plus"></svg>Registrar usuario</button>
          }
          @case ('roles') {
            <button type="button" class="btn pri" (click)="nuevoRol()"><svg spIc="plus"></svg>Nuevo rol</button>
          }
          @case ('auditoria') {
            <button type="button" class="btn" (click)="exportarAuditoria()"><svg spIc="download"></svg>Exportar registro</button>
          }
        }
      </div>
      <span spWinCtl></span>
    </div>
    <div class="tabs mb16">
      @for (t of pestanas; track t[0]) {
        <a class="tab" [class.on]="tab() === t[0]" [routerLink]="'/' + t[0]" style="text-decoration:none"><svg [spIc]="t[2]"></svg>{{ t[1] }}</a>
      }
    </div>

    @switch (tab()) {
      @case ('usuarios') {
        <section class="pnl">
          <div class="toolbar">
            <div class="inp-ic" style="width:300px">
              <svg spIc="search"></svg>
              <input class="inp" placeholder="Buscar por nombre, correo o cargo…" autocomplete="off" aria-label="Buscar usuarios" [value]="q()" (input)="q.set($any($event.target).value)" />
            </div>
            <select class="sel" style="width:180px" aria-label="Rol" (change)="fRol.set($any($event.target).value)">
              <option value="">Todos los roles</option>
              @for (r of roles(); track r.codigo) {<option [value]="r.codigo" [selected]="fRol() === r.codigo">{{ r.nombre }}</option>}
            </select>
            <select class="sel" style="width:150px" aria-label="Estado" (change)="fEst.set($any($event.target).value)">
              <option value="">Todos</option>
              <option value="act" [selected]="fEst() === 'act'">Activos</option>
              <option value="ina" [selected]="fEst() === 'ina'">Inactivos</option>
            </select>
            <span class="sp"></span>
            <span class="small muted">{{ lista().length }} de {{ usuarios().length }} usuarios</span>
          </div>
          @if (lista().length) {
            <div class="tbl-wrap">
              <table class="tbl cards">
                <thead><tr><th>Usuario</th><th class="hm">Cargo</th><th>Rol</th><th class="hm">Módulos</th><th class="hm">Último acceso</th><th>Cuenta</th><th class="acts">Acciones</th></tr></thead>
                <tbody>
                  @for (u of lista(); track u.id) {
                    <tr [class.dim]="!u.activo">
                      <td>
                        <div class="row">
                          <span class="av" [style.background]="u.color || '#666666'" [title]="u.nombre">{{ iniciales(u.nombreCorto) }}</span>
                          <span style="min-width:0"><div class="b">{{ u.nombre }}</div><div class="sub2">{{ u.correo }}</div></span>
                        </div>
                      </td>
                      <td class="hm small">{{ u.cargo || '—' }}</td>
                      <td><span [class]="'bdg nodot ' + (u.rol === 'ADMINISTRADOR' ? 'vio' : 'info')">{{ u.rolNombre }}</span></td>
                      <td class="hm">
                        <div class="row gap4 wrap">
                          @for (m of u.procesos; track m) {
                            @let p = cat.proceso(m);
                            <span class="mtag box" [title]="p?.nombre ?? m"><i [style.background]="p?.color"></i>{{ m }}</span>
                          }
                        </div>
                      </td>
                      <td class="hm small muted nowrap">{{ ultimo(u.ultimoIngreso) }}</td>
                      <td>
                        <label class="tgl" [title]="u.id === yo() ? 'No puede desactivar su propia cuenta' : u.activo ? 'Desactivar cuenta' : 'Activar cuenta'">
                          <input type="checkbox" aria-label="Cuenta activa" [checked]="u.activo" [disabled]="u.id === yo()" (change)="alternar(u, $event)" /><span></span>
                        </label>
                      </td>
                      <td class="acts">
                        <button type="button" class="btn sm icon ghost" title="Editar usuario" aria-label="Editar" (click)="editar(u)"><svg spIc="edit"></svg></button>
                        <button type="button" class="btn sm icon ghost" aria-label="Más" (click)="menu(u, $event)"><svg spIc="more"></svg></button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else if (cargado()) {
            <sp-vacio icono="users" titulo="Ningún usuario coincide">
              <button type="button" class="btn pri" (click)="registrar()"><svg spIc="plus"></svg>Registrar usuario</button>
            </sp-vacio>
          }
        </section>
      }

      @case ('roles') {
        @if (matriz(); as M) {
          <div class="grid g-main" style="grid-template-columns:minmax(0,1fr) 300px;align-items:start">
            <section class="pnl">
              <div class="pnl-h"><h3><svg spIc="key"></svg>Matriz de permisos</h3><span spPnlCtl></span></div>
              <div class="tbl-wrap">
                <table class="tbl perm compact">
                  <thead>
                    <tr>
                      <th style="min-width:260px">Permiso</th>
                      @for (r of M.roles; track r.codigo) {
                        <th style="min-width:130px">{{ r.nombre }}@if (r.sistema) {&ngsp;<span class="xs faint"><svg spIc="lock"></svg></span>}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (g of M.grupos; track g.grupo) {
                      <tr class="grp"><td [attr.colspan]="M.roles.length + 1">{{ g.grupo }}</td></tr>
                      @for (p of g.items; track p.k) {
                        <tr>
                          <td>{{ p.l }}</td>
                          @for (r of M.roles; track r.codigo) {
                            <td>
                              <input type="checkbox" [checked]="r.permisos.includes(p.k)" [disabled]="r.bloqueado"
                                     [attr.title]="r.bloqueado ? 'El rol Administrador no puede reducirse' : null" [attr.aria-label]="p.l + ' · ' + r.nombre"
                                     (change)="permiso(r, p.k, $event)" />
                            </td>
                          }
                        </tr>
                      }
                    }
                  </tbody>
                </table>
              </div>
            </section>
            <aside class="stack">
              @for (r of M.roles; track r.codigo) {
                <section class="pnl">
                  <div class="pnl-b">
                    <div class="row">
                      <span class="b">{{ r.nombre }}</span>
                      @if (r.sistema) { <span class="bdg neu nodot">Rol de sistema</span> } @else { <span class="bdg info nodot">Personalizado</span> }
                    </div>
                    <p class="small muted" style="margin:6px 0 10px">{{ r.descripcion || 'Rol personalizado.' }}</p>
                    <div class="small"><b>{{ r.usuarios }}</b> usuario{{ r.usuarios === 1 ? '' : 's' }} · <b>{{ cuantos(r) }}</b> de {{ totalPermisos() }} permisos</div>
                  </div>
                </section>
              }
            </aside>
          </div>
        }
      }

      @case ('auditoria') {
        <section class="pnl">
          <div class="toolbar">
            <div class="inp-ic" style="width:300px">
              <svg spIc="search"></svg>
              <input class="inp" placeholder="Usuario, expediente, detalle…" autocomplete="off" aria-label="Buscar en la auditoría" [value]="aq()" (input)="buscarAud($any($event.target).value)" />
            </div>
            <select class="sel" style="width:170px" aria-label="Acción" (change)="filtrar(aa, $any($event.target).value)">
              <option value="">Todas las acciones</option>
              @for (a of acciones(); track a) {<option [value]="a" [selected]="aa() === a">{{ a }}</option>}
            </select>
            <select class="sel" style="width:150px" aria-label="Resultado" (change)="filtrar(ar, $any($event.target).value)">
              <option value="">Todos</option>
              <option [selected]="ar() === 'Exitoso'">Exitoso</option>
              <option [selected]="ar() === 'Fallido'">Fallido</option>
            </select>
            <input class="inp" type="date" style="width:150px" aria-label="Desde" [value]="ad()" (change)="filtrar(ad, $any($event.target).value)" />
            <span class="sp"></span>
            <span class="small muted">{{ pl(aud()?.pagina?.total ?? 0, 'registro') }}</span>
          </div>
          @if (aud()?.pagina?.contenido?.length) {
            <div class="tbl-wrap">
              <table class="tbl dense">
                <thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Objeto</th><th>Detalle</th><th>IP</th><th>Resultado</th></tr></thead>
                <tbody>
                  @for (a of aud()!.pagina.contenido; track a.id) {
                    <tr>
                      <td class="nowrap mono">{{ fdt(a.fechaHora) }}</td>
                      <td>{{ a.nombre }}</td>
                      <td><span class="bdg outline nodot">{{ a.accion }}</span></td>
                      <td class="mono">{{ a.referencia || '—' }}</td>
                      <td>{{ a.detalle || '—' }}</td>
                      <td class="mono muted">{{ a.ip || '—' }}</td>
                      <td><span [class]="'bdg ' + (a.resultado === 'Exitoso' ? 'ok' : 'bad')">{{ a.resultado }}</span></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <sp-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="aud()!.pagina.total" que="registros" singular="registro" (cambiar)="pagina.set($event)" (actualizar)="cargar()" />
          } @else if (aud()) {
            <sp-vacio icono="scroll" titulo="Sin registros" />
          }
        </section>
      }
    }
  `,
})
export class UsuariosPermisosPantalla {
  private readonly v = inject(VENTANA);
  private readonly vs = inject(Ventanas);
  private readonly api = inject(AdminApi);
  private readonly dl = inject(Dialogos);
  private readonly menus = inject(Menus);
  private readonly avisos = inject(Avisos);
  private readonly router = inject(Router);
  private readonly estado = inject(AdminEstado);
  private readonly sesion = inject(Sesion);
  protected readonly cat = inject(CatalogoServicio);
  protected readonly pestanas = PESTANAS;
  protected readonly porPagina = POR_PAGINA;
  protected readonly iniciales = iniciales;
  protected readonly ultimo = ultimoAcceso;
  protected readonly fdt = fdt;
  protected readonly pl = pl;

  protected readonly tab = computed(() => this.v.ruta().nombre as Pestana);
  protected readonly yo = computed(() => this.sesion.perfil()?.id ?? 0);

  // usuarios
  protected readonly usuarios = signal<UsuarioAdmin[]>([]);
  protected readonly cargado = signal(false);
  protected readonly q = signal('');
  protected readonly fRol = signal('');
  protected readonly fEst = signal('');
  protected readonly lista = computed(() => {
    const q = normalizar(this.q().trim());
    return this.usuarios().filter(u =>
      (!q || normalizar(`${u.nombre} ${u.correo} ${u.cargo ?? ''}`).includes(q))
      && (!this.fRol() || u.rol === this.fRol())
      && (!this.fEst() || (this.fEst() === 'act' ? u.activo : !u.activo)));
  });

  // roles
  protected readonly matriz = signal<MatrizPermisos | null>(null);
  protected readonly roles = computed(() => this.matriz()?.roles ?? []);
  private readonly claves = computed(() => new Set((this.matriz()?.grupos ?? []).flatMap(g => g.items.map(i => i.k))));
  protected readonly totalPermisos = computed(() => this.claves().size);

  // auditoría
  protected readonly aq = signal('');
  private readonly aqBuscar = signal('');
  protected readonly aa = signal('');
  protected readonly ar = signal('');
  protected readonly ad = signal('');
  protected readonly pagina = signal(1);
  protected readonly aud = signal<PaginaAuditoria | null>(null);
  protected readonly acciones = computed(() => this.aud()?.acciones ?? []);
  private tq: ReturnType<typeof setTimeout> | undefined;
  private pedido = 0;

  constructor() {
    // «Ver actividad en auditoría» llega con ?q=
    effect(() => {
      const q = this.v.ruta().q['q'];
      if (q !== undefined) {
        untracked(() => {
          this.aq.set(q);
          this.aqBuscar.set(q.trim());
          this.pagina.set(1);
        });
      }
    });
    // se vuelve a leer al volver al frente, al cambiar los filtros o la página y cuando otra ventana de Administración cambió algo
    effect(() => {
      this.tab();
      this.estado.version();
      this.aqBuscar();
      this.aa();
      this.ar();
      this.ad();
      this.pagina();
      if (this.vs.actual() === this.v.clave) {
        untracked(() => void this.cargar());
      }
    });
  }

  async cargar(): Promise<void> {
    const n = ++this.pedido;
    try {
      switch (this.tab()) {
        case 'usuarios': {
          const [u, m] = await Promise.all([this.api.usuarios(), this.api.roles()]);
          if (n !== this.pedido) return;
          this.usuarios.set(u);
          this.matriz.set(m);
          this.cargado.set(true);
          break;
        }
        case 'roles': {
          const m = await this.api.roles();
          if (n !== this.pedido) return;
          this.matriz.set(m);
          break;
        }
        case 'auditoria': {
          const r = await this.api.auditoria({ q: this.aqBuscar(), accion: this.aa(), resultado: this.ar(), desde: this.ad() }, this.pagina(), POR_PAGINA);
          if (n !== this.pedido) return;
          this.aud.set(r);
          if (r.pagina.pagina !== this.pagina()) this.pagina.set(r.pagina.pagina);
          break;
        }
      }
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo leer la información de administración'));
    }
  }

  // ------------------------------------------------------------------ usuarios

  protected registrar(): void {
    void this.abrirPanel(null);
  }

  protected editar(u: UsuarioAdmin): void {
    void this.abrirPanel(u);
  }

  private async abrirPanel(u: UsuarioAdmin | null): Promise<void> {
    if (!this.matriz()) {
      await this.cargar();
    }
    this.dl.abrir(UsuarioPanel, { u, roles: this.roles(), correos: this.usuarios().map(x => x.correo.toLowerCase()) }, {
      lateral: true,
      pestana: u ? 'Editar usuario' : 'Registrar usuario',
      icono: 'users',
    });
  }

  protected async alternar(u: UsuarioAdmin, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const activar = ch.checked;
    ch.checked = u.activo; // queda como estaba hasta confirmar
    if (!activar) {
      const n = u.expedientesActivos;
      const ok = await this.dl.confirmar({
        titulo: 'Desactivar cuenta',
        peligro: true,
        ok: 'Desactivar',
        html: `<b>${esc(u.nombre)}</b> no podrá iniciar sesión.`
          + (n ? ` Tiene <b>${n} expediente${n > 1 ? 's' : ''} activo${n > 1 ? 's' : ''}</b> asignado${n > 1 ? 's' : ''}: reasígnelos para que no queden sin responsable.` : ''),
      });
      if (!ok) return;
    }
    try {
      const r = await this.api.activo(u.id, activar);
      this.usuarios.update(l => l.map(x => (x.id === r.id ? r : x)));
      this.avisos.ok(activar ? 'Cuenta activada' : 'Cuenta desactivada', u.nombre);
      this.estado.cambio();
      void this.cat.cargar(true);
    } catch (x) {
      this.avisos.error(mensajeError(x, 'No se pudo cambiar el estado de la cuenta'));
    }
  }

  protected menu(u: UsuarioAdmin, e: MouseEvent): void {
    e.stopPropagation();
    this.menus.abrir(e.currentTarget as HTMLElement, [
      { texto: 'Editar usuario', icono: 'edit', accion: () => this.editar(u) },
      { texto: 'Restablecer contraseña', icono: 'key', accion: () => void this.restablecer(u) },
      { texto: 'Ver actividad en auditoría', icono: 'scroll', accion: () => void this.router.navigateByUrl('/auditoria?q=' + encodeURIComponent(u.usuario)) },
    ], { derecha: true, ancho: 240 });
  }

  private async restablecer(u: UsuarioAdmin): Promise<void> {
    if (await restablecerClave(u, this.api, this.dl, this.avisos)) {
      this.estado.cambio();
    }
  }

  protected async exportarUsuarios(): Promise<void> {
    try {
      const r = await this.api.exportarUsuarios();
      guardarArchivo(r.blob, r.nombre);
      this.avisos.ok('Listado exportado', r.nombre);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo exportar el listado'));
    }
  }

  // ------------------------------------------------------------------ roles

  protected cuantos(r: RolAdmin): number {
    return r.permisos.filter(k => this.claves().has(k)).length;
  }

  protected async permiso(r: RolAdmin, k: string, e: Event): Promise<void> {
    const ch = e.target as HTMLInputElement;
    const on = ch.checked;
    const poner = (si: boolean) => this.matriz.update(m => m && {
      ...m,
      roles: m.roles.map(x => (x.codigo === r.codigo ? { ...x, permisos: si ? [...x.permisos.filter(p => p !== k), k] : x.permisos.filter(p => p !== k) } : x)),
    });
    poner(on);
    try {
      await this.api.permiso(r.codigo, k, on);
      this.avisos.ok('Permiso actualizado', `${r.nombre}: ${on ? 'habilitado' : 'retirado'}`);
      this.estado.cambio();
    } catch (x) {
      poner(!on);
      ch.checked = !on;
      this.avisos.error(mensajeError(x, 'No se pudo cambiar el permiso'));
    }
  }

  protected async nuevoRol(): Promise<void> {
    if (!this.matriz()) {
      await this.cargar();
    }
    const r = await this.dl.abrir<RolAdmin>(NuevoRolDlg, this.roles(), { pestana: 'Nuevo rol', icono: 'key' }).resultado;
    if (r) {
      this.estado.cambio();
    }
  }

  // ------------------------------------------------------------------ auditoría

  protected buscarAud(t: string): void {
    this.aq.set(t);
    clearTimeout(this.tq);
    this.tq = setTimeout(() => {
      this.aqBuscar.set(t.trim());
      this.pagina.set(1);
    }, 250);
  }

  protected filtrar(s: { set: (v: string) => void }, v: string): void {
    s.set(v);
    this.pagina.set(1);
  }

  protected async exportarAuditoria(): Promise<void> {
    try {
      const r = await this.api.exportarAuditoria({ q: this.aqBuscar(), accion: this.aa(), resultado: this.ar(), desde: this.ad() });
      guardarArchivo(r.blob, r.nombre);
      this.avisos.ok('Registro exportado', r.nombre);
    } catch (e) {
      this.avisos.error(mensajeError(e, 'No se pudo exportar el registro'));
    }
  }
}
