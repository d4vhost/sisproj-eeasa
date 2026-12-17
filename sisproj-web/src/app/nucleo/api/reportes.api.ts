import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { API, Descarga, nombreDescarga, parametros } from './http';
import { EnvioReporte, ReporteDetalle, ReporteMensual, ReportePagos, ReporteResumen } from './modelos';

/** Consultas › Reportes jurídicos. */
@Injectable({ providedIn: 'root' })
export class ReportesApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'reportes';

  resumen(desde: string, hasta: string, proceso: string): Promise<ReporteResumen> {
    return firstValueFrom(this.http.get<ReporteResumen>(this.b + '/resumen', { params: parametros({ desde, hasta, proceso }) }));
  }

  pagos(desde: string, hasta: string, pagina: number, tamano: number): Promise<ReportePagos> {
    return firstValueFrom(this.http.get<ReportePagos>(this.b + '/pagos', { params: parametros({ desde, hasta, pagina, tamano }) }));
  }

  detalle(proceso: string, pagina: number, tamano: number): Promise<ReporteDetalle> {
    return firstValueFrom(this.http.get<ReporteDetalle>(this.b + '/detalle', { params: parametros({ proceso, pagina, tamano }) }));
  }

  /** El reporte completo: Excel (hojas «Reporte» y «Reparación integral», pagos entre desde y hasta) o CSV. */
  exportar(formato: 'xlsx' | 'csv', proceso: string, desde: string, hasta: string): Promise<Descarga> {
    return firstValueFrom(
      this.http.get(this.b + '/exportar', { params: parametros({ formato, proceso, desde, hasta }), responseType: 'blob', observe: 'response' })
        .pipe(map(r => ({ blob: r.body as Blob, nombre: nombreDescarga(r.headers.get('Content-Disposition'), 'reporte_juridico.' + formato) }))),
    );
  }

  mensual(mes: string, proceso: string): Promise<ReporteMensual> {
    return firstValueFrom(this.http.get<ReporteMensual>(this.b + '/mensual', { params: parametros({ mes, proceso }) }));
  }

  envio(): Promise<EnvioReporte> {
    return firstValueFrom(this.http.get<EnvioReporte>(this.b + '/envio'));
  }

  programar(e: Partial<EnvioReporte>): Promise<EnvioReporte> {
    return firstValueFrom(this.http.put<EnvioReporte>(this.b + '/envio', e));
  }

  cancelar(): Promise<void> {
    return firstValueFrom(this.http.delete<void>(this.b + '/envio'));
  }
}
