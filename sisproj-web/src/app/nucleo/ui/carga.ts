import { Component, ElementRef, inject, input, model, output, viewChild } from '@angular/core';
import { iconoDoc, tamano } from '../formato/formato';
import { Dialogos } from './dialogos';
import { Icono } from './icono';
import { VisorVentana } from './visor';

/** Tipos de documento al cargar un archivo (los mismos del prototipo). */
export const DOC_TIPOS = ['Escrito', 'Providencia judicial', 'Oficio', 'Informe jurídico', 'Informe técnico', 'Resolución', 'Contrato / convenio',
  'Documento de respaldo', 'Comprobante de pago', 'Certificación', 'Correo electrónico'];

/** Tipo probable según el nombre del archivo. */
export function inferirTipo(n: string): string {
  return /oficio/i.test(n) ? 'Oficio' : /informe/i.test(n) ? 'Informe técnico' : /demanda/i.test(n) ? 'Demanda' : /sentencia/i.test(n) ? 'Sentencia'
    : /anexo/i.test(n) ? 'Anexo' : /mem/i.test(n) ? 'Memorando' : /contrato|convenio/i.test(n) ? 'Contrato / convenio'
    : /providencia|auto/i.test(n) ? 'Providencia judicial' : /expediente|roles|acta|asistencia|visto/i.test(n) ? 'Documento de respaldo'
    : /\.eml$/i.test(n) ? 'Correo electrónico' : 'Documento';
}

/** Archivo elegido para subir, con el tipo de documento que se le asigna. */
export interface ArchivoCargado {
  file: File;
  tipo: string;
}

export const ACEPTA = '.pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.webp,.eml,.msg,.txt';
const PISTA = 'PDF, Word, Excel, imágenes o correos · máx. 25 MB por archivo · también puede arrastrarlos aquí';

/** Archivos nuevos → ArchivoCargado (tipo fijo o el que se infiere del nombre). */
export function cargados(fl: FileList | File[], tipo?: string): ArchivoCargado[] {
  return [...fl].map(f => ({ file: f, tipo: tipo || (DOC_TIPOS.includes(inferirTipo(f.name)) ? inferirTipo(f.name) : 'Documento de respaldo') }));
}

/** Botón «Añadir documentos» (los archivos también se pueden soltar sobre la lista). */
@Component({
  selector: 'sp-carga-boton',
  imports: [Icono],
  host: { style: 'display:contents' },
  template: `
    <label class="btn sm" tabindex="0" role="button" [title]="pista" (keydown.enter)="abrir($event)" (keydown.space)="abrir($event)">
      <svg spIc="plus"></svg>{{ texto() }}
      <input #inp type="file" [multiple]="!uno()" [accept]="acepta" style="display:none" (change)="elegidos($any($event.target))" />
    </label>
  `,
})
export class CargaBoton {
  readonly texto = input('Añadir documentos');
  readonly uno = input(false);
  readonly tipo = input('');
  readonly archivos = model<ArchivoCargado[]>([]);
  readonly cambio = output<ArchivoCargado[]>();
  protected readonly acepta = ACEPTA;
  protected readonly pista = PISTA;
  private readonly inp = viewChild.required<ElementRef<HTMLInputElement>>('inp');

  protected abrir(e: Event): void {
    e.preventDefault();
    this.inp().nativeElement.click();
  }

  protected elegidos(i: HTMLInputElement): void {
    if (i.files?.length) {
      const n = cargados(i.files, this.tipo());
      this.archivos.set(this.uno() ? n.slice(-1) : [...this.archivos(), ...n]);
      this.cambio.emit(this.archivos());
    }
    i.value = '';
  }
}

/**
 * Filas de los archivos elegidos (ícono · nombre y tamaño · tipo · ojo · quitar). Clic en la fila: vista previa en una
 * ventana aparte. Acepta archivos soltados encima.
 */
@Component({
  selector: 'sp-carga-lista',
  imports: [Icono],
  host: { style: 'display:contents' },
  template: `
    @for (a of archivos(); track $index) {
      <div class="li click" title="Vista previa" style="align-items:center;padding:8px 14px" (click)="ver(a, $event)">
        <div [class]="'icn ' + iconoDoc(a.file.name)[0]" style="width:28px;height:28px"><svg [spIc]="iconoDoc(a.file.name)[1]"></svg></div>
        <div class="grow" style="min-width:0"><div class="small b ellipsis">{{ a.file.name }}</div><div class="xs muted">{{ tam(a.file.size) }}</div></div>
        @if (!sinTipo()) {
          <select class="sel sm" style="width:auto;max-width:170px" aria-label="Tipo de documento" (change)="tipo($index, $any($event.target).value)">
            @for (t of tipos; track t) { <option [value]="t" [selected]="a.tipo === t">{{ t }}</option> }
          </select>
        }
        <svg spIc="eye"></svg>
        <button type="button" class="btn xs icon ghost" title="Quitar" aria-label="Quitar" (click)="quitar($index)"><svg spIc="x"></svg></button>
      </div>
    }
  `,
})
export class CargaLista {
  private readonly dialogos = inject(Dialogos);
  readonly archivos = model<ArchivoCargado[]>([]);
  readonly sinTipo = input(false);
  readonly cambio = output<ArchivoCargado[]>();
  protected readonly tipos = DOC_TIPOS;
  protected readonly iconoDoc = iconoDoc;
  protected readonly tam = tamano;

  protected ver(a: ArchivoCargado, e: MouseEvent): void {
    if ((e.target as HTMLElement).closest('select,button')) {
      return;
    }
    verArchivoLocal(this.dialogos, a.file);
  }

  protected tipo(i: number, t: string): void {
    this.archivos.set(this.archivos().map((a, k) => (k === i ? { ...a, tipo: t } : a)));
  }

  protected quitar(i: number): void {
    this.archivos.set(this.archivos().filter((_, k) => k !== i));
    this.cambio.emit(this.archivos());
  }
}

/** Recuadro «Arrastre archivos aquí o haga clic para seleccionarlos» con la lista debajo. */
@Component({
  selector: 'sp-carga',
  imports: [Icono, CargaLista],
  host: { style: 'display:block' },
  template: `
    <label class="dropzone small" style="display:block;cursor:pointer" [style.border-color]="sobre ? 'var(--brand-700)' : null"
           (dragover)="$event.preventDefault(); sobre = true" (dragleave)="sobre = false" (drop)="soltar($event)">
      <svg spIc="upload"></svg>
      <div class="mt4"><b>{{ texto() }}</b> o haga clic para seleccionarlos</div>
      <input type="file" [multiple]="!uno()" [accept]="acepta" style="display:none" (change)="elegidos($any($event.target))" />
    </label>
    @if (archivos().length) {
      <div class="pnl mt12"><sp-carga-lista [(archivos)]="archivos" [sinTipo]="sinTipo()" (cambio)="cambio.emit($event)" /></div>
    }
  `,
})
export class Carga {
  readonly texto = input('Arrastre archivos aquí');
  readonly uno = input(false);
  readonly sinTipo = input(false);
  readonly tipo = input('');
  readonly archivos = model<ArchivoCargado[]>([]);
  readonly cambio = output<ArchivoCargado[]>();
  protected readonly acepta = ACEPTA;
  protected sobre = false;

  protected elegidos(i: HTMLInputElement): void {
    if (i.files?.length) {
      this.agregar(i.files);
    }
    i.value = '';
  }

  protected soltar(e: DragEvent): void {
    e.preventDefault();
    this.sobre = false;
    if (e.dataTransfer?.files.length) {
      this.agregar(e.dataTransfer.files);
    }
  }

  private agregar(fl: FileList): void {
    const n = cargados(fl, this.tipo());
    this.archivos.set(this.uno() ? n.slice(-1) : [...this.archivos(), ...n]);
    this.cambio.emit(this.archivos());
  }
}

/** Vista previa de un archivo que aún no se sube (se lee del equipo, sin pasar por el servidor). */
export function verArchivoLocal(dialogos: Dialogos, f: File): void {
  dialogos.abrir(VisorVentana, { nombre: f.name, cargar: () => Promise.resolve(f as Blob) }, { pestana: f.name, icono: 'eye' });
}
