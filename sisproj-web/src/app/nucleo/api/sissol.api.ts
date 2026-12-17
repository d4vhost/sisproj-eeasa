import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API, parametros } from './http';
import { BandejaSissol, FichaTramite, Pagina, TramiteFila } from './modelos';

export interface FiltroBandeja {
  filtro?: string;
  q?: string;
  estado?: string;
  orden?: string;
  dir?: number;
  pagina?: number;
  tamano?: number;
  /** emtrId a resaltar: se responde con su pestaña y su página. */
  ir?: number;
}

/** Trámites de sissol (solo lectura sobre las vistas VW_JUR_*). */
@Injectable({ providedIn: 'root' })
export class SissolApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'sissol/';

  bandeja(f: FiltroBandeja): Promise<BandejaSissol> {
    return firstValueFrom(this.http.get<BandejaSissol>(this.b + 'tramites', { params: parametros(f) }));
  }

  /** Trámites sin vincular para «Vincular trámite» desde un expediente (primero los sugeridos para él). */
  paraExpediente(codigo: string): Promise<TramiteFila[]> {
    return firstValueFrom(this.http.get<TramiteFila[]>(this.b + '/por-vincular', { params: parametros({ expediente: codigo }) }));
  }

  porClasificar(q: string, pagina: number, tamano = 10): Promise<Pagina<TramiteFila>> {
    return firstValueFrom(this.http.get<Pagina<TramiteFila>>(this.b + 'por-clasificar', { params: parametros({ q, pagina, tamano }) }));
  }

  descartados(q: string, pagina: number, tamano = 10): Promise<Pagina<TramiteFila>> {
    return firstValueFrom(this.http.get<Pagina<TramiteFila>>(this.b + 'descartados', { params: parametros({ q, pagina, tamano }) }));
  }

  buscar(numero: string, candidatos = false): Promise<TramiteFila[]> {
    return firstValueFrom(this.http.get<TramiteFila[]>(this.b + 'buscar', { params: parametros({ numero, candidatos }) }));
  }

  ficha(emtrId: number): Promise<FichaTramite> {
    return firstValueFrom(this.http.get<FichaTramite>(`${this.b}tramites/${emtrId}`));
  }

  documento(emtrId: number, etadId: number): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.b}tramites/${emtrId}/documentos/${etadId}/contenido`, { responseType: 'blob' }));
  }

  descartar(tramites: number[], motivo: string, comentario?: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(this.b + 'descartar', { tramites, motivo, comentario }));
  }

  reactivar(emtrId: number): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.b}tramites/${emtrId}/reactivar`, {}));
  }
}
