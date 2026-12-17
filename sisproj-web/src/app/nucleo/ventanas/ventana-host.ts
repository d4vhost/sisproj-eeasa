import { DestroyRef, Directive, ElementRef, afterNextRender, computed, effect, inject, untracked } from '@angular/core';
import { rectUI, zoomUI } from './escala';
import { VENTANA } from './modelo';
import { ALTO_MAX, Ventanas } from './ventanas';

const CURSOR: Record<string, string> = { nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw' };
const BARRA = '.page>.ph, .xwin .dh-top';
const NO_MUEVE = 'button,a,input,select,textarea,label,.win-ctl,.acts,.dh-acts,[data-act],.ph h1,.dh-tt';
const LISTAS_PROPIAS = '.ag-area, .nt-area';

/**
 * Comportamiento de ventana de la SISSOL para la pantalla que lo usa (hostDirectives): lugar en la escalera, orden,
 * mover desde la barra azul, cambiar el tamaño desde las 4 esquinas, doble clic = maximizar, y acomodo del alto
 * (la lista principal se desplaza por dentro con el paginador a la vista; ver pantallas-chicas.css).
 */
@Directive({
  selector: '[spVentana]',
  host: {
    '[class.sp-ven]': 'true',
    '[class.wpos]': '!vs.angosta()',
    '[class.sp-atras]': '!esFrente()',
    '[class.sp-min]': 'v.min()',
    '[class.sp-max]': 'maximizada()',
    '[class.wsized]': '!!v.pos().h && !maximizada()',
    '[style.--gl.px]': 'geo().l',
    '[style.--gt.px]': 'geo().t',
    '[style.--gw.px]': 'geo().w',
    '[style.--gh.px]': 'altoFijo()',
    '[style.--x.px]': 'v.pos().x',
    '[style.--y.px]': 'v.pos().y',
    '[style.--z]': 'vs.nivel(v.clave)',
    '[style.width.px]': 'maximizada() ? null : v.pos().w ?? null',
    '[style.height.px]': 'maximizada() ? null : v.pos().h ?? null',
    '(dblclick)': 'dobleClic($event)',
  },
})
export class VentanaHost {
  protected readonly v = inject(VENTANA);
  protected readonly vs = inject(Ventanas);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  protected readonly esFrente = computed(() => this.vs.actual() === this.v.clave && !this.v.min());
  protected readonly maximizada = computed(() => this.vs.maximizada() === this.v.clave);
  protected readonly geo = computed(() => this.vs.geos().get(this.v.clave) ?? { l: 12, t: 8, w: 1320 });
  protected readonly altoFijo = computed(() => {
    const a = this.v.def.alto;
    if (!a || this.v.pos().h) {
      return 0;
    }
    return Math.max(240, Math.min(a, this.vs.escritorio().alto - this.geo().t - 8));
  });
  private altoFit = 0;

  constructor() {
    this.v.elemento = this.el;
    afterNextRender(() => {
      for (const d of ['nw', 'ne', 'sw', 'se']) {
        const i = document.createElement('i');
        i.className = 'win-rsz';
        i.dataset['d'] = d;
        i.setAttribute('aria-hidden', 'true');
        this.el.appendChild(i);
      }
      const tapa = document.createElement('i');
      tapa.className = 'sp-tapa';
      tapa.setAttribute('aria-hidden', 'true');
      this.el.appendChild(tapa);
      this.el.addEventListener('pointerdown', e => this.presionar(e), true);
      let q = 0;
      const mo = new MutationObserver(() => {
        if (q) {
          return;
        }
        q = requestAnimationFrame(() => {
          q = 0;
          this.reacomodar();
        });
      });
      mo.observe(this.el, { childList: true, subtree: true });
      this.destroy.onDestroy(() => mo.disconnect());
      this.acomodar();
    });
    // al cambiar el escritorio, el lugar, el tamaño o maximizar: se vuelve a acomodar el alto
    effect(() => {
      this.vs.escritorio();
      this.geo();
      this.v.pos();
      this.maximizada();
      this.v.min();
      untracked(() => requestAnimationFrame(() => this.acomodar()));
    });
  }

  protected dobleClic(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (t.closest(BARRA) && !t.closest('button,a,input,select,.win-ctl,[data-act],.ph h1,.dh-tt') && this.esFrente()) {
      this.vs.alternarMax(this.v);
    }
  }

  private presionar(e: PointerEvent): void {
    if (e.button !== 0) {
      return;
    }
    const t = e.target as HTMLElement;
    const atras = !this.esFrente();
    if (atras) {
      if (t.closest('.win-ctl')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      this.vs.enfocar(this.v);
    }
    if (this.maximizada() || this.vs.angosta()) {
      return;
    }
    const rz = t.closest<HTMLElement>('.win-rsz');
    let modo = rz ? rz.dataset['d'] || 'se' : '';
    if (!modo) {
      const barra = this.el.querySelector<HTMLElement>(':scope>.ph, :scope>.dh>.dh-top, :scope>.dh-top');
      if (atras) {
        if (barra) {
          const b = barra.getBoundingClientRect();
          if (e.clientY >= b.top && e.clientY <= b.bottom) {
            modo = 'move';
          }
        }
      } else if (t.closest(BARRA) && !t.closest(NO_MUEVE)) {
        modo = 'move';
      }
    }
    if (!modo) {
      return;
    }
    e.preventDefault();
    this.mover(modo, e.clientX, e.clientY);
  }

  /** Mover (desde la barra azul) o cambiar el tamaño (desde una esquina). Mínimo 480 × 240 px. */
  private mover(modo: string, sx0: number, sy0: number): void {
    const c = this.el.parentElement;
    if (!c) {
      return;
    }
    const Z = zoomUI();
    const P0 = { ...this.v.pos() };
    const r0 = rectUI(this.el.getBoundingClientRect(), Z);
    const cr = rectUI(c.getBoundingClientRect(), Z);
    const sx = sx0 / Z;
    const sy = sy0 / Z;
    document.body.classList.add(modo === 'move' ? 'wdrag' : 'wrsz-' + CURSOR[modo]);
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX / Z - sx;
      const dy = ev.clientY / Z - sy;
      if (modo === 'move') {
        // la barra de título siempre queda a la vista dentro del escritorio
        const L = Math.min(Math.max(r0.left + dx, cr.left - r0.width + 140), cr.right - 140);
        const T = Math.min(Math.max(r0.top + dy, cr.top), cr.bottom - 40);
        this.v.pos.set({ ...P0, x: Math.round(P0.x + L - r0.left), y: Math.round(P0.y + T - r0.top) });
        return;
      }
      let L = r0.left;
      let T = r0.top;
      let W = r0.width;
      let H = r0.height;
      if (modo.includes('e')) {
        W = Math.min(r0.width + dx, cr.right - r0.left - 4);
      }
      if (modo.includes('w')) {
        L = Math.max(cr.left + 4, Math.min(r0.left + dx, r0.right - 480));
        W = r0.right - L;
      }
      if (modo.includes('s')) {
        H = r0.height + dy;
      }
      if (modo.includes('n')) {
        T = Math.max(cr.top, Math.min(r0.top + dy, r0.bottom - 240));
        H = r0.bottom - T;
      }
      this.v.pos.set({
        x: Math.round(P0.x + L - r0.left),
        y: Math.round(P0.y + T - r0.top),
        w: Math.max(480, Math.round(W)),
        h: /[ns]/.test(modo) ? Math.max(240, Math.round(H)) : P0.h,
      });
    };
    const up = () => {
      document.body.classList.remove('wdrag', 'wrsz-nwse', 'wrsz-nesw');
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  // ------------------------------------------------------------------ alto (wsFitLive del prototipo)

  private quitarAcomodo(): void {
    this.el.classList.remove('wfit', 'wpie');
    this.el.style.removeProperty('--gfit');
    this.el.querySelectorAll('.wf-m, .wf-c, .wf-e').forEach(x => x.classList.remove('wf-m', 'wf-c', 'wf-e'));
  }

  private acomodar(): void {
    const c = this.el.parentElement;
    this.quitarAcomodo();
    this.altoFit = 0;
    if (!c || this.vs.angosta() || this.v.min()) {
      return;
    }
    const mx = this.maximizada();
    const gt = mx ? 0 : this.geo().t + this.v.pos().y;
    const alto = (this.altoFit = Math.max(200, mx ? c.clientHeight : Math.min(ALTO_MAX, c.clientHeight - gt - 8)));
    if (this.el.classList.contains('page') && !this.el.classList.contains('wsized') && this.el.offsetHeight > alto + 1) {
      this.el.classList.add('wfit');
      this.el.style.setProperty('--gfit', alto + 'px');
      this.cadena();
    }
    if (!mx && gt + this.el.offsetHeight + 34 > c.clientHeight) {
      this.el.classList.add('wpie');
    }
  }

  private reacomodar(): void {
    if (this.vs.angosta() || this.v.min()) {
      return;
    }
    if (this.el.classList.contains('wsized')) {
      if (this.el.classList.contains('wfit')) {
        this.quitarAcomodo();
      }
      return;
    }
    if (this.el.classList.contains('wfit')) {
      this.cadena();
    } else if (this.altoFit && this.el.offsetHeight > this.altoFit + 1) {
      this.acomodar();
    }
  }

  /** Marca la parte de la ventana que se desplaza (wf-m) y el camino hasta la lista que se encoge (wf-c → wf-e). */
  private cadena(): void {
    const lw = this.el;
    lw.querySelectorAll('.wf-m, .wf-c, .wf-e').forEach(x => x.classList.remove('wf-m', 'wf-c', 'wf-e'));
    const vis = (x: Element) => (x as HTMLElement).offsetHeight > 0;
    const hijos = [...lw.children].filter(x => !x.matches('.ph, .win-rsz, .sp-tapa') && vis(x)) as HTMLElement[];
    if (!hijos.length) {
      return;
    }
    const e =
      ([...lw.querySelectorAll(LISTAS_PROPIAS)].find(vis) as HTMLElement | undefined) ||
      ([...lw.querySelectorAll('.tbl-wrap')].filter(vis) as HTMLElement[]).sort((a, b) => b.offsetHeight - a.offsetHeight)[0];
    const m = (e && hijos.find(h => h.contains(e))) || [...hijos].sort((a, b) => b.offsetHeight - a.offsetHeight)[0];
    m.classList.add('wf-m');
    if (!e || !m.contains(e)) {
      return;
    }
    const cad: HTMLElement[] = [];
    for (let n = e.parentElement; n && n !== lw; n = n.parentElement) {
      cad.push(n);
    }
    const ok = cad.every(n => {
      const d = getComputedStyle(n);
      return d.display === 'block' || (d.display === 'flex' && d.flexDirection === 'column');
    });
    if (!ok) {
      return;
    }
    cad.forEach(n => n.classList.add('wf-c'));
    e.classList.add('wf-e');
  }
}
