import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API, formulario, parametros } from './http';
import { ActividadDto, Cumplimiento, Pagina, SolicitudPlazo } from './modelos';

@Injectable({ providedIn: 'root' })
export class ActividadesApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'actividades';

  agenda(desde?: string, hasta?: string, estado = 'todas'): Promise<ActividadDto[]> {
    return firstValueFrom(this.http.get<ActividadDto[]>(this.b + '/agenda', { params: parametros({ desde, hasta, estado }) }));
  }

  atencion(pagina: number, tamano = 10): Promise<Pagina<ActividadDto>> {
    return firstValueFrom(this.http.get<Pagina<ActividadDto>>(this.b + '/atencion', { params: parametros({ pagina, tamano }) }));
  }

  detalle(id: number): Promise<ActividadDto> {
    return firstValueFrom(this.http.get<ActividadDto>(`${this.b}/${id}`));
  }

  editar(id: number, s: SolicitudPlazo): Promise<ActividadDto> {
    return firstValueFrom(this.http.put<ActividadDto>(`${this.b}/${id}`, s));
  }

  cambiarResponsable(id: number, responsableId: number): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${this.b}/${id}/responsable`, { responsableId }));
  }

  cumplir(id: number, c: Cumplimiento, comprobante: File | null): Promise<ActividadDto> {
    return firstValueFrom(this.http.post<ActividadDto>(`${this.b}/${id}/cumplir`, formulario(c, { comprobante })));
  }

  reabrir(id: number): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.b}/${id}/reabrir`, {}));
  }

  eliminar(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.b}/${id}`));
  }
}
