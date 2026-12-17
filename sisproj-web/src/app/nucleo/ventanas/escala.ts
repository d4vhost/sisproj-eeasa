/* SISPROJ · Escala de la interfaz: con poco alto útil (laptop de 13") todo se ve al 90 % (html.zchica, ver pantallas-chicas.css). */

export const UI_ZOOM = 0.9;
const UI_ZOOM_ALTO = 820;

export function aplicarEscala(): void {
  document.documentElement.classList.toggle('zchica', innerHeight < UI_ZOOM_ALTO);
}

export function zoomUI(): number {
  return document.documentElement.classList.contains('zchica') ? UI_ZOOM : 1;
}

export interface Recuadro {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/** Recuadro en píxeles de pantalla → píxeles de la página (con la interfaz al 90 %). */
export function rectUI(r: Recuadro | DOMRect, z = zoomUI()): Recuadro {
  return { left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z };
}

export function copiaRect(r: DOMRect): Recuadro {
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
}
