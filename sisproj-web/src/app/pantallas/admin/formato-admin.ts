import { dd, fd, hora } from '../../nucleo/formato/formato';

/** Último acceso como el prototipo: «Hoy, 07:58» · «Ayer, 16:40» · «12/12/2026, 09:15» · «Nunca». */
export function ultimoAcceso(s?: string | null): string {
  if (!s) {
    return 'Nunca';
  }
  const n = dd(s);
  const h = hora(s);
  const dia = n === 0 ? 'Hoy' : n === -1 ? 'Ayer' : fd(s);
  return h ? `${dia}, ${h}` : dia;
}
