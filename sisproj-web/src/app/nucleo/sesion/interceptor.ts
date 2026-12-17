import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Avisos } from '../ui/avisos';
import { Sesion } from './sesion';

/** Agrega el token a cada llamada al API y, si la sesión venció, vuelve al ingreso. */
export const sesionInterceptor: HttpInterceptorFn = (req, next) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  const avisos = inject(Avisos);
  const token = sesion.token();
  const conToken = token && req.url.startsWith('api/') ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(conToken).pipe(
    catchError((e: unknown) => {
      if (e instanceof HttpErrorResponse && e.status === 401 && !req.url.includes('auth/ingresar') && sesion.perfil()) {
        sesion.terminar();
        avisos.mostrar('La sesión terminó', 'warn', 'Vuelva a ingresar para continuar.');
        void router.navigateByUrl('/login');
      }
      return throwError(() => e);
    }),
  );
};
