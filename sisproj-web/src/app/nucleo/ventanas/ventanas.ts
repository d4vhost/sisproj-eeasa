import { Injectable, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Sesion } from '../sesion/sesion';
import { copiaRect } from './escala';
import { copiaInerte, genio, genioDisponible } from './genio';
import { DefVentana, Geo, REGISTRO_VENTANAS, Ruta, Ventana, hrefDe, leerRuta } from './modelo';

/* Escalonado de la SISSOL (pila.js del prototipo): la 1.ª ventana nace arriba a la izquierda (12, 8) y cada una de las
   siguientes 40 px más abajo y a la derecha; tras 5 escalones empieza otra escalera a la derecha. */
const PASO = 40;
const ESCALONES = 5;
const ANCHO_DEF = 1320;
export const ALTO_MAX = 680;
const MAX_ABIERTAS = 40;

/** Ventanas abiertas: escalera, orden (la última activada al frente), minimizar, maximizar y cerrar. */
@Injectable({ providedIn: 'root' })
export class Ventanas {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly sesion = inject(Sesion);
  private readonly registro = inject(REGISTRO_VENTANAS);

  readonly lista = signal<Ventana[]>([]);
  /** Claves de abajo hacia arriba: la última está al frente. */
  readonly orden = signal<string[]>([]);
  readonly actual = signal<string | null>(null);
  readonly maximizada = signal<string | null>(null);
  /** Tamaño útil del escritorio (#content), en píxeles de la página. */
  readonly escritorio = signal({ ancho: 1600, alto: 800 });
  /** Máscara «Cargando...» de la SISSOL. */
  readonly cargando = signal(false);
  private primeraCarga = true;
  private secMin = 0;
  private tCarga: ReturnType<typeof setTimeout> | undefined;

  readonly frente = computed(() => this.lista().find(v => v.clave === this.actual()) ?? null);
  readonly minimizadas = computed(() => this.lista().filter(v => v.min()).sort((a, b) => a.secMin - b.secMin));
  readonly angosta = computed(() => this.escritorio().ancho < 900);
  /** Lugar de cada ventana en la escalera. */
  readonly geos = computed(() => this.calcularGeos());

  def(nombre: string): DefVentana | undefined {
    return this.registro[nombre];
  }

  // ------------------------------------------------------------------ navegación

  /** Llamado en cada cambio de dirección dentro del sistema. */
  async irA(url: string): Promise<void> {
    const r = leerRuta(url);
    if (!r.nombre || r.nombre === 'inicio') {
      this.actual.set(null);
      this.maximizada.set(null);
      return;
    }
    // el historial de un expediente se ve en su pestaña «Historial»
    if (r.nombre === 'trazabilidad' && r.args[0]) {
      void this.router.navigateByUrl(hrefDe({ nombre: 'expediente', args: [r.args[0]], q: { tab: 'historial' } }), { replaceUrl: true });
      return;
    }
    const d = this.def(r.nombre) ?? this.def('noencontrado')!;
    const ruta = this.def(r.nombre) ? r : { nombre: 'noencontrado', args: [], q: {} };
    const denegada = !!d.soloAdmin && !this.sesion.esAdmin();
    const dd = denegada ? this.def('denegado')! : d;
    const rr: Ruta = denegada ? { nombre: 'denegado', args: [], q: {} } : ruta;
    const clave = dd.clave ? dd.clave(rr) : [rr.nombre, ...rr.args].join('/');
    let v = this.lista().find(x => x.clave === clave);
    const nueva = !v;
    if (!v) {
      const titulo = typeof dd.titulo === 'function' ? dd.titulo(rr) : dd.titulo;
      const icono = typeof dd.icono === 'function' ? dd.icono(rr) : dd.icono;
      v = new Ventana(clave, rr, hrefDe(rr), dd, titulo, icono);
      v.turno = Math.max(0, ...this.lista().map(x => x.turno)) + 1;
      const l = [...this.lista(), v];
      if (l.length > MAX_ABIERTAS) {
        const vieja = l.find(x => x.clave !== this.actual());
        if (vieja) {
          l.splice(l.indexOf(vieja), 1);
        }
      }
      this.lista.set(l);
      this.mostrarCarga();
      v.componente = await dd.cargar();
      v.cargada.set(true);
    } else {
      v.ruta.set(rr);
      v.href = hrefDe(rr);
    }
    if (this.actual() !== clave && this.maximizada() && this.maximizada() !== clave) {
      this.maximizada.set(null);
    }
    v.min.set(false);
    this.actual.set(clave);
    this.alFrente(clave);
    if (nueva) {
      this.lista.update(l => [...l]);
    }
  }

  /** Abre (o trae al frente) la pantalla de esa dirección. */
  abrir(url: string): void {
    void this.router.navigateByUrl(url.replace(/^#/, ''));
  }

  enfocar(v: Ventana): void {
    if (this.actual() === v.clave && !v.min()) {
      return;
    }
    void this.router.navigateByUrl(v.href);
  }

  /** Cambia la dirección de la ventana (p. ej. otra pestaña) sin volver a abrirla. */
  actualizarHref(v: Ventana, q: Record<string, string>, reemplazar = true): void {
    const r = { ...v.ruta(), q };
    v.href = hrefDe(r);
    if (this.actual() === v.clave) {
      void this.router.navigateByUrl(v.href, { replaceUrl: reemplazar });
    }
  }

  async cerrar(v: Ventana): Promise<void> {
    if (v.antesDeCerrar && !(await v.antesDeCerrar())) {
      return;
    }
    const eraActual = this.actual() === v.clave;
    this.lista.update(l => l.filter(x => x !== v));
    this.orden.update(o => o.filter(k => k !== v.clave));
    if (this.maximizada() === v.clave) {
      this.maximizada.set(null);
    }
    if (eraActual) {
      this.irSiguiente();
    }
  }

  minimizar(v: Ventana): void {
    const el = v.elemento;
    const animar = !!el && genioDisponible() && this.maximizada() !== v.clave;
    const R = animar ? copiaRect(el!.getBoundingClientRect()) : null;
    const copia = animar ? copiaInerte(el!) : null;
    v.secMin = ++this.secMin;
    v.min.set(true);
    if (this.maximizada() === v.clave) {
      this.maximizada.set(null);
    }
    if (this.actual() === v.clave) {
      this.irSiguiente();
    }
    if (copia && R) {
      afterNextRender(() => {
        const tab = document.querySelector<HTMLElement>(`#tkbar .tk[data-k="${CSS.escape(v.clave)}"]`);
        genio(copia, R, tab ? copiaRect(tab.getBoundingClientRect()) : null, 1);
      }, { injector: this.injector });
    }
  }

  /** Clic en la pestaña de abajo: la ventana sale de su pestaña y pasa al frente. */
  restaurar(v: Ventana, tab?: HTMLElement): void {
    const T = tab && genioDisponible() ? copiaRect(tab.getBoundingClientRect()) : null;
    void this.router.navigateByUrl(v.href).then(() => {
      if (!T) {
        return;
      }
      afterNextRender(() => {
        const el = v.elemento;
        if (!el) {
          return;
        }
        const R = copiaRect(el.getBoundingClientRect());
        const copia = copiaInerte(el);
        el.style.visibility = 'hidden';
        genio(copia, R, T, -1, () => (el.style.visibility = ''));
      }, { injector: this.injector });
    });
  }

  alternarMax(v: Ventana): void {
    if (this.maximizada() === v.clave) {
      this.maximizada.set(null);
    } else {
      this.maximizada.set(v.clave);
      if (this.actual() !== v.clave) {
        this.enfocar(v);
      }
    }
  }

  cerrarTodo(): void {
    this.lista.set([]);
    this.orden.set([]);
    this.actual.set(null);
    this.maximizada.set(null);
    this.primeraCarga = true;
  }

  /** Nivel (z-index) de la ventana: 1 = la de más atrás. */
  nivel(clave: string): number {
    return this.orden().indexOf(clave) + 1;
  }

  private alFrente(clave: string): void {
    this.orden.update(o => [...o.filter(k => k !== clave), clave]);
  }

  private irSiguiente(): void {
    const vis = this.orden().filter(k => this.lista().some(v => v.clave === k && !v.min()) && k !== this.actual());
    const k = vis[vis.length - 1];
    const v = k ? this.lista().find(x => x.clave === k) : null;
    void this.router.navigateByUrl(v ? v.href : '/inicio');
  }

  private mostrarCarga(): void {
    this.cargando.set(true);
    clearTimeout(this.tCarga);
    this.tCarga = setTimeout(() => this.cargando.set(false), this.primeraCarga ? 650 : 350);
    this.primeraCarga = false;
  }

  private calcularGeos(): Map<string, Geo> {
    const { ancho: CW, alto } = this.escritorio();
    const paso = alto < 800 ? 32 : PASO;
    const col = (ESCALONES - 1) * paso + 200;
    const m = new Map<string, Geo>();
    const act = this.actual();
    const l = [...this.lista()].sort((a, b) => a.turno - b.turno);
    let n = 0;
    for (const v of l) {
      const ancho = v.def.ancho ?? ANCHO_DEF;
      if (CW < 900) {
        m.set(v.clave, { l: 12, t: 8, w: Math.max(320, CW - 24) });
        continue;
      }
      if (v.min() && v.clave !== act) {
        continue;
      }
      const cols = Math.max(1, Math.floor((CW - 24 - 480 - (ESCALONES - 1) * paso) / col) + 1);
      const j = n % ESCALONES;
      const c = Math.floor(n / ESCALONES) % cols;
      n++;
      const gl = 12 + c * col + j * paso;
      const left = Math.max(12, Math.min(gl, CW - 12 - 480));
      m.set(v.clave, { l: left, t: 8 + j * paso, w: Math.max(360, Math.min(ancho, CW - 12 - left)) });
    }
    return m;
  }
}
