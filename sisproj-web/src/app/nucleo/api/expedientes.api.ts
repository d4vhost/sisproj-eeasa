import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { API, Descarga, formulario, nombreDescarga, parametros } from './http';
import {
  ActividadDto, ActualizarExpediente, Actuacion, CrearExpediente, DocumentoDto, ExpedienteDetalle, ExpedienteFila,
  FiltroExpedientes, ListadoExpedientes, PorVincular, SolicitudPlazo,
} from './modelos';

@Injectable({ providedIn: 'root' })
export class ExpedientesApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'expedientes';

  listar(f: FiltroExpedientes): Promise<ListadoExpedientes> {
    return firstValueFrom(this.http.get<ListadoExpedientes>(this.b, { params: parametros(f) }));
  }

  /** El listado completo con los mismos filtros, en Excel, PDF o CSV. */
  exportar(f: FiltroExpedientes, formato: 'xlsx' | 'pdf' | 'csv'): Promise<Descarga> {
    return firstValueFrom(
      this.http.get(this.b + '/exportar', { params: parametros({ ...f, formato }), responseType: 'blob', observe: 'response' })
        .pipe(map(r => ({ blob: r.body as Blob, nombre: nombreDescarga(r.headers.get('Content-Disposition'), 'expedientes.' + formato) }))),
    );
  }

  opciones(archivados = false): Promise<ExpedienteFila[]> {
    return firstValueFrom(this.http.get<ExpedienteFila[]>(this.b + '/opciones', { params: parametros({ archivados }) }));
  }

  /** Activos y archivados que coinciden con el texto (vincular). */
  buscar(q: string): Promise<ExpedienteFila[]> {
    return firstValueFrom(this.http.get<ExpedienteFila[]>(this.b + '/buscar', { params: parametros({ q }) }));
  }

  /** «Vincular a un expediente existente»: trámites sissol y documentos externos sin expediente (pestañas Todos · sissol · Externos). */
  porVincular(filtro: string, q: string, pagina: number, tamano = 10): Promise<PorVincular> {
    return firstValueFrom(this.http.get<PorVincular>(this.b + '/por-vincular', { params: parametros({ filtro, q, pagina, tamano }) }));
  }

  /** Código que tendría el próximo expediente del proceso (no lo reserva). */
  codigoProvisional(proceso: string): Promise<string> {
    return firstValueFrom(this.http.get<{ codigo: string }>(this.b + '/codigo-provisional', { params: parametros({ proceso }) })).then(r => r.codigo);
  }

  detalle(codigo: string): Promise<ExpedienteDetalle> {
    return firstValueFrom(this.http.get<ExpedienteDetalle>(`${this.b}/${encodeURIComponent(codigo)}`));
  }

  crear(datos: CrearExpediente, archivos: File[]): Promise<{ codigo: string }> {
    return firstValueFrom(this.http.post<{ codigo: string }>(this.b, formulario(datos, { archivos })));
  }

  actualizar(codigo: string, d: ActualizarExpediente): Promise<ExpedienteDetalle> {
    return firstValueFrom(this.http.put<ExpedienteDetalle>(`${this.b}/${encodeURIComponent(codigo)}`, d));
  }

  relacionar(codigo: string, expediente: string, tipo: string, nota?: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/relaciones`, { expediente, tipo, nota }));
  }

  quitarRelacion(codigo: string, id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.url(codigo)}/relaciones/${id}`));
  }

  vincularTramite(codigo: string, emtrId: number, relacion?: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/tramites`, { emtrId, relacion }));
  }

  desvincularTramite(codigo: string, emtrId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.url(codigo)}/tramites/${emtrId}`));
  }

  vincularExterno(codigo: string, externo: string, relacion?: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/externos`, { externo, relacion }));
  }

  desvincularExterno(codigo: string, externo: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.url(codigo)}/externos/${encodeURIComponent(externo)}`));
  }

  actuacion(codigo: string, a: Actuacion): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/actuaciones`, a));
  }

  programar(codigo: string, s: SolicitudPlazo): Promise<ActividadDto> {
    return firstValueFrom(this.http.post<ActividadDto>(`${this.url(codigo)}/actividades`, s));
  }

  cargarDocumento(codigo: string, archivo: File, tipo?: string, actuacion?: string, observacion?: string, fecha?: string, responsable?: number): Promise<DocumentoDto> {
    const f = new FormData();
    f.append('archivo', archivo, archivo.name);
    return firstValueFrom(
      this.http.post<DocumentoDto>(`${this.url(codigo)}/documentos`, f, { params: parametros({ tipo, actuacion, observacion, fecha, responsable }) }),
    );
  }

  /** Quita un documento cargado a mano (los de un trámite o documento externo se desvinculan con ellos). */
  quitarDocumento(codigo: string, id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.url(codigo)}/documentos/${id}`));
  }

  /** Estado de una actuación jurídica. */
  estadoActuacion(codigo: string, id: number, estado: string): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${this.url(codigo)}/actuaciones/${id}`, { estado }));
  }

  /** Historial del expediente: «pdf» (completo) o «xlsx» (hoja de seguimiento). */
  exportarHistorial(codigo: string, formato: 'pdf' | 'xlsx'): Promise<Descarga> {
    return firstValueFrom(
      this.http
        .get(`${this.url(codigo)}/historial/exportar`, { params: parametros({ formato }), observe: 'response', responseType: 'blob' })
        .pipe(map(r => ({ blob: r.body as Blob, nombre: nombreDescarga(r.headers.get('Content-Disposition'), `trazabilidad_${codigo}.${formato}`) }))),
    );
  }

  revisar(codigo: string, documentoId: number, estado: string, observacion?: string): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${this.url(codigo)}/documentos/${documentoId}/revision`, { estado, observacion }));
  }

  archivo(codigo: string, archivoId: number): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url(codigo)}/archivos/${archivoId}`, { responseType: 'blob' }));
  }

  resolver(codigo: string, r: { tipo: string; fecha: string; resultado: string; valorRecuperado?: number | null; observacion?: string }): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/resolucion`, r));
  }

  archivar(codigo: string, a: { fecha?: string; ubicacion?: string; observacion?: string }): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/archivar`, a));
  }

  reabrir(codigo: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/reabrir`, {}));
  }

  pago(codigo: string, p: { fecha: string; monto: number; tipo?: string; medio?: string; observacion?: string }, soportes: File[]): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.url(codigo)}/pagos`, formulario(p, { soportes })));
  }

  editarPago(codigo: string, id: number, p: { fecha: string; monto: number; tipo?: string; medio?: string; observacion?: string }, soportes: File[]): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${this.url(codigo)}/pagos/${id}`, formulario(p, { soportes })));
  }

  private url(codigo: string): string {
    return `${this.b}/${encodeURIComponent(codigo)}`;
  }
}
