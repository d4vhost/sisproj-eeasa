import { Directive, ElementRef, inject, input } from '@angular/core';

/** Tipos de dato permitidos en un campo (como el prototipo: donde van números solo números; sin mensajes). */
const SOLO: Record<string, { re: RegExp; modo?: string; max?: number }> = {
  num: { re: /[^\d]/g, modo: 'numeric' },
  id: { re: /[^\d]/g, modo: 'numeric', max: 13 },
  money: { re: /[^\d.,]/g, modo: 'decimal' },
  numg: { re: /[^\d-]/g, modo: 'numeric' },
  causa: { re: /[^\d-]/g, modo: 'numeric', max: 16 },
  alpha: { re: /[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s.,'&()\-]/g },
  ref: { re: /[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ\s\-\/.]/g },
};

/** ¿El valor tiene algo no permitido? (para validar antes de guardar). */
export function soloInvalido(k: string, v: unknown): boolean {
  const s = String(v ?? '').trim();
  if (!s || !SOLO[k]) {
    return false;
  }
  if (k === 'money') {
    return !/^(\d{1,3}(\.\d{3})*(,\d{1,2})?|\d+([.,]\d{1,2})?)$/.test(s);
  }
  if (k === 'id') {
    return !/^(\d{10}|\d{13})$/.test(s);
  }
  return new RegExp(SOLO[k].re.source).test(s);
}

/** Nº de causa de la Función Judicial: 00000-0000-00000 (los guiones se ponen solos). */
export function formatoCausa(v: string, borrando = false): string {
  const d = String(v ?? '').replace(/\D/g, '').slice(0, 14);
  let s = d.slice(0, 5);
  if (d.length > 5 || (!borrando && d.length === 5)) {
    s += '-' + d.slice(5, 9);
  }
  if (d.length > 9 || (!borrando && d.length === 9)) {
    s += '-' + d.slice(9);
  }
  return s;
}

@Directive({
  selector: 'input[spSolo], textarea[spSolo]',
  host: {
    '[attr.inputmode]': 'def()?.modo ?? null',
    '[attr.maxlength]': 'def()?.max ?? null',
    '(beforeinput)': 'antes($event)',
    '(input)': 'limpiar($event)',
  },
})
export class Solo {
  readonly spSolo = input.required<string>();
  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;

  protected def() {
    return SOLO[this.spSolo()];
  }

  protected antes(ev: Event): void {
    const e = ev as InputEvent;
    const d = this.def();
    if (d && e.data != null && new RegExp(d.re.source).test(e.data)) {
      e.preventDefault();
    }
  }

  protected limpiar(e: Event): void {
    const d = this.def();
    if (!d) {
      return;
    }
    if (this.spSolo() === 'causa') {
      const v = formatoCausa(this.el.value, /^delete/.test((e as InputEvent).inputType || ''));
      if (v !== this.el.value) {
        this.el.value = v;
        this.el.dispatchEvent(new Event('input'));
      }
      return;
    }
    const v = this.el.value.replace(new RegExp(d.re.source, 'g'), '');
    if (v !== this.el.value) {
      this.el.value = v;
      this.el.dispatchEvent(new Event('input'));
    }
  }
}
