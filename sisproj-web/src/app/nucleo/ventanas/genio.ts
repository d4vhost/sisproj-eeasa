/* SISPROJ · Efecto «genio» al minimizar (la ventana se succiona hacia su pestaña de abajo) y al restaurar (sale de ella). */
import { Recuadro, rectUI } from './escala';

const EASE = 'cubic-bezier(.22,.61,.36,1)';
const MS = { min: 300, rest: 280 };

export const genioDisponible = (): boolean =>
  !!Element.prototype.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Copia inerte de una ventana para animarla. */
export function copiaInerte(el: HTMLElement): HTMLElement {
  const c = el.cloneNode(true) as HTMLElement;
  c.removeAttribute('id');
  c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  c.querySelectorAll('.win-rsz, .sp-tapa').forEach(x => x.remove());
  c.setAttribute('inert', '');
  c.style.animation = 'none';
  return c;
}

/** dir 1 = minimizar (de R hacia T); dir -1 = restaurar (de T hacia R). */
export function genio(el: HTMLElement, R0: Recuadro, T0: Recuadro | null, dir: 1 | -1, listo?: () => void): void {
  let hecho = false;
  const capa = document.createElement('div');
  capa.className = 'gn-layer';
  const fin = () => {
    if (hecho) {
      return;
    }
    hecho = true;
    capa.remove();
    listo?.();
  };
  if (!T0 || !genioDisponible()) {
    fin();
    return;
  }
  const R = rectUI(R0);
  const T = rectUI(T0);
  const C = document.createElement('div');
  C.className = 'gn-clip';
  capa.appendChild(C);
  C.appendChild(el);
  Object.assign(el.style, {
    position: 'absolute', left: R.left + 'px', top: R.top + 'px', width: R.width + 'px', height: R.height + 'px',
    margin: '0', transformOrigin: '0 0', overflow: 'hidden', visibility: 'visible', zIndex: 'auto',
  });
  document.body.appendChild(capa);
  const P = (a: [number, number][]) => 'polygon(' + a.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ') + ')';
  const my = R.top + (T.top - R.top) * 0.55;
  const tm = (T.top + T.bottom) / 2;
  const k0 = P([[R.left, R.top], [R.right, R.top], [R.right, R.top + R.height / 2], [R.right, R.bottom], [R.left, R.bottom], [R.left, R.top + R.height / 2]]);
  const k1 = P([[R.left, R.top], [R.right, R.top], [R.right - (R.right - T.right) * 0.3, my], [T.right, T.bottom], [T.left, T.bottom], [R.left + (T.left - R.left) * 0.3, my]]);
  const k2 = P([[T.left, T.top], [T.right, T.top], [T.right, tm], [T.right, T.bottom], [T.left, T.bottom], [T.left, tm]]);
  const sx = Math.max(0.02, T.width / R.width);
  const sy = Math.max(0.02, T.height / R.height);
  const t1 = `translate(${((T.left - R.left) * 0.12).toFixed(1)}px, ${((T.top - R.top) * 0.28).toFixed(1)}px) scale(${(1 - (1 - sx) * 0.12).toFixed(3)}, ${(1 - (1 - sy) * 0.42).toFixed(3)})`;
  const t2 = `translate(${(T.left - R.left).toFixed(1)}px, ${(T.top - R.top).toFixed(1)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  const kc: Keyframe[] = [{ clipPath: k0, offset: 0 }, { clipPath: k1, offset: 0.45 }, { clipPath: k2, offset: 1 }];
  const kt: Keyframe[] = [
    { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1, offset: 0 },
    { transform: t1, opacity: 1, offset: 0.45 },
    { transform: t2, opacity: 0.2, offset: 1 },
  ];
  const alReves = (l: Keyframe[]) => l.slice().reverse().map(k => ({ ...k, offset: 1 - (k.offset as number) }));
  const o: KeyframeAnimationOptions = { duration: dir < 0 ? MS.rest : MS.min, easing: EASE, fill: 'both' };
  C.animate(dir < 0 ? alReves(kc) : kc, o);
  const a = el.animate(dir < 0 ? alReves(kt) : kt, o);
  a.onfinish = fin;
  a.oncancel = fin;
  setTimeout(fin, 1000);
}
