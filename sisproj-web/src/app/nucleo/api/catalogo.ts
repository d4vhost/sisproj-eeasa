import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API } from './http';
import { Catalogo, Categoria, Formulario, Grupo, ListaItem, Proceso, Subproceso, UsuarioCorto } from './modelos';

/** Catálogo (procesos, grupos, listas, formularios, usuarios): se carga una vez por sesión. */
@Injectable({ providedIn: 'root' })
export class CatalogoServicio {
  private readonly http = inject(HttpClient);
  readonly datos = signal<Catalogo | null>(null);
  private cargando: Promise<Catalogo> | null = null;

  readonly procesos = computed(() => this.datos()?.procesos ?? []);
  readonly usuarios = computed(() => this.datos()?.usuarios ?? []);
  readonly activos = computed(() => this.usuarios().filter(u => u.activo));
  /** Personas que pueden ser responsables de un expediente (no la cuenta de TI). */
  readonly juridicos = computed(() => this.activos().filter(u => u.rol !== 'ADMINISTRADOR' || u.cargo?.toLowerCase().includes('secretar')));

  /** Cargos del equipo jurídico en su orden, con el usuario designado (sin usuario activo: «por designar», id null). */
  readonly cargos = computed(() =>
    [...(this.datos()?.cargos ?? [])].sort((a, b) => a.orden - b.orden).map(c => {
      const u = c.usuarioId ? this.usuario(c.usuarioId) : undefined;
      return { cargo: c.cargo, id: u?.activo ? u.id : null, nombre: u?.nombre ?? '' };
    }),
  );
  /** Personas que pueden ser responsables (filtros «Responsable»). */
  readonly responsables = computed(() =>
    this.cargos().filter(c => c.id !== null).map(c => this.usuario(c.id)!).filter((u, i, l) => l.findIndex(x => x.id === u.id) === i),
  );

  cargar(forzar = false): Promise<Catalogo> {
    if (!forzar && this.datos()) {
      return Promise.resolve(this.datos()!);
    }
    if (!forzar && this.cargando) {
      return this.cargando;
    }
    this.cargando = firstValueFrom(this.http.get<Catalogo>(API + 'catalogo')).then(c => {
      this.datos.set(c);
      this.cargando = null;
      return c;
    });
    return this.cargando;
  }

  olvidar(): void {
    this.datos.set(null);
  }

  proceso(id?: string | null): Proceso | undefined {
    return this.procesos().find(p => p.id === id);
  }

  grupo(id?: number | null): Grupo | undefined {
    for (const p of this.procesos()) {
      const g = p.grupos.find(x => x.id === id);
      if (g) {
        return g;
      }
    }
    return undefined;
  }

  procesoDeGrupo(id?: number | null): Proceso | undefined {
    return this.procesos().find(p => p.grupos.some(g => g.id === id));
  }

  subproceso(id?: number | null): Subproceso | undefined {
    for (const p of this.procesos()) {
      for (const g of p.grupos) {
        const s = g.subprocesos.find(x => x.id === id);
        if (s) {
          return s;
        }
      }
    }
    return undefined;
  }

  categoria(id?: number | null): Categoria | undefined {
    for (const p of this.procesos()) {
      for (const g of p.grupos) {
        for (const s of g.subprocesos) {
          const c = s.categorias.find(x => x.id === id);
          if (c) {
            return c;
          }
        }
      }
    }
    return undefined;
  }

  usuario(id?: number | null): UsuarioCorto | undefined {
    return this.usuarios().find(u => u.id === id);
  }

  nombreCorto(id?: number | null): string {
    return this.usuario(id)?.nombreCorto ?? '—';
  }

  /** Valores activos de una lista de selección. */
  lista(id: string): string[] {
    return (this.datos()?.listas.find(l => l.id === id)?.items ?? []).filter(i => i.activo).map(i => i.valor);
  }

  /** Elementos activos de una lista (con su dato extra: correo del remitente, identificación de la parte…). */
  items(id: string): ListaItem[] {
    return (this.datos()?.listas.find(l => l.id === id)?.items ?? []).filter(i => i.activo);
  }

  /** ¿La lista permite «Otro (escribir)…»? */
  permiteOtro(id: string): boolean {
    return !!this.datos()?.listas.find(l => l.id === id)?.permiteOtro;
  }

  /** Formulario publicado para un grupo (el propio del grupo o, si no tiene, el del proceso). */
  formulario(procesoId?: string | null, grupoId?: number | null): Formulario | undefined {
    const l = (this.datos()?.formularios ?? []).filter(f => f.procesoId === procesoId && /PUBLICADO/i.test(f.estado));
    return l.find(f => f.grupoId === grupoId) ?? l.find(f => f.grupoId == null);
  }

  parametro(clave: string, defecto = ''): string {
    return this.datos()?.parametros[clave] ?? defecto;
  }

  /** «Administrativo · AM» */
  procesoConSigla(id?: string | null): string {
    const p = this.proceso(id);
    return p ? `${p.nombre} · ${p.sigla}` : '—';
  }

  /** «1.2. Nombre del subproceso» */
  subprocesoTexto(id?: number | null): string {
    const s = this.subproceso(id);
    return s ? `${s.codigo}. ${s.nombre}` : '—';
  }
}
