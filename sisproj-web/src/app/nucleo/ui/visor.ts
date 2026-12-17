import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { mensajeError } from '../api/http';
import { tamano } from '../formato/formato';
import { Avisos } from './avisos';
import { DIALOGO, DialogoRef, MdlH } from './dialogos';
import { Icono } from './icono';

/** Documento a mostrar: el contenido se pide al API con la sesión (nunca hay enlaces directos a sissol). */
export interface FuenteDocumento {
  nombre: string;
  cargar: () => Promise<Blob>;
}

type Estado = 'vacio' | 'cargando' | 'pdf' | 'imagen' | 'otro' | 'error';

/**
 * Visor de documentos: barra (nombre, Descargar, Imprimir) y el documento real. Los PDF se ven con el visor del navegador
 * (páginas y zoom); las imágenes, tal cual; los demás formatos solo se descargan. El enlace temporal se libera al salir.
 */
@Component({
  selector: 'sp-visor',
  imports: [Icono],
  host: { style: 'display:contents' },
  template: `
    <div class="pdfbar">
      <span class="ellipsis" style="min-width:0">{{ fuente()?.nombre || 'Sin documento' }}@if (bytes()) {<span class="mono"> · {{ tam() }}</span>}</span>
      <span class="sp"></span>
      <button type="button" class="btn xs" [disabled]="!url()" (click)="descargar()"><svg spIc="download"></svg>Descargar</button>
      <button type="button" class="btn xs icon" [disabled]="estado() !== 'pdf' && estado() !== 'imagen'" title="Imprimir" aria-label="Imprimir" (click)="imprimir()"><svg spIc="printer"></svg></button>
    </div>
    <div class="pdfv sp-real">
      @switch (estado()) {
        @case ('cargando') { <div class="sp-vmsg"><span class="spin"></span>Cargando documento…</div> }
        @case ('pdf') { <iframe [src]="seguro()" [title]="fuente()?.nombre || 'Documento'"></iframe> }
        @case ('imagen') { <img [src]="url()" [alt]="fuente()?.nombre || 'Imagen'" /> }
        @case ('otro') { <div class="sp-vmsg">Vista previa no disponible para este formato. Use «Descargar».</div> }
        @case ('error') { <div class="sp-vmsg">{{ error() }}</div> }
        @default { <div class="sp-vmsg">Sin documentos.</div> }
      }
    </div>
  `,
})
export class Visor {
  private readonly san = inject(DomSanitizer);
  private readonly avisos = inject(Avisos);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly fuente = input<FuenteDocumento | null>(null);
  protected readonly estado = signal<Estado>('vacio');
  protected readonly url = signal<string | null>(null);
  protected readonly bytes = signal(0);
  protected readonly error = signal('');
  protected readonly seguro = computed<SafeResourceUrl | null>(() => {
    const u = this.url();
    return u ? this.san.bypassSecurityTrustResourceUrl(u) : null;
  });
  protected readonly tam = computed(() => tamano(this.bytes()));
  private turno = 0;

  constructor() {
    // solo depende del documento elegido (cargar lee y cambia la dirección temporal: sin untracked se repetiría sin fin)
    effect(() => {
      const f = this.fuente();
      untracked(() => void this.cargar(f));
    });
    inject(DestroyRef).onDestroy(() => this.liberar());
  }

  private liberar(): void {
    const u = this.url();
    if (u) {
      URL.revokeObjectURL(u);
    }
    this.url.set(null);
  }

  private async cargar(f: FuenteDocumento | null): Promise<void> {
    const n = ++this.turno;
    this.liberar();
    this.bytes.set(0);
    if (!f) {
      this.estado.set('vacio');
      return;
    }
    this.estado.set('cargando');
    try {
      const b = await f.cargar();
      if (n !== this.turno) {
        return;
      }
      this.url.set(URL.createObjectURL(b));
      this.bytes.set(b.size);
      const tipo = b.type || '';
      this.estado.set(/pdf/i.test(tipo) || (!tipo && /\.pdf$/i.test(f.nombre)) ? 'pdf' : /^image\//.test(tipo) ? 'imagen' : 'otro');
    } catch (e) {
      if (n === this.turno) {
        this.error.set(mensajeError(e, 'No se pudo abrir el documento.'));
        this.estado.set('error');
      }
    }
  }

  protected descargar(): void {
    const u = this.url();
    if (!u) {
      return;
    }
    const a = document.createElement('a');
    a.href = u;
    a.download = this.fuente()?.nombre || 'documento';
    a.click();
  }

  protected imprimir(): void {
    const f = this.el.parentElement?.querySelector<HTMLIFrameElement>('.pdfv iframe');
    try {
      if (f?.contentWindow) {
        f.contentWindow.focus();
        f.contentWindow.print();
        return;
      }
    } catch {
      // el visor del navegador no deja imprimir desde aquí: se abre aparte
    }
    const u = this.url();
    if (u) {
      window.open(u, '_blank', 'noopener');
    } else {
      this.avisos.error('No hay documento para imprimir');
    }
  }
}

/** Ventana del visor: arriba solo el nombre del documento y «_ □ ×» (se minimiza a la barra de abajo y se maximiza). */
@Component({
  selector: 'sp-visor-ventana',
  imports: [MdlH, Visor],
  host: { class: 'mdl xl pv mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH [titulo]="d.datos.nombre"></div>
    <div class="mdl-b"><div class="pv-box"><sp-visor [fuente]="d.datos" /></div></div>
  `,
})
export class VisorVentana {
  protected readonly d = inject(DIALOGO) as DialogoRef<FuenteDocumento>;
}

/** Guarda un archivo recibido del API con su nombre (descarga del navegador). */
export function guardarArchivo(b: Blob, nombre: string): void {
  const u = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = u;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 10_000);
}
