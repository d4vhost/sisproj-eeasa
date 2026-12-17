import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { ErrorApi } from './modelos';

/** Base del API: relativa al documento (desarrollo: proxy /api → Spring Boot; producción: /sisproj/api). */
export const API = 'api/';

/** Parámetros de consulta sin vacíos. */
export function parametros(o: object): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(o)) {
    if (v !== undefined && v !== null && v !== '') {
      p = p.set(k, String(v));
    }
  }
  return p;
}

/** Mensaje legible de un error del API. */
export function mensajeError(e: unknown, defecto = 'No se pudo completar la acción'): string {
  if (e instanceof HttpErrorResponse) {
    const c = e.error as ErrorApi | null;
    if (c && typeof c === 'object' && c.mensaje) {
      return c.mensaje;
    }
    if (e.status === 0) {
      return 'No hay conexión con el servidor';
    }
    if (e.status === 403) {
      return 'No tiene permiso para esta acción';
    }
    if (e.status === 404) {
      return 'No se encontró el registro';
    }
  }
  return defecto;
}

/** FormData con una parte JSON «datos» y archivos. */
export function formulario(datos: unknown, archivos: Record<string, File | File[] | null | undefined> = {}, nombreDatos = 'datos'): FormData {
  const f = new FormData();
  f.append(nombreDatos, new Blob([JSON.stringify(datos)], { type: 'application/json' }));
  for (const [k, v] of Object.entries(archivos)) {
    if (Array.isArray(v)) {
      v.forEach(a => f.append(k, a, a.name));
    } else if (v) {
      f.append(k, v, v.name);
    }
  }
  return f;
}

/** Archivo descargado del API con el nombre que trae Content-Disposition (exportaciones). */
export interface Descarga {
  blob: Blob;
  nombre: string;
}

export function nombreDescarga(cd: string | null, defecto: string): string {
  if (!cd) {
    return defecto;
  }
  const u = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (u) {
    try {
      return decodeURIComponent(u[1]);
    } catch {
      /* se usa el nombre simple */
    }
  }
  const s = /filename="?([^";]+)"?/i.exec(cd);
  return s ? s[1] : defecto;
}
