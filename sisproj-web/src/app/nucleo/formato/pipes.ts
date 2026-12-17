import { Pipe, PipeTransform } from '@angular/core';
import { dinero, fd, fdl, fdt, hora, rel, tamano } from './formato';

@Pipe({ name: 'fd' })
export class FdPipe implements PipeTransform {
  transform(s?: string | null): string {
    return fd(s);
  }
}

@Pipe({ name: 'fdt' })
export class FdtPipe implements PipeTransform {
  transform(s?: string | null): string {
    return fdt(s);
  }
}

@Pipe({ name: 'fdl' })
export class FdlPipe implements PipeTransform {
  transform(s?: string | null): string {
    return fdl(s);
  }
}

@Pipe({ name: 'hora' })
export class HoraPipe implements PipeTransform {
  transform(s?: string | null): string {
    return hora(s);
  }
}

@Pipe({ name: 'rel' })
export class RelPipe implements PipeTransform {
  transform(s?: string | null): string {
    return rel(s);
  }
}

@Pipe({ name: 'dinero' })
export class DineroPipe implements PipeTransform {
  transform(n?: number | null): string {
    return dinero(n);
  }
}

@Pipe({ name: 'tamano' })
export class TamanoPipe implements PipeTransform {
  transform(n?: number | null): string {
    return tamano(n);
  }
}

export const FORMATOS = [FdPipe, FdtPipe, FdlPipe, HoraPipe, RelPipe, DineroPipe, TamanoPipe] as const;
