import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { API, Descarga, nombreDescarga, parametros } from './http';
import {
  ClaveTemporal, ConfigAlertas, CorreoAviso, DefinicionFormulario, EditorFormulario, EstadoFormulario, FiltrosAuditoria, MatrizPermisos, NuevoRol, PaginaAuditoria,
  RolAdmin, SolicitudUsuario, UsoCatalogo, UsuarioAdmin,
} from './modelos';

/** Administración: usuarios, roles, auditoría, catálogo, listas y formularios (solo el rol Administrador). */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly b = API + 'admin/';

  usuarios(): Promise<UsuarioAdmin[]> {
    return firstValueFrom(this.http.get<UsuarioAdmin[]>(this.b + 'usuarios'));
  }

  /** Registra la cuenta y devuelve su contraseña temporal (se muestra una sola vez). */
  crear(s: SolicitudUsuario): Promise<ClaveTemporal> {
    return firstValueFrom(this.http.post<ClaveTemporal>(this.b + 'usuarios', s));
  }

  editar(id: number, s: SolicitudUsuario): Promise<UsuarioAdmin> {
    return firstValueFrom(this.http.put<UsuarioAdmin>(this.b + 'usuarios/' + id, s));
  }

  activo(id: number, valor: boolean): Promise<UsuarioAdmin> {
    return firstValueFrom(this.http.put<UsuarioAdmin>(this.b + 'usuarios/' + id + '/activo', null, { params: parametros({ valor }) }));
  }

  restablecer(id: number): Promise<ClaveTemporal> {
    return firstValueFrom(this.http.post<ClaveTemporal>(this.b + 'usuarios/' + id + '/clave', null));
  }

  exportarUsuarios(): Promise<Descarga> {
    return this.descargar('usuarios/exportar', { formato: 'xlsx' }, 'usuarios.xlsx');
  }

  roles(): Promise<MatrizPermisos> {
    return firstValueFrom(this.http.get<MatrizPermisos>(this.b + 'roles'));
  }

  crearRol(s: NuevoRol): Promise<RolAdmin> {
    return firstValueFrom(this.http.post<RolAdmin>(this.b + 'roles', s));
  }

  permiso(rol: string, permiso: string, valor: boolean): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${this.b}roles/${encodeURIComponent(rol)}/permisos/${encodeURIComponent(permiso)}`, null, { params: parametros({ valor }) }));
  }

  auditoria(f: FiltrosAuditoria, pagina: number, tamano: number): Promise<PaginaAuditoria> {
    return firstValueFrom(this.http.get<PaginaAuditoria>(this.b + 'auditoria', { params: parametros({ ...f, pagina, tamano }) }));
  }

  exportarAuditoria(f: FiltrosAuditoria): Promise<Descarga> {
    return this.descargar('auditoria/exportar', { ...f, formato: 'csv' }, 'auditoria.csv');
  }

  // ------------------------------------------------------------------ catálogo (módulos, grupos, subprocesos y categorías)

  uso(): Promise<UsoCatalogo> {
    return firstValueFrom(this.http.get<UsoCatalogo>(this.b + 'catalogo/uso'));
  }

  procesoActivo(id: string, valor: boolean): Promise<void> {
    return this.put(`catalogo/procesos/${id}/activo`, null, { valor });
  }

  etapas(id: string, etapas: string[]): Promise<void> {
    return this.put(`catalogo/procesos/${id}/etapas`, etapas);
  }

  responsableModulo(id: string, usuario: number | null): Promise<void> {
    return this.put(`catalogo/procesos/${id}/responsable`, null, { usuario });
  }

  crearGrupo(procesoId: string, nombre: string): Promise<{ id: number }> {
    return firstValueFrom(this.http.post<{ id: number }>(`${this.b}catalogo/procesos/${procesoId}/grupos`, { nombre }));
  }

  grupoActivo(id: number, valor: boolean): Promise<void> {
    return this.put(`catalogo/grupos/${id}/activo`, null, { valor });
  }

  crearSubproceso(grupoId: number, nombre: string): Promise<{ id: number }> {
    return firstValueFrom(this.http.post<{ id: number }>(`${this.b}catalogo/grupos/${grupoId}/subprocesos`, { nombre }));
  }

  renombrarSubproceso(id: number, nombre: string): Promise<void> {
    return this.put(`catalogo/subprocesos/${id}`, { nombre });
  }

  subprocesoActivo(id: number, valor: boolean): Promise<void> {
    return this.put(`catalogo/subprocesos/${id}/activo`, null, { valor });
  }

  eliminarSubproceso(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.b}catalogo/subprocesos/${id}`));
  }

  crearCategoria(subprocesoId: number, nombre: string): Promise<{ id: number }> {
    return firstValueFrom(this.http.post<{ id: number }>(`${this.b}catalogo/subprocesos/${subprocesoId}/categorias`, { nombre }));
  }

  eliminarCategoria(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.b}catalogo/categorias/${id}`));
  }

  // ------------------------------------------------------------------ listas de selección

  /** Dónde usan los formularios cada lista: id de lista → «Formulario › Campo». */
  usoListas(): Promise<Record<string, string[]>> {
    return firstValueFrom(this.http.get<Record<string, string[]>>(this.b + 'listas/uso'));
  }

  crearLista(nombre: string): Promise<{ id: string }> {
    return firstValueFrom(this.http.post<{ id: string }>(this.b + 'listas', { nombre }));
  }

  renombrarLista(id: string, nombre: string): Promise<void> {
    return this.put(`listas/${id}`, { nombre });
  }

  eliminarLista(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.b}listas/${id}`));
  }

  permiteOtro(id: string, valor: boolean): Promise<void> {
    return this.put(`listas/${id}/otro`, null, { valor });
  }

  agregarOpcion(id: string, valor: string, extra?: string): Promise<{ id: number }> {
    return firstValueFrom(this.http.post<{ id: number }>(`${this.b}listas/${id}/items`, { valor, extra }));
  }

  agregarVarias(id: string, valores: string[]): Promise<{ agregadas: number }> {
    return firstValueFrom(this.http.post<{ agregadas: number }>(`${this.b}listas/${id}/items/varias`, valores));
  }

  /** Cambia el texto (valor) o el dato extra de una opción; lo que vaya sin definir no cambia. */
  editarOpcion(id: string, item: number, cambio: { valor?: string; extra?: string }): Promise<void> {
    return this.put(`listas/${id}/items/${item}`, cambio);
  }

  opcionActiva(id: string, item: number, valor: boolean): Promise<void> {
    return this.put(`listas/${id}/items/${item}/activo`, null, { valor });
  }

  moverOpcion(id: string, item: number, direccion: -1 | 1): Promise<void> {
    return this.put(`listas/${id}/items/${item}/mover`, null, { direccion });
  }

  quitarOpcion(id: string, item: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.b}listas/${id}/items/${item}`));
  }

  // ------------------------------------------------------------------ formularios dinámicos

  estadosFormularios(): Promise<EstadoFormulario[]> {
    return firstValueFrom(this.http.get<EstadoFormulario[]>(this.b + 'formularios'));
  }

  editorFormulario(grupoId: number): Promise<EditorFormulario> {
    return firstValueFrom(this.http.get<EditorFormulario>(`${this.b}formularios/${grupoId}`));
  }

  /** Guarda los cambios como borrador (no afecta a los expedientes hasta publicar). */
  guardarBorrador(grupoId: number, nombre: string, definicion: DefinicionFormulario): Promise<void> {
    return this.put(`formularios/${grupoId}/borrador`, { nombre, definicion });
  }

  descartarBorrador(grupoId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.b}formularios/${grupoId}/borrador`));
  }

  publicarFormulario(grupoId: number): Promise<{ version: number }> {
    return firstValueFrom(this.http.post<{ version: number }>(`${this.b}formularios/${grupoId}/publicar`, null));
  }

  restaurarVersion(grupoId: number, version: number): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.b}formularios/${grupoId}/restaurar/${version}`, null));
  }

  // ------------------------------------------------------------------ configuración de alertas

  alertas(): Promise<ConfigAlertas> {
    return firstValueFrom(this.http.get<ConfigAlertas>(this.b + 'alertas'));
  }

  crearRegla(r: { nombre: string; dias: number; momento: string; aplicaA: string; destinatarios: string }): Promise<{ id: number }> {
    return firstValueFrom(this.http.post<{ id: number }>(this.b + 'alertas/reglas', r));
  }

  reglaActiva(id: number, valor: boolean): Promise<void> {
    return this.put(`alertas/reglas/${id}/activa`, null, { valor });
  }

  /** Preferencias de envío; lo que vaya sin definir no cambia. */
  preferenciasAlertas(p: { hora?: string; finesSemana?: boolean; resumenDiario?: boolean }): Promise<void> {
    return this.put('alertas/preferencias', p);
  }

  /** Correo automático de una actividad pendiente cualquiera: dias &gt; 0 antes · 0 vence hoy · −1 vencida. */
  vistaPreviaAlerta(actividad: number | null, dias: number): Promise<CorreoAviso> {
    return firstValueFrom(this.http.get<CorreoAviso>(this.b + 'alertas/vista-previa', { params: parametros({ actividad: actividad ?? undefined, dias }) }));
  }

  private put(ruta: string, cuerpo: unknown, p: object = {}): Promise<void> {
    return firstValueFrom(this.http.put<void>(this.b + ruta, cuerpo, { params: parametros(p) }));
  }

  private descargar(ruta: string, p: object, defecto: string): Promise<Descarga> {
    return firstValueFrom(
      this.http.get(this.b + ruta, { params: parametros(p), responseType: 'blob', observe: 'response' })
        .pipe(map(r => ({ blob: r.body as Blob, nombre: nombreDescarga(r.headers.get('Content-Disposition'), defecto) }))),
    );
  }
}
