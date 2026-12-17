import { Component, Injectable, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApi } from '../../nucleo/api/admin.api';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { mensajeError } from '../../nucleo/api/http';
import { ClaveTemporal, RolAdmin, SolicitudUsuario, UsuarioAdmin } from '../../nucleo/api/modelos';
import { esc } from '../../nucleo/impresion/impresion';
import { Avisos } from '../../nucleo/ui/avisos';
import { DIALOGO, DialogoRef, Dialogos, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { Solo, soloInvalido } from '../../nucleo/ui/solo';
import { ultimoAcceso } from './formato-admin';

/**
 * Lo que comparten las tres ventanas de Administración › Usuarios y permisos (usuarios, roles, auditoría): al cambiar algo en una,
 * las otras se vuelven a leer cuando pasan al frente.
 */
@Injectable({ providedIn: 'root' })
export class AdminEstado {
  readonly version = signal(0);

  cambio(): void {
    this.version.update(n => n + 1);
  }
}

const CORREO = /^[a-z0-9._-]+@eeasa\.com\.ec$/;

/** Restablecer la contraseña de una cuenta (con confirmación) y mostrar la temporal. true si se restableció. */
export async function restablecerClave(u: UsuarioAdmin, api: AdminApi, dl: Dialogos, avisos: Avisos): Promise<boolean> {
  const ok = await dl.confirmar({
    titulo: 'Restablecer contraseña',
    ok: 'Restablecer',
    html: `<b>${esc(u.nombre)}</b> recibirá una contraseña temporal en su correo institucional y deberá cambiarla al ingresar. Su contraseña actual dejará de funcionar.`,
  });
  if (!ok) {
    return false;
  }
  try {
    const r = await api.restablecer(u.id);
    mostrarClave(r, false, dl, avisos);
    return true;
  } catch (e) {
    avisos.error(mensajeError(e, 'No se pudo restablecer la contraseña'));
    return false;
  }
}

/** La contraseña temporal: si salió por correo, solo un aviso; si no, se muestra una vez (con el motivo, si se pidió el correo). */
function mostrarClave(r: ClaveTemporal, nueva: boolean, dl: Dialogos, avisos: Avisos): void {
  if (r.enviadoA) {
    avisos.ok(nueva ? 'Usuario registrado' : 'Contraseña restablecida', (nueva ? 'Se envió el correo de activación a ' : 'Se envió la contraseña temporal a ') + r.enviadoA);
  } else {
    dl.abrir(ClaveTemporalDlg, { usuario: r.usuario, clave: r.clave ?? '', aviso: r.aviso, nueva }, { fija: true });
    if (nueva) avisos.ok('Usuario registrado', r.usuario.nombre);
  }
}

interface DatosPanel {
  u: UsuarioAdmin | null;
  roles: RolAdmin[];
  /** Correos ya registrados (para avisar el duplicado antes de enviar). */
  correos: string[];
}

/**
 * Registrar o editar usuario (panel lateral, como userDrawer del prototipo). Al registrar, el servidor genera una contraseña temporal
 * que se muestra una sola vez (aún no hay envío de correos). Título y usuario de sissol: el nombre corto («Ab. M. Morales») y el
 * vínculo con las tareas de sissol.
 */
@Component({
  selector: 'sp-usuario-panel',
  imports: [FormsModule, MdlH, Icono, Solo],
  host: { class: 'drw', style: 'width:520px', role: 'dialog' },
  template: `
    <div class="drw-h" spMdlH [lateral]="true" [titulo]="nuevo ? 'Registrar usuario' : 'Editar usuario'"
         [sub]="nuevo ? 'Se generará una contraseña temporal que la persona cambiará al ingresar' : (u?.correo ?? '')"></div>
    <div class="drw-b">
      <div class="fgrid">
        <div class="fld c12" [class.invalid]="malNombre()">
          <label for="ud-n">Nombres y apellidos <span class="req">*</span></label>
          <input class="inp" id="ud-n" spSolo="alpha" placeholder="Ej.: Mariana Salazar Tapia" [(ngModel)]="nombre" (input)="malNombre.set(false)" />
          <div class="err"><svg spIc="alert"></svg>Ingrese los nombres completos (solo letras).</div>
        </div>
        <div class="fld c12" [class.invalid]="errCorreo()">
          <label for="ud-e">Correo institucional <span class="req">*</span></label>
          <input class="inp" id="ud-e" placeholder="usuario@eeasa.com.ec" [readonly]="!nuevo" [(ngModel)]="correo" (input)="errCorreo.set('')" />
          <div class="err"><svg spIc="alert"></svg>{{ errCorreo() }}</div>
        </div>
        <div class="fld c6">
          <label for="ud-t">Título</label>
          <input class="inp" id="ud-t" spSolo="alpha" placeholder="Ej.: Ab." maxlength="10" [(ngModel)]="titulo" />
        </div>
        <div class="fld c6">
          <label for="ud-s">Usuario de sissol</label>
          <input class="inp mono" id="ud-s" placeholder="Ej.: MBMORALES" maxlength="30" [(ngModel)]="sissol" />
        </div>
        <div class="fld c6">
          <label for="ud-c">Cargo</label>
          <input class="inp" id="ud-c" spSolo="alpha" placeholder="Ej.: Abogada" [(ngModel)]="cargo" />
        </div>
        <div class="fld c6">
          <label for="ud-r">Rol <span class="req">*</span></label>
          <select class="sel" id="ud-r" [(ngModel)]="rol">
            @for (r of datos.roles; track r.codigo) {<option [value]="r.codigo">{{ r.nombre }}</option>}
          </select>
        </div>
        <div class="fld c12">
          <label>Módulos a los que accede</label>
          <div class="grid g2" style="gap:8px">
            @for (m of cat.procesos(); track m.id) {
              <label class="chk" style="border:1px solid var(--line);border-radius:3px;padding:8px 10px">
                <input type="checkbox" [checked]="mods().includes(m.id)" (change)="marcar(m.id, $any($event.target).checked)" />
                <span class="mtag"><i [style.background]="m.color"></i>{{ m.nombre }}</span>
              </label>
            }
          </div>
        </div>
        @if (u) {
          <div class="c12 pnl" style="background:var(--surface-2)">
            <div class="pnl-b row">
              <div class="grow">
                <div class="small b">Cuenta {{ u.activo ? 'activa' : 'inactiva' }}@if (u.claveTemporal) { · contraseña temporal sin cambiar }</div>
                <div class="xs muted">Último acceso: {{ ultimo(u.ultimoIngreso) }}</div>
              </div>
              <button type="button" class="btn sm" (click)="restablecer()"><svg spIc="key"></svg>Restablecer contraseña</button>
            </div>
          </div>
        } @else {
          <div class="fld c12"><label class="chk"><input type="checkbox" id="us-env" [checked]="enviarCorreo" (change)="enviarCorreo = $any($event.target).checked" /> Enviar correo de activación al usuario</label></div>
        }
      </div>
    </div>
    <div class="drw-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="guardando()" (click)="guardar()"><svg spIc="check"></svg>{{ nuevo ? 'Registrar usuario' : 'Guardar cambios' }}</button>
    </div>
  `,
})
export class UsuarioPanel {
  protected readonly d = inject(DIALOGO) as DialogoRef<DatosPanel, 'ok'>;
  protected readonly cat = inject(CatalogoServicio);
  private readonly api = inject(AdminApi);
  private readonly dl = inject(Dialogos);
  private readonly avisos = inject(Avisos);
  private readonly estado = inject(AdminEstado);
  protected readonly datos = this.d.datos;
  protected readonly u = this.datos.u;
  protected readonly nuevo = !this.u;
  protected readonly ultimo = ultimoAcceso;

  protected enviarCorreo = true;
  protected nombre = this.u?.nombre ?? '';
  protected correo = this.u?.correo ?? '';
  protected titulo = this.u?.titulo ?? '';
  protected sissol = this.u?.usuarioSissol ?? '';
  protected cargo = this.u?.cargo ?? '';
  protected rol = this.u?.rol ?? (this.datos.roles.find(r => r.codigo === 'JURIDICO') ?? this.datos.roles[0])?.codigo ?? '';
  protected readonly mods = signal<string[]>(this.u?.procesos ?? []);
  protected readonly malNombre = signal(false);
  protected readonly errCorreo = signal('');
  protected readonly guardando = signal(false);

  protected marcar(id: string, si: boolean): void {
    this.mods.update(l => (si ? [...l.filter(x => x !== id), id] : l.filter(x => x !== id)));
  }

  protected async guardar(): Promise<void> {
    const n = this.nombre.trim();
    const em = this.correo.trim().toLowerCase();
    this.malNombre.set(!n || soloInvalido('alpha', n));
    if (this.nuevo) {
      this.errCorreo.set(
        !CORREO.test(em) ? 'Use un correo @eeasa.com.ec válido.' : this.datos.correos.includes(em) ? 'Ya existe un usuario con este correo.' : '',
      );
    }
    if (this.malNombre() || this.errCorreo()) {
      return;
    }
    // los módulos en el orden del catálogo
    const orden = this.cat.procesos().map(p => p.id);
    const s: SolicitudUsuario = {
      nombre: n,
      titulo: this.titulo.trim() || null,
      cargo: this.cargo.trim() || null,
      rol: this.rol,
      usuarioSissol: this.sissol.trim() || null,
      procesos: orden.filter(x => this.mods().includes(x)),
    };
    this.guardando.set(true);
    try {
      if (this.nuevo) {
        const r = await this.api.crear({ ...s, correo: em, enviarCorreo: this.enviarCorreo });
        this.d.cerrar('ok');
        mostrarClave(r, true, this.dl, this.avisos);
      } else {
        await this.api.editar(this.u!.id, s);
        this.d.cerrar('ok');
        this.avisos.ok('Cambios guardados', n);
      }
      this.estado.cambio();
      void this.cat.cargar(true);
    } catch (e) {
      const m = mensajeError(e, 'No se pudo guardar el usuario');
      if (/correo/i.test(m)) {
        this.errCorreo.set(m);
      } else if (/nombres/i.test(m)) {
        this.malNombre.set(true);
      } else {
        this.avisos.error(m);
      }
    } finally {
      this.guardando.set(false);
    }
  }

  protected async restablecer(): Promise<void> {
    if (await restablecerClave(this.u!, this.api, this.dl, this.avisos)) {
      this.d.cerrar('ok');
      this.estado.cambio();
    }
  }
}

/** La contraseña temporal de una cuenta: se muestra una sola vez, con «Copiar». */
@Component({
  selector: 'sp-clave-temporal',
  imports: [MdlH, Icono],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Contraseña temporal" [ventana]="false"></div>
    <div class="mdl-b">
      <div class="row" style="align-items:flex-start;gap:12px">
        <div class="icn a"><svg spIc="key"></svg></div>
        <div class="small" style="padding-top:2px;color:var(--text-2)">
          @if (o.nueva) { Cuenta registrada. } Entregue esta contraseña a <b>{{ o.usuario.nombre }}</b> (usuario <b>{{ o.usuario.usuario }}</b>).
          Solo se muestra esta vez: al ingresar, el sistema le pedirá cambiarla.
          @if (o.aviso) { <div class="mt8" style="color:var(--warn)">{{ o.aviso }}</div> }
        </div>
      </div>
      <div class="row mt16" style="gap:8px;flex-wrap:nowrap">
        <input class="inp mono grow" readonly aria-label="Contraseña temporal" [value]="o.clave" style="font-size:16px;letter-spacing:.08em;text-align:center" (focus)="$any($event.target).select()" />
        <button type="button" class="btn" (click)="copiar()"><svg spIc="copy"></svg>Copiar</button>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn pri" (click)="d.cerrar()"><svg spIc="check"></svg>Listo</button>
    </div>
  `,
})
export class ClaveTemporalDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ usuario: UsuarioAdmin; clave: string; aviso?: string; nueva: boolean }>;
  private readonly avisos = inject(Avisos);
  protected readonly o = this.d.datos;

  protected copiar(): void {
    void navigator.clipboard?.writeText(this.o.clave).catch(() => undefined);
    this.avisos.ok('Contraseña copiada', this.o.usuario.usuario);
  }
}

/** Nuevo rol: nombre único, descripción y, si se quiere, los permisos de otro rol. */
@Component({
  selector: 'sp-nuevo-rol',
  imports: [FormsModule, MdlH, Icono],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Nuevo rol"></div>
    <div class="mdl-b">
      <div class="fgrid">
        <div class="fld c12" [class.invalid]="mal()">
          <label for="rn-n">Nombre del rol <span class="req">*</span></label>
          <input class="inp" id="rn-n" placeholder="Ej.: Consulta (solo lectura)" maxlength="80" [(ngModel)]="nombre" (input)="mal.set(false)" />
          <div class="err"><svg spIc="alert"></svg>Indique un nombre único.</div>
        </div>
        <div class="fld c12">
          <label for="rn-d">Descripción</label>
          <input class="inp" id="rn-d" maxlength="200" [(ngModel)]="descripcion" />
        </div>
        <div class="fld c12">
          <label for="rn-c">Copiar permisos de</label>
          <select class="sel" id="rn-c" [(ngModel)]="copiarDe">
            <option value="">Sin permisos</option>
            @for (r of roles; track r.codigo) {<option [value]="r.codigo">{{ r.nombre }}</option>}
          </select>
        </div>
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar()">Cancelar</button>
      <button type="button" class="btn pri" [disabled]="guardando()" (click)="crear()">Crear rol</button>
    </div>
  `,
})
export class NuevoRolDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<RolAdmin[], RolAdmin>;
  private readonly api = inject(AdminApi);
  private readonly avisos = inject(Avisos);
  protected readonly roles = this.d.datos;
  protected nombre = '';
  protected descripcion = '';
  protected copiarDe = '';
  protected readonly mal = signal(false);
  protected readonly guardando = signal(false);
  private readonly nombres = computed(() => this.roles.map(r => r.nombre.toLowerCase()));

  protected async crear(): Promise<void> {
    const n = this.nombre.trim().replace(/\s+/g, ' ');
    this.mal.set(!n || this.nombres().includes(n.toLowerCase()));
    if (this.mal()) {
      return;
    }
    this.guardando.set(true);
    try {
      const r = await this.api.crearRol({ nombre: n, descripcion: this.descripcion.trim() || undefined, copiarDe: this.copiarDe || undefined });
      this.avisos.ok('Rol creado', r.nombre);
      this.d.cerrar(r);
    } catch (e) {
      const m = mensajeError(e, 'No se pudo crear el rol');
      if (/nombre/i.test(m)) {
        this.mal.set(true);
      } else {
        this.avisos.error(m);
      }
    } finally {
      this.guardando.set(false);
    }
  }
}
