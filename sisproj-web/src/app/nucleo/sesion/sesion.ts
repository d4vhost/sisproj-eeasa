import { Injectable, computed, signal } from '@angular/core';
import { Perfil } from '../api/modelos';

const CLAVE_TOKEN = 'sisproj.token';
const CLAVE_PERFIL = 'sisproj.perfil';
const CLAVE_EXPIRA = 'sisproj.expira';

/** Sesión del usuario: token JWT y perfil (en sessionStorage: se pierde al cerrar la pestaña). */
@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly _perfil = signal<Perfil | null>(leerPerfil());
  readonly perfil = this._perfil.asReadonly();
  readonly activa = computed(() => this._perfil() !== null && !!this.token());
  readonly esAdmin = computed(() => this._perfil()?.rol === 'ADMINISTRADOR');
  readonly esCoordinador = computed(() => !!this._perfil()?.coordinador);
  /** Usuario como en la SISSOL (MMORALES). */
  readonly usuarioMayus = computed(() => (this._perfil()?.usuario ?? '').toUpperCase());

  token(): string | null {
    const t = sessionStorage.getItem(CLAVE_TOKEN);
    const exp = Number(sessionStorage.getItem(CLAVE_EXPIRA) || 0);
    if (!t || (exp && Date.now() > exp)) {
      return null;
    }
    return t;
  }

  iniciar(token: string, expiraEnMs: number, perfil: Perfil): void {
    sessionStorage.setItem(CLAVE_TOKEN, token);
    sessionStorage.setItem(CLAVE_EXPIRA, String(Date.now() + expiraEnMs - 30_000));
    sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfil));
    this._perfil.set(perfil);
  }

  actualizarPerfil(perfil: Perfil): void {
    sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfil));
    this._perfil.set(perfil);
  }

  terminar(): void {
    sessionStorage.removeItem(CLAVE_TOKEN);
    sessionStorage.removeItem(CLAVE_EXPIRA);
    sessionStorage.removeItem(CLAVE_PERFIL);
    this._perfil.set(null);
  }
}

function leerPerfil(): Perfil | null {
  try {
    const p = sessionStorage.getItem(CLAVE_PERFIL);
    return p && sessionStorage.getItem(CLAVE_TOKEN) ? (JSON.parse(p) as Perfil) : null;
  } catch {
    return null;
  }
}
