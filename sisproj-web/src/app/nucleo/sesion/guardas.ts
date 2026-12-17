import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Sesion } from './sesion';

export const conSesion: CanActivateFn = () => {
  const s = inject(Sesion);
  return s.activa() ? true : inject(Router).parseUrl('/login');
};

export const sinSesion: CanActivateFn = () => {
  const s = inject(Sesion);
  return s.activa() ? inject(Router).parseUrl('/dashboard') : true;
};
