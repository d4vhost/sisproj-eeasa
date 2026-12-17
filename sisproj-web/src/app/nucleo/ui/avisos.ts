import { Injectable, signal } from '@angular/core';

export type TipoAviso = 'ok' | 'bad' | 'warn' | 'info';

export interface Aviso {
  id: number;
  titulo: string;
  tipo: TipoAviso;
  detalle?: string;
}

/** Avisos flotantes («Notificaciones» abajo a la derecha, como la SISSOL): se van solos a los 6 s. */
@Injectable({ providedIn: 'root' })
export class Avisos {
  private n = 0;
  private readonly tiempos = new Map<number, ReturnType<typeof setTimeout>>();
  readonly lista = signal<Aviso[]>([]);

  mostrar(titulo: string, tipo: TipoAviso = 'ok', detalle?: string): void {
    const a: Aviso = { id: ++this.n, titulo, tipo, detalle };
    this.lista.update(l => [...l, a]);
    this.programar(a.id, 6000);
  }

  ok(titulo: string, detalle?: string): void {
    this.mostrar(titulo, 'ok', detalle);
  }

  error(titulo: string, detalle?: string): void {
    this.mostrar(titulo, 'bad', detalle);
  }

  quitar(id: number): void {
    clearTimeout(this.tiempos.get(id));
    this.tiempos.delete(id);
    this.lista.update(l => l.filter(x => x.id !== id));
  }

  pausar(id: number): void {
    clearTimeout(this.tiempos.get(id));
  }

  reanudar(id: number): void {
    this.programar(id, 2500);
  }

  private programar(id: number, ms: number): void {
    clearTimeout(this.tiempos.get(id));
    this.tiempos.set(id, setTimeout(() => this.quitar(id), ms));
  }
}
