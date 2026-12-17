import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API, parametros } from './http';
import { ConteoNotificaciones, ConteoPendientes, CorreoAviso, FilaTrazabilidad, Notificacion, Pagina, Preferencias } from './modelos';

@Injectable({ providedIn: 'root' })
export class NotificacionesApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'notificaciones';

  listar(filtro: string, pagina: number, tamano = 10): Promise<Pagina<Notificacion>> {
    return firstValueFrom(this.http.get<Pagina<Notificacion>>(this.b, { params: parametros({ filtro, pagina, tamano }) }));
  }

  conteo(): Promise<ConteoNotificaciones> {
    return firstValueFrom(this.http.get<ConteoNotificaciones>(this.b + '/conteo'));
  }

  leida(id: number): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.b}/${id}/leida`, {}));
  }

  todasLeidas(): Promise<void> {
    return firstValueFrom(this.http.post<void>(this.b + '/leidas', {}));
  }

  preferencias(): Promise<Preferencias> {
    return firstValueFrom(this.http.get<Preferencias>(this.b + '/preferencias'));
  }

  guardarPreferencias(p: Preferencias): Promise<Preferencias> {
    return firstValueFrom(this.http.put<Preferencias>(this.b + '/preferencias', p));
  }

  vistaPrevia(aviso: string, actividad?: number | null, dias?: number | null): Promise<CorreoAviso> {
    return firstValueFrom(this.http.get<CorreoAviso>(this.b + '/vista-previa', { params: parametros({ aviso, actividad: actividad ?? undefined, dias: dias ?? undefined }) }));
  }

  correoPrueba(): Promise<void> {
    return firstValueFrom(this.http.post<void>(this.b + '/prueba', {}));
  }
}

/** Contadores del menú (Pendientes, Trámites, Agenda) y de la campana; se refrescan tras cada cambio y cada minuto. */
@Injectable({ providedIn: 'root' })
export class Contadores {
  private readonly http = inject(HttpClient);
  readonly pendientes = signal<ConteoPendientes>({ porClasificar: 0, atencion: 0, total: 0, sissol: 0, externos: 0, vencidas: 0, avisos: 0 });
  private t: ReturnType<typeof setTimeout> | undefined;

  refrescar(): void {
    clearTimeout(this.t);
    this.t = setTimeout(() => {
      this.http.get<ConteoPendientes>(API + 'pendientes/conteo').subscribe({ next: c => this.pendientes.set(c), error: () => undefined });
    }, 150);
  }
}

@Injectable({ providedIn: 'root' })
export class TrazabilidadApi {
  private readonly http = inject(HttpClient);

  listar(q: string, pagina: number, tamano = 12): Promise<Pagina<FilaTrazabilidad>> {
    return firstValueFrom(this.http.get<Pagina<FilaTrazabilidad>>(API + 'trazabilidad', { params: parametros({ q, pagina, tamano }) }));
  }
}
