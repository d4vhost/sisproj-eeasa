import { InjectionToken, Type, WritableSignal, signal } from '@angular/core';

/** Dirección de una ventana: #/expediente/JUR-2026-0017?tab=docs → { nombre: 'expediente', args: ['JUR-2026-0017'], q: { tab: 'docs' } }. */
export interface Ruta {
  nombre: string;
  args: string[];
  q: Record<string, string>;
}

/** Cómo se abre cada pantalla como ventana. */
export interface DefVentana {
  cargar: () => Promise<Type<unknown>>;
  titulo: string | ((r: Ruta) => string);
  icono: string | ((r: Ruta) => string);
  /** Id del menú que queda marcado. */
  nav?: string;
  ancho?: number;
  /** Alto fijo (px); lo que no cabe se desplaza por dentro. */
  alto?: number;
  soloAdmin?: boolean;
  /** Clave de la ventana (la misma clave = la misma ventana). Por defecto nombre/args. */
  clave?: (r: Ruta) => string;
}

export const REGISTRO_VENTANAS = new InjectionToken<Record<string, DefVentana>>('REGISTRO_VENTANAS');

export interface Geo {
  l: number;
  t: number;
  w: number;
}

export interface Pos {
  x: number;
  y: number;
  w?: number;
  h?: number;
}

/** Una ventana abierta. Su pantalla sigue viva aunque quede atrás o minimizada. */
export class Ventana {
  readonly titulo: WritableSignal<string>;
  readonly ruta: WritableSignal<Ruta>;
  readonly min = signal(false);
  readonly pos = signal<Pos>({ x: 0, y: 0 });
  readonly cargada = signal(false);
  /** Turno en la escalera (orden de apertura). */
  turno = 0;
  /** Orden en que se minimizó (barra de abajo). */
  secMin = 0;
  componente: Type<unknown> | null = null;
  elemento: HTMLElement | null = null;
  /** Respuesta de la pantalla al pedir cerrarla (p. ej. cambios sin guardar). */
  antesDeCerrar: (() => boolean | Promise<boolean>) | null = null;

  constructor(
    readonly clave: string,
    ruta: Ruta,
    public href: string,
    readonly def: DefVentana,
    titulo: string,
    public icono: string,
  ) {
    this.titulo = signal(titulo);
    this.ruta = signal(ruta);
  }
}

export const VENTANA = new InjectionToken<Ventana>('VENTANA');

export function leerRuta(url: string): Ruta {
  const h = url.replace(/^#?\/?/, '');
  const [p, qs] = h.split('?');
  const partes = (p || '').split('/').filter(Boolean).map(decodeURIComponent);
  const q: Record<string, string> = {};
  (qs || '').split('&').filter(Boolean).forEach(kv => {
    const [k, v] = kv.split('=');
    q[decodeURIComponent(k)] = decodeURIComponent((v || '').replace(/\+/g, ' '));
  });
  return { nombre: partes[0] || '', args: partes.slice(1), q };
}

export function hrefDe(r: Ruta): string {
  const q = Object.entries(r.q).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  return '/' + [r.nombre, ...r.args.map(encodeURIComponent)].join('/') + (q ? '?' + q : '');
}
