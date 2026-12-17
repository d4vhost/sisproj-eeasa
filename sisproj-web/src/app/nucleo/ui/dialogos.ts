import { Component, Injectable, InjectionToken, Injector, Type, computed, inject, input, signal } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { Icono } from './icono';

export interface OpcionesDialogo {
  /** Clic fuera no la cierra. */
  fija?: boolean;
  /** Título de su pestaña al minimizarla. */
  pestana?: string;
  icono?: string;
  /** Panel lateral (a la derecha) en vez de ventana centrada. */
  lateral?: boolean;
}

/** Ventana emergente abierta. La pantalla que la muestra la recibe con inject(DIALOGO). */
export class DialogoRef<D = unknown, R = unknown> {
  readonly max = signal(false);
  readonly min = signal(false);
  readonly titulo = signal('');
  secMin = 0;
  private resolver!: (r: R | undefined) => void;
  readonly resultado = new Promise<R | undefined>(res => (this.resolver = res));
  /** Si devuelve false, no se cierra (p. ej. hay cambios sin guardar). */
  antesDeCerrar: (() => boolean | Promise<boolean>) | null = null;

  constructor(
    readonly id: number,
    readonly componente: Type<unknown>,
    readonly datos: D,
    readonly opciones: OpcionesDialogo,
    private readonly servicio: Dialogos,
  ) {}

  cerrar(r?: R): void {
    this.servicio.quitar(this);
    this.resolver(r);
  }

  async intentarCerrar(): Promise<void> {
    if (this.antesDeCerrar && !(await this.antesDeCerrar())) {
      return;
    }
    this.cerrar();
  }

  minimizar(): void {
    this.secMin = Date.now();
    this.min.set(true);
  }
}

export const DIALOGO = new InjectionToken<DialogoRef>('DIALOGO');

/** Ventanas emergentes (#ovroot): formularios, visores de documentos, confirmaciones. */
@Injectable({ providedIn: 'root' })
export class Dialogos {
  private n = 0;
  readonly abiertos = signal<DialogoRef[]>([]);
  readonly minimizados = computed(() => this.abiertos().filter(d => d.min()).sort((a, b) => a.secMin - b.secMin));

  abrir<R = unknown, D = unknown>(componente: Type<unknown>, datos?: D, opciones: OpcionesDialogo = {}): DialogoRef<D, R> {
    const d = new DialogoRef<D, R>(++this.n, componente, datos as D, opciones, this);
    this.abiertos.update(l => [...l, d as DialogoRef]);
    return d;
  }

  quitar(d: DialogoRef<any, any>): void {
    this.abiertos.update(l => l.filter(x => x !== d));
  }

  /** Escape: cierra la de más arriba. */
  cerrarUltima(): boolean {
    const l = this.abiertos().filter(d => !d.min());
    const d = l[l.length - 1];
    if (!d) {
      return false;
    }
    void d.intentarCerrar();
    return true;
  }

  cerrarTodas(): void {
    this.abiertos.set([]);
  }

  /** html: el mensaje con negritas (<b>); lo que venga de datos debe ir escapado con esc(). */
  confirmar(o: { titulo: string; mensaje?: string; html?: string; ok?: string; peligro?: boolean }): Promise<boolean> {
    return this.abrir<boolean>(Confirmacion, o, { fija: false }).resultado.then(r => !!r);
  }
}

/** Capa donde se dibujan las ventanas emergentes (dentro de #frame). */
@Component({
  selector: 'div[spCapas]',
  imports: [NgComponentOutlet],
  host: { id: 'ovroot' },
  template: `
    @for (d of dl.abiertos(); track d.id) {
      <div class="ov" [class.mx]="d.max()" [class.sp-oculta]="d.min()" [class.sp-lateral]="d.opciones.lateral"
           [style.justify-content]="d.opciones.lateral ? 'flex-end' : null" [style.padding]="d.opciones.lateral ? '0' : null"
           [style.align-items]="d.opciones.lateral ? 'stretch' : null" (mousedown)="fuera($event, d)">
        <ng-container *ngComponentOutlet="d.componente; injector: inyector(d)" />
      </div>
    }
  `,
})
export class Capas {
  protected readonly dl = inject(Dialogos);
  private readonly injector = inject(Injector);
  private readonly cache = new WeakMap<DialogoRef, Injector>();

  protected inyector(d: DialogoRef): Injector {
    let i = this.cache.get(d);
    if (!i) {
      i = Injector.create({ providers: [{ provide: DIALOGO, useValue: d }], parent: this.injector });
      this.cache.set(d, i);
    }
    return i;
  }

  protected fuera(e: MouseEvent, d: DialogoRef): void {
    if (e.target === e.currentTarget && !d.opciones.fija) {
      void d.intentarCerrar();
    }
  }
}

/** Cabecera de una ventana emergente: título y «_ □ ×» (o solo «×»). Va como <div class="mdl-h" spMdlH ...>. */
@Component({
  selector: '[spMdlH]',
  imports: [],
  host: { '(dblclick)': 'doble($event)' },
  template: `
    <div class="grow">
      <h2 [class.sp-drw-t]="lateral()">{{ titulo() }}<ng-content select="[titulo]" /></h2>
      @if (sub()) { <div [class]="lateral() ? 'small muted mt4' : 'sub'">{{ sub() }}</div> }
      <ng-content />
    </div>
    @if (!cerrable()) {
    } @else if (ventana()) {
      <span class="win-ctl" data-win="mdl">
        <button type="button" title="Minimizar" aria-label="Minimizar" (click)="d.minimizar()"><i class="xt x-min" aria-hidden="true"></i></button>
        <button type="button" [title]="d.max() ? 'Restaurar' : 'Maximizar'" aria-label="Maximizar" (click)="d.max.set(!d.max())">
          <i class="xt" [class.x-res]="d.max()" [class.x-max]="!d.max()" aria-hidden="true"></i>
        </button>
        <button type="button" class="cl" title="Cerrar" aria-label="Cerrar" (click)="d.intentarCerrar()"><i class="xt x-cls" aria-hidden="true"></i></button>
      </span>
    } @else {
      <button type="button" class="xtb" title="Cerrar" aria-label="Cerrar" (click)="d.intentarCerrar()"><i class="xt x-cls" aria-hidden="true"></i></button>
    }
  `,
})
export class MdlH {
  protected readonly d = inject(DIALOGO);
  readonly titulo = input('');
  readonly sub = input('');
  /** Con «_ □ ×» (por defecto, como todas las ventanas emergentes del prototipo). */
  readonly ventana = input(true);
  readonly lateral = input(false);
  /** false: sin «_ □ ×» ni «×» (ventana obligatoria, p. ej. cambiar la contraseña temporal). */
  readonly cerrable = input(true);

  constructor() {
    queueMicrotask(() => this.d.titulo.set(this.d.opciones.pestana || this.titulo()));
  }

  protected doble(e: MouseEvent): void {
    if (this.ventana() && !(e.target as HTMLElement).closest('button,a,input,select')) {
      this.d.max.set(!this.d.max());
    }
  }
}

/** ¿Seguro? */
@Component({
  selector: 'sp-confirmacion',
  imports: [MdlH, Icono],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="o.titulo" [ventana]="false"></div>
    <div class="mdl-b">
      <div class="row" style="align-items:flex-start;gap:12px">
        <div class="icn" [class.r]="o.peligro" [class.a]="!o.peligro"><svg spIc="alert"></svg></div>
        @if (o.html) {
          <div class="small" style="padding-top:2px;color:var(--text-2)" [innerHTML]="o.html"></div>
        } @else {
          <div class="small" style="padding-top:2px;color:var(--text-2)">{{ o.mensaje }}</div>
        }
      </div>
    </div>
    <div class="mdl-f">
      <button type="button" class="btn" (click)="d.cerrar(false)">Cancelar</button>
      <button type="button" class="btn" [class.pri]="!o.peligro" [class.dan]="o.peligro" [class.solid]="o.peligro" (click)="d.cerrar(true)" #ok>{{ o.ok || 'Confirmar' }}</button>
    </div>
  `,
})
export class Confirmacion {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ titulo: string; mensaje?: string; html?: string; ok?: string; peligro?: boolean }, boolean>;
  protected readonly o = this.d.datos;
}
