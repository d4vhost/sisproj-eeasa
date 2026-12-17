import { Component, inject, signal } from '@angular/core';
import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { VersionFormulario } from '../../nucleo/api/modelos';
import { fd } from '../../nucleo/formato/formato';
import { DIALOGO, DialogoRef, MdlH } from '../../nucleo/ui/dialogos';
import { Icono } from '../../nucleo/ui/icono';
import { CampoE, SeccionE } from './formularios-modelo';

const W: Record<string, string> = { full: 'c12', half: 'c6', third: 'c4' };

/** Vista previa del formulario (fbPreviewHTML del prototipo): los campos activos tal como se verán. */
@Component({
  selector: 'sp-vista-previa-form',
  imports: [MdlH, Icono],
  host: { class: 'mdl xl mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Vista previa del formulario" [sub]="o.nombre"></div>
    <div class="mdl-b">
      <div style="max-width:820px;margin:0 auto">
        @for (s of secciones; track s.id) {
          @if (activos(s).length) {
            <div class="sec-title mt16">{{ s.t }}</div>
            <div class="fgrid">
              @for (x of activos(s); track x.id) {
                <div class="fld" [class]="'fld ' + w(x)">
                  <label>{{ x.l }} @if (x.req) {<span class="req">*</span>}</label>
                  @switch (x.type) {
                    @case ('select') { <select class="sel"><option>Seleccione…</option>@for (op of opciones(x); track $index) {<option>{{ op }}</option>}</select> }
                    @case ('user') { <select class="sel"><option>Seleccione…</option>@for (op of usuarios(); track $index) {<option>{{ op }}</option>}</select> }
                    @case ('multi') { <div class="row wrap">@for (op of opciones(x); track $index) {<label class="chk small"><input type="checkbox" />{{ op }}</label>}</div> }
                    @case ('textarea') { <textarea class="ta"></textarea> }
                    @case ('check') { <label class="chk"><input type="checkbox" /> Sí</label> }
                    @case ('file') { <div class="dropzone small" style="padding:10px"><svg spIc="clip"></svg> Adjuntar documento</div> }
                    @case ('date') { <input class="inp" type="date" /> }
                    @case ('datetime') { <input class="inp" type="datetime-local" /> }
                    @case ('number') { <input class="inp" type="number" /> }
                    @case ('money') { <input class="inp" placeholder="USD 0,00" /> }
                    @default { <input class="inp" [class.mono]="x.type === 'causa'" [placeholder]="x.type === 'causa' ? '00000-0000-00000' : ''" /> }
                  }
                  @if (x.help) { <div class="help">{{ x.help }}</div> }
                </div>
              }
            </div>
          }
        }
      </div>
    </div>
    <div class="mdl-f"><button type="button" class="btn" (click)="d.cerrar()">Cerrar</button></div>
  `,
})
export class VistaPreviaFormDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ nombre: string; secciones: SeccionE[] }>;
  private readonly cat = inject(CatalogoServicio);
  protected readonly o = this.d.datos;
  protected readonly secciones = this.o.secciones;
  protected readonly activos = (s: SeccionE) => s.fields.filter(x => x.on);
  protected readonly w = (x: CampoE) => W[x.w] ?? 'c6';
  protected readonly opciones = (x: CampoE) => (x.lista ? this.cat.lista(x.lista) : x.opts ?? []);
  protected readonly usuarios = () => this.cat.activos().map(u => u.nombreCorto);
}

/** Historial de versiones del formulario: la publicada y las anteriores (cada anterior se puede restaurar como borrador). */
@Component({
  selector: 'sp-versiones-form',
  imports: [MdlH],
  host: { class: 'mdl sm mwin', role: 'dialog', 'aria-modal': 'true' },
  template: `
    <div class="mdl-h" spMdlH titulo="Historial de versiones" [sub]="o.nombre"></div>
    <div class="mdl-b">
      @for (v of o.versiones; track v.version) {
        <div class="li" style="padding:10px 0">
          <span class="bdg" [class.ok]="v.estado === 'PUBLICADO'" [class.neu]="v.estado !== 'PUBLICADO'">v{{ v.version }}</span>
          <div class="grow">
            <div class="small b">{{ v.usuario || 'Sistema' }}</div>
            <div class="xs muted">{{ v.fecha ? fecha(v.fecha) : '—' }} · {{ v.resumen || '—' }}</div>
          </div>
          @if (v.estado !== 'PUBLICADO') {
            <button type="button" class="btn xs" [disabled]="ocupado()" (click)="restaurar(v)">Restaurar</button>
          }
        </div>
      }
    </div>
    <div class="mdl-f"><button type="button" class="btn" (click)="d.cerrar()">Cerrar</button></div>
  `,
})
export class VersionesFormDlg {
  protected readonly d = inject(DIALOGO) as DialogoRef<{ nombre: string; versiones: VersionFormulario[]; restaurar: (v: number) => Promise<unknown> }, number>;
  protected readonly o = this.d.datos;
  protected readonly fecha = fd;
  protected readonly ocupado = signal(false);

  protected async restaurar(v: VersionFormulario): Promise<void> {
    this.ocupado.set(true);
    try {
      await this.o.restaurar(v.version);
      this.d.cerrar(v.version);
    } finally {
      this.ocupado.set(false);
    }
  }
}
