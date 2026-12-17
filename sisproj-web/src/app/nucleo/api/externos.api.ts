import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { API, formulario, parametros } from './http';
import { BandejaExterna, ExternoDto, Pagina, RegistroExterno } from './modelos';

/** Bandeja externa: documentos que llegan fuera de sissol (correo, ventanilla). */
@Injectable({ providedIn: 'root' })
export class ExternosApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'externos';

  /** ir: código del documento a resaltar (se responde en «Todos» y en su página). */
  bandeja(filtro: string, q: string, pagina: number, tamano = 10, ir?: string): Promise<BandejaExterna> {
    return firstValueFrom(this.http.get<BandejaExterna>(this.b, { params: parametros({ filtro, q, pagina, tamano, ir }) }));
  }

  sinVincular(q: string, pagina: number, tamano = 10): Promise<Pagina<ExternoDto>> {
    return firstValueFrom(this.http.get<Pagina<ExternoDto>>(this.b + '/sin-vincular', { params: parametros({ q, pagina, tamano }) }));
  }

  /** null si el Nº de oficio no existe. */
  porOficio(numero: string): Promise<ExternoDto | null> {
    return firstValueFrom(
      this.http.get<ExternoDto>(this.b + '/oficio', { params: parametros({ numero }), observe: 'response' }).pipe(map(r => (r.status === 204 ? null : r.body))),
    );
  }

  detalle(codigo: string): Promise<ExternoDto> {
    return firstValueFrom(this.http.get<ExternoDto>(`${this.b}/${encodeURIComponent(codigo)}`));
  }

  registrar(r: RegistroExterno, adjuntos: File[]): Promise<ExternoDto> {
    return firstValueFrom(this.http.post<ExternoDto>(this.b, formulario(r, { adjuntos })));
  }

  descartar(codigo: string, motivo: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.b}/${encodeURIComponent(codigo)}/descartar`, { motivo }));
  }

  reactivar(codigo: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.b}/${encodeURIComponent(codigo)}/reactivar`, {}));
  }

  adjunto(codigo: string, archivoId: number): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.b}/${encodeURIComponent(codigo)}/adjuntos/${archivoId}`, { responseType: 'blob' }));
  }
}
