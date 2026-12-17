/**
 * Hojas para imprimir con el formato de la EEASA (como los memorandos e informes): en CADA hoja el logo con «EMPRESA ELÉCTRICA
 * AMBATO / REGIONAL CENTRO NORTE S.A.» y la doble línea; título centrado; datos principales al estilo memorando; secciones con
 * barra azul marino y tablas ordenadas. Colores: azul marino #20315F, blanco, encabezado de tabla #EDF2F7 y gris claro #F7F7F7
 * (etiquetas y filas alternas); solo lo vencido en rojo. Toda tabla se cierra abajo aunque pase a otra hoja. Al final, la raya
 * para firmar a mano o con el sello de FirmaEC y, debajo, quien imprime. (Portado de SISPROJ/js/pantallas/expediente/impresion.js.)
 */

const IMP_CSS = `
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font:9.5pt/1.4 Arial,Helvetica,sans-serif;color:#222;margin:0}
  .hoja{width:100%;border-collapse:collapse} .hoja>thead>tr>td,.hoja>tbody>tr>td{padding:0;border:0}
  .enc{display:flex;align-items:center;gap:18px;padding:0 4px 6px;border-bottom:2px solid #20315F}
  .enc img{height:56px;width:auto;flex:none}
  .emp{flex:1;font-size:12.5pt;font-weight:700;color:#20315F;line-height:1.35;letter-spacing:.02em} .emp div{white-space:nowrap}
  .dep{text-align:right;font-size:7.5pt;color:#555;text-transform:uppercase;letter-spacing:.06em;line-height:1.6}
  .enc-l{height:1px;background:#9AA5BD;margin:2px 0 14px}
  h1{text-align:center;font-size:12.5pt;font-weight:700;color:#20315F;margin:2px 0 2px;letter-spacing:.03em}
  .h1s{text-align:center;font-size:10pt;font-weight:700;color:#444;margin:0 0 10px;letter-spacing:.06em}
  h1+.memo{margin-top:10px}
  .memo{border-collapse:collapse;margin:0 0 6px 4px;font-size:9.5pt}
  .memo th{font-weight:400;color:#444;text-align:left;padding:2px 16px 2px 0;white-space:nowrap;vertical-align:top}
  .memo td{font-weight:700;text-transform:uppercase;padding:2px 0;vertical-align:top}
  section{margin-top:12px}
  h2{font-size:9.5pt;color:#FFFFFF;background:#20315F;border:1px solid #20315F;padding:4px 8px;margin:0;break-after:avoid;page-break-after:avoid}
  .kv,.tb{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8.8pt}
  .kv th,.kv td,.tb th,.tb td{border:1px solid #D5DBE5;padding:4px 7px;text-align:left;vertical-align:top;overflow-wrap:break-word}
  .kv col.ck{width:21%} .kv th{background:#F7F7F7;font-weight:700;color:#20315F}
  .tb thead th{background:#EDF2F7;color:#20315F;font-weight:700;font-size:8pt;text-transform:uppercase;letter-spacing:.02em}
  .tb tbody tr:nth-child(even) td{background:#F7F7F7}
  .tb td.num,.tb th.num{text-align:right;white-space:nowrap}
  .tb tr.tot td{background:#EDF2F7;font-weight:700;color:#20315F}
  .kv tr,.tb tr{break-inside:avoid;page-break-inside:avoid}
  .kv tfoot td,.tb tfoot td{padding:0;height:0;border:0;border-top:1px solid #D5DBE5;background:none;font-size:0;line-height:0}
  .vac,.tx{border:1px solid #D5DBE5;padding:5px 8px;margin:0;-webkit-box-decoration-break:clone;box-decoration-break:clone}
  .vac{color:#666;font-style:italic} .tx{text-align:justify}
  .mas{font-size:8pt;color:#555;margin-top:3px}
  .esp{height:6px} small{color:#555} .nw{white-space:nowrap} .mono{font-family:Consolas,'Courier New',monospace} .rojo{color:#C00000}
  .firma-w{text-align:center;margin-top:4px;break-inside:avoid;page-break-inside:avoid}
  .firma{display:inline-block;vertical-align:top;width:44%;padding-top:76px;text-align:center}
  .firma .fn{border-top:1px solid #000;padding-top:5px;text-transform:uppercase} .firma .fc{font-weight:700;text-transform:uppercase}`;

/** Escapa texto para meterlo en el HTML de la hoja. */
export function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Texto escapado o «—» si está vacío. */
export const txt = (v: unknown) => esc(v == null || v === '' ? '—' : String(v));

/** Quien firma al final: nombre (con su título) y cargo. */
export interface Firmante {
  nombre: string;
  titulo?: string;
  cargo?: string;
}

/** Hoja completa: título (pestaña y nombre del PDF), pie de cada hoja, h1, subtítulo, datos al estilo memorando y cuerpo. */
export function impDoc(o: { titulo: string; cod: string; h1: string; h1s?: string; memo: [string, string][]; cuerpo: string; firma?: Firmante | null; css?: string }): string {
  const logo = new URL('img/logo-eeasa.png', document.baseURI).href;
  const pie = String(o.cod || '').replace(/["\\]/g, '');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(o.titulo)}</title><style>
    @page{size:A4;margin:12mm 14mm 15mm;
      @bottom-left{content:"SISPROJ · ${pie}";font:7.5pt Arial,Helvetica,sans-serif;color:#777}
      @bottom-right{content:"Página " counter(page) " de " counter(pages);font:7.5pt Arial,Helvetica,sans-serif;color:#777}}${IMP_CSS}${o.css || ''}
  </style></head><body>
  <table class="hoja"><thead><tr><td>
    <div class="enc"><img src="${logo}" alt="EEASA"><div class="emp"><div>EMPRESA ELÉCTRICA AMBATO</div><div>REGIONAL CENTRO NORTE S.A.</div></div><div class="dep">Asesoría Jurídica<br>SISPROJ</div></div><div class="enc-l"></div>
  </td></tr></thead><tbody><tr><td>
  <h1>${o.h1}</h1>${o.h1s ? `<div class="h1s">${o.h1s}</div>` : ''}
  <table class="memo">${o.memo.map(([k, v]) => `<tr><th>${k}:</th><td>${v}</td></tr>`).join('')}</table>
  ${o.cuerpo}
  ${o.firma ? impFirma(o.firma) : ''}
  </td></tr></tbody></table></body></html>`;
}

/** Raya para firmar a mano o con el sello de FirmaEC; debajo, el nombre y el cargo de quien imprime (una sola pieza). */
function impFirma(f: Firmante): string {
  return `<div class="firma-w"><div class="firma"><div class="fn">${esc([f.titulo, f.nombre].filter(Boolean).join(' '))}</div><div class="fc">${esc(f.cargo || '')}</div></div></div>`;
}

/** «16 de diciembre de 2026» */
export const impHoy = () => new Date().toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' });

/** Datos en dos columnas (etiqueta · valor | etiqueta · valor); los valores largos ocupan toda la fila. Valores ya escapados. */
export function impKv(l: ([string, string] | null | false | undefined)[]): string {
  let h = '';
  let par: [string, string][] = [];
  const fila = () => {
    if (par.length) h += `<tr>${par.map(([k, v]) => `<th>${k}</th><td${par.length === 1 ? ' colspan="3"' : ''}>${v}</td>`).join('')}</tr>`;
    par = [];
  };
  l.filter((x): x is [string, string] => !!x && x[1] != null && x[1] !== '').forEach(x => {
    if (String(x[1]).replace(/<[^>]+>/g, '').length > 46) {
      fila();
      par = [x];
      fila();
    } else {
      par.push(x);
      if (par.length === 2) fila();
    }
  });
  fila();
  return `<table class="kv"><colgroup><col class="ck"><col><col class="ck"><col></colgroup>${h}<tfoot><tr><td colspan="4"></td></tr></tfoot></table>`;
}

/** Tabla: h = encabezados, w = anchos ('' = el resto), num = columnas numéricas (a la derecha), tot = fila de total. Celdas ya escapadas. */
export function impTb(h: string[], w: string[], filas: string[][], vacio: string, o: { num?: number[]; tot?: string[] } = {}): string {
  if (!filas.length) return `<div class="vac">${vacio}</div>`;
  const td = (c: string, i: number, t = 'td') => `<${t}${(o.num ?? []).includes(i) ? ' class="num"' : ''}>${c}</${t}>`;
  return `<table class="tb"><colgroup>${w.map(x => `<col${x ? ` style="width:${x}"` : ''}>`).join('')}</colgroup>`
    + `<thead><tr>${h.map((x, i) => td(x, i, 'th')).join('')}</tr></thead>`
    + `<tbody>${filas.map(r => `<tr>${r.map((c, i) => td(c, i)).join('')}</tr>`).join('')}${o.tot ? `<tr class="tot">${o.tot.map((c, i) => td(c, i)).join('')}</tr>` : ''}</tbody>`
    + `<tfoot><tr><td colspan="${h.length}"></td></tr></tfoot></table>`;
}

/**
 * Abre el cuadro de impresión del navegador (desde ahí también «Guardar como PDF») en un iframe oculto, cuando el logo ya cargó
 * (a los 2,5 s se abre igual).
 */
export function impImprimir(html: string, alFallar?: () => void): void {
  document.getElementById('imp-frame')?.remove();
  const fr = document.createElement('iframe');
  fr.id = 'imp-frame';
  fr.title = 'Impresión';
  fr.setAttribute('aria-hidden', 'true');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(fr);
  const d = fr.contentDocument!;
  d.open();
  d.write(html);
  d.close();
  let hecho = false;
  const imprimir = () => {
    if (hecho) return;
    hecho = true;
    try {
      fr.contentWindow!.focus();
      fr.contentWindow!.print();
    } catch {
      alFallar?.();
    }
  };
  const faltan = Array.from(d.images).filter(i => !i.complete);
  let k = faltan.length;
  if (!k) {
    setTimeout(imprimir, 150);
  } else {
    faltan.forEach(i => (i.onload = i.onerror = () => --k === 0 && setTimeout(imprimir, 100)));
    setTimeout(imprimir, 2500);
  }
}
