import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API } from './http';
import { Ingreso, Perfil } from './modelos';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  ingresar(usuario: string, clave: string): Promise<Ingreso> {
    return firstValueFrom(this.http.post<Ingreso>(API + 'auth/ingresar', { usuario, clave }));
  }

  recuperar(dato: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(API + 'auth/recuperar', { dato }));
  }

  perfil(): Promise<Perfil> {
    return firstValueFrom(this.http.get<Perfil>(API + 'auth/perfil'));
  }

  cambiarClave(actual: string, nueva: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(API + 'auth/clave', { actual, nueva }));
  }
}
