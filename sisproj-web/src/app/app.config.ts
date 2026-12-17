import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withHashLocation } from '@angular/router';
import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es-EC';
import { routes } from './app.routes';
import { sesionInterceptor } from './nucleo/sesion/interceptor';
import { REGISTRO_VENTANAS } from './nucleo/ventanas/modelo';
import { PANTALLAS } from './pantallas/registro';

registerLocaleData(localeEs);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withHashLocation()),
    provideHttpClient(withFetch(), withInterceptors([sesionInterceptor])),
    { provide: LOCALE_ID, useValue: 'es-EC' },
    { provide: REGISTRO_VENTANAS, useValue: PANTALLAS },
  ],
};
