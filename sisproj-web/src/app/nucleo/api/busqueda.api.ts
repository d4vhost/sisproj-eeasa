import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { API, Descarga, nombreDescarga, parametros } from './http';
import { CriteriosBusqueda, FilaBusqueda, Pagina } from './modelos';

/** Búsqueda avanzada: expedientes, trámites sissol, documentos y actuaciones en una lista. */
@Injectable({ providedIn: 'root' })
export class BusquedaApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'busqueda/avanzada';

  buscar(c: CriteriosBusqueda): Promise<Pagina<FilaBusqueda>> {
    return firstValueFrom(this.http.get<Pagina<FilaBusqueda>>(this.b, { params: parametros(c) }));
  }

  exportar(c: CriteriosBusqueda, formato: 'xlsx' | 'pdf' | 'csv'): Promise<Descarga> {
    return firstValueFrom(
      this.http.get(this.b + '/exportar', { params: parametros({ ...c, formato }), responseType: 'blob', observe: 'response' })
        .pipe(map(r => ({ blob: r.body as Blob, nombre: nombreDescarga(r.headers.get('Content-Disposition'), 'busqueda.' + formato) }))),
    );
  }
}
