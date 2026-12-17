import { Component, DestroyRef, ElementRef, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { filter } from 'rxjs';
import { CatalogoServicio } from '../nucleo/api/catalogo';
import { API } from '../nucleo/api/http';
import { Notificacion } from '../nucleo/api/modelos';
import { Contadores, NotificacionesApi } from '../nucleo/api/notificaciones.api';
import { rel } from '../nucleo/formato/formato';
import { Avisos } from '../nucleo/ui/avisos';
import { Dialogos } from '../nucleo/ui/dialogos';
import { Icono } from '../nucleo/ui/icono';
import { Menus } from '../nucleo/ui/menu';
import { Avatar } from '../nucleo/ui/presentacion';
import { Sesion } from '../nucleo/sesion/sesion';
import { BarraTareas } from '../nucleo/ventanas/barra-tareas';
import { Escritorio } from '../nucleo/ventanas/escritorio';
import { Ventanas } from '../nucleo/ventanas/ventanas';
import { CambiarClave } from './cambiar-clave';
import { ElementoMenu, LATERAL, MENU, Opcion, esOpcion } from './menu-datos';

interface Rapida {
  expedientes?: { codigo: string; asunto: string; procesoId: string }[];
  tramites?: { emtrId: number; numero: string; oficio?: string; asunto?: string }[];
  externos?: { codigo: string; oficio: string; remitente: string; asunto: string }[];
  personas?: { nombre: string; rol: string; expediente: string }[];
}

const ICONO_AVISO: Record<string, [string, string]> = {
  sis: ['b', 'inbox'], ext: ['v', 'inbox'], venc: ['r', 'alarm'], hoy: ['r', 'alarm'], rec: ['a', 'bell'], pend: ['a', 'clock'],
  act: ['', 'calendar'], doc: ['v', 'file'], asig: ['g', 'folder'], sys: ['', 'settings'],
};

/** Estructura del sistema como la SISSOL: barra de menús arriba, escritorio con ventanas y barra de minimizadas abajo. */
@Component({
  selector: 'sp-shell',
  imports: [RouterLink, Icono, Avatar, Escritorio, BarraTareas],
  templateUrl: './shell.html',
  host: { '(document:click)': 'clicFuera($event)', '(document:keydown)': 'atajo($event)' },
})
export class Shell {
  protected readonly sesion = inject(Sesion);
  protected readonly vs = inject(Ventanas);
  protected readonly cat = inject(CatalogoServicio);
  protected readonly cont = inject(Contadores);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly menus = inject(Menus);
  private readonly avisos = inject(Avisos);
  private readonly dialogos = inject(Dialogos);
  private readonly notifApi = inject(NotificacionesApi);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly menu = MENU;
  protected readonly lateral = LATERAL;
  protected readonly procLateral = signal<string | null>(null);
  protected readonly abierto = signal<string | null>(null);
  protected readonly subAbierto = signal<string | null>(null);
  protected readonly mobOpen = signal(false);
  protected readonly campanaAbierta = signal(false);
  protected readonly avisosCampana = signal<Notificacion[]>([]);
  protected readonly q = signal('');
  protected readonly rapida = signal<Rapida | null>(null);
  protected readonly dkNotiOff = signal(false);
  protected readonly listo = signal(false);
  private tBuscar: ReturnType<typeof setTimeout> | undefined;

  /** Menú marcado según la ventana del frente. */
  protected readonly navActual = computed(() => {
    const v = this.vs.frente();
    if (!v) {
      return '';
    }
    // la ventana de un proceso marca el proceso, no «Expedientes jurídicos»
    if (v.ruta().nombre === 'expedientes' && v.ruta().q['mod']) {
      return '';
    }
    return v.def.nav ?? v.ruta().nombre;
  });
  protected readonly procActual = computed(() => {
    const v = this.vs.frente();
    return v && v.ruta().nombre === 'expedientes' ? v.ruta().q['mod'] || '' : '';
  });
  protected readonly grpActual = computed(() => {
    const v = this.vs.frente();
    return v && v.ruta().nombre === 'expedientes' ? v.ruta().q['grupo'] || '' : '';
  });
  protected readonly pendTotal = computed(() => this.cont.pendientes().total);

  constructor() {
    // primero el catálogo (nombres de procesos, personas y listas); luego la ventana de la dirección
    void this.cat.cargar().then(() => {
      this.listo.set(true);
      void this.vs.irA(this.router.url);
      // contraseña temporal (cuenta nueva o restablecida): se cambia antes de seguir
      if (this.sesion.perfil()?.cambiarClave) {
        this.dialogos.abrir(CambiarClave, { obligatoria: true }, { fija: true });
      }
    });
    const sub = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => {
      this.cerrarMenus();
      this.campanaAbierta.set(false);
      this.mobOpen.set(false);
      if (this.listo()) {
        void this.vs.irA((e as NavigationEnd).urlAfterRedirects);
      }
      this.cont.refrescar();
    });
    const t = setInterval(() => this.cont.refrescar(), 60_000);
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      clearInterval(t);
      document.body.classList.remove('wmax', 'tkon');
    });
    this.cont.refrescar();
    effect(() => {
      const f = this.vs.frente();
      document.body.classList.toggle('wmax', !!f && this.vs.maximizada() === f.clave);
      document.title = (f ? f.titulo() : 'Inicio') + ' · SISPROJ';
    });
  }

  // ------------------------------------------------------------------ menú

  protected cuenta(o: Opcion): number {
    const c = this.cont.pendientes();
    switch (o.cuenta) {
      case 'pend': return c.total;
      case 'sissol': return c.sissol;
      case 'externos': return c.externos;
      case 'vencidas': return c.vencidas;
      case 'avisos': return c.avisos;
      default: return 0;
    }
  }

  protected opcionesDe(items: ElementoMenu[]): Opcion[] {
    return items.filter(esOpcion);
  }

  /** La máscara «Cargando...» empieza bajo la barra de menús. */
  protected topMascara(): number {
    return this.el.querySelector<HTMLElement>('#content')?.offsetTop ?? 0;
  }

  protected cuentaGrupo(ids: Opcion[]): number {
    return ids.reduce((a, o) => a + this.cuenta(o), 0);
  }

  protected grupoMarcado(items: Opcion[], id: string): boolean {
    return items.some(o => o.id === this.navActual()) || (id === 'exp' && !!this.procActual());
  }

  protected abrirMenu(id: string, e: Event): void {
    e.stopPropagation();
    this.campanaAbierta.set(false);
    this.subAbierto.set(null);
    this.abierto.set(this.abierto() === id ? null : id);
  }

  /** Con un menú abierto, pasar el ratón por otro lo abre (como en la SISSOL). */
  protected pasar(id: string): void {
    if (this.abierto() && this.abierto() !== id) {
      this.abierto.set(id);
      this.subAbierto.set(null);
    }
  }

  protected alternarSub(id: string, e: Event): void {
    if ((e.target as HTMLElement).closest('.mb-fly')) {
      return;
    }
    e.stopPropagation();
    this.subAbierto.set(this.subAbierto() === id ? null : id);
  }

  protected cerrarMenus(): void {
    this.abierto.set(null);
    this.subAbierto.set(null);
  }

  protected clicFuera(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (!t.closest('.mb-it')) {
      this.cerrarMenus();
    }
    if (!t.closest('.mb-nt')) {
      this.campanaAbierta.set(false);
    }
    if (!t.closest('#gsw')) {
      this.rapida.set(null);
    }
  }

  protected atajo(e: KeyboardEvent): void {
    const a = document.activeElement;
    if (e.key === '/' && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) {
      const i = this.el.querySelector<HTMLInputElement>('#gs');
      if (i && i.offsetParent) {
        e.preventDefault();
        i.focus();
      }
    }
    if (e.key === 'Escape') {
      this.cerrarMenus();
      this.campanaAbierta.set(false);
      this.rapida.set(null);
    }
  }

  // ------------------------------------------------------------------ campana

  protected async campana(e: Event): Promise<void> {
    e.stopPropagation();
    this.cerrarMenus();
    if (this.campanaAbierta()) {
      this.campanaAbierta.set(false);
      return;
    }
    try {
      const p = await this.notifApi.listar('todas', 1, 8);
      this.avisosCampana.set(p.contenido);
      this.campanaAbierta.set(true);
    } catch {
      this.avisos.error('No se pudieron leer las notificaciones');
    }
  }

  protected icAviso(n: Notificacion): [string, string] {
    return ICONO_AVISO[n.tipo] ?? ['', 'bell'];
  }

  protected relAviso(n: Notificacion): string {
    return `${rel(n.fechaHora)} · ${n.fechaHora.slice(11, 16)}`;
  }

  protected async marcarLeidas(): Promise<void> {
    await this.notifApi.todasLeidas();
    this.avisosCampana.update(l => l.map(n => ({ ...n, leida: true })));
    this.cont.refrescar();
    this.avisos.ok('Notificaciones marcadas como leídas');
  }

  protected abrirAviso(n: Notificacion): void {
    this.campanaAbierta.set(false);
    if (!n.leida) {
      void this.notifApi.leida(n.id).then(() => this.cont.refrescar());
    }
    const destino = destinoAviso(n);
    if (destino) {
      void this.router.navigateByUrl(destino);
    }
  }

  // ------------------------------------------------------------------ búsqueda global

  protected buscar(v: string): void {
    this.q.set(v);
    clearTimeout(this.tBuscar);
    if (v.trim().length < 2) {
      this.rapida.set(null);
      return;
    }
    this.tBuscar = setTimeout(() => {
      this.http.get<Rapida>(API + 'busqueda/rapida', { params: { q: v.trim() } }).subscribe({ next: r => this.rapida.set(r), error: () => this.rapida.set({}) });
    }, 250);
  }

  protected buscarAvanzada(): void {
    const v = this.q().trim();
    if (v) {
      this.rapida.set(null);
      void this.router.navigateByUrl('/busqueda?q=' + encodeURIComponent(v));
    }
  }

  protected irRapida(url: string): void {
    this.rapida.set(null);
    void this.router.navigateByUrl(url);
  }

  protected icProceso(id: string): string {
    return this.cat.proceso(id)?.icono || 'folder';
  }

  protected hayRapida(r: Rapida): boolean {
    return !!(r.expedientes?.length || r.tramites?.length || r.externos?.length || r.personas?.length);
  }

  // ------------------------------------------------------------------ usuario

  protected menuUsuario(e: Event): void {
    const p = this.sesion.perfil();
    if (!p) {
      return;
    }
    this.menus.abrir(
      e.currentTarget as HTMLElement,
      [
        { html: `<div style="padding:8px 10px 6px"><div class="b">${esc(p.nombre)}</div><div class="small muted">${esc(p.cargo || '')} · ${esc(p.rolNombre || p.rol)}</div><div class="xs faint mt4">${esc(p.correo || '')}</div></div>` },
        '-',
        { texto: 'Preferencias de notificaciones', icono: 'bell', accion: () => void this.router.navigateByUrl('/notificaciones?tab=pref') },
        { texto: 'Cambiar contraseña', icono: 'lock', accion: () => this.dialogos.abrir(CambiarClave) },
        '-',
        { texto: 'Cerrar sesión', icono: 'logout', clase: 'dan', accion: () => this.salir() },
      ],
      { derecha: true, ancho: 260 },
    );
  }

  protected salir(): void {
    this.sesion.terminar();
    this.vs.cerrarTodo();
    this.dialogos.cerrarTodas();
    void this.router.navigateByUrl('/login');
  }
}

/** A dónde lleva cada aviso. */
export function destinoAviso(n: Notificacion): string | null {
  switch (n.refTipo) {
    case 'exp': return '/expediente/' + encodeURIComponent(n.refId || '');
    case 'act': return '/expediente/' + encodeURIComponent(n.refId || '') + '?tab=plazos';
    case 'sis': return '/sissol?open=' + encodeURIComponent(n.refId || '');
    case 'ext': return '/correos?hl=' + encodeURIComponent(n.refId || '');
    case 'usr': return '/usuarios';
    default: return '/notificaciones';
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
