import { Component } from '@angular/core';
import { Routes } from '@angular/router';
import { conSesion, sinSesion } from './nucleo/sesion/guardas';

/** Las pantallas del sistema se abren como ventanas dentro del escritorio (ver pantallas/registro.ts). */
@Component({ selector: 'sp-nada', template: '' })
class Nada {}

export const routes: Routes = [
  { path: 'login', canActivate: [sinSesion], loadComponent: () => import('./pantallas/ingreso/ingreso').then(m => m.Ingreso), title: 'Ingreso · SISPROJ · EEASA' },
  {
    path: '',
    canActivate: [conSesion],
    loadComponent: () => import('./shell/shell').then(m => m.Shell),
    children: [{ path: '**', component: Nada }],
  },
];
