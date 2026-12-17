import { ReporteMensual } from '../../nucleo/api/modelos';
import { MES, MESL, dinero, fd, hoyIso, pl } from '../../nucleo/formato/formato';
import { esc, impDoc, impHoy, impTb } from '../../nucleo/impresion/impresion';

/**
 * Reporte jurídico MENSUAL para imprimir o guardar como PDF (Exportar reporte › PDF), con el formato de la EEASA: los números del
 * mes frente al mes anterior, gráficas (seis meses, en gestión por proceso y por responsable) y tablas cortas de lo importante.
 * Las listas largas se cortan; el detalle completo va en Excel. (Portado de SISPROJ/js/pantallas/reportes/mensual.js.)
 */

/** Filas por tabla en lo impreso (las mismas que devuelve el servidor). */
export const RM_MAX = 10;

const clave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const rmMover = (k: string, n: number) => {
  const [y, m] = k.split('-').map(Number);
  return clave(new Date(y, m - 1 + n, 1));
};
export const rmNombre = (k: string) => {
  const [y, m] = k.split('-').map(Number);
  return `${MESL[m - 1][0].toUpperCase()}${MESL[m - 1].slice(1)} ${y}`;
};
const rmCorto = (k: string) => {
  const [y, m] = k.split('-').map(Number);
  return `${MES[m - 1][0].toUpperCase()}${MES[m - 1].slice(1)} ${String(y).slice(2)}`;
};
const mesActual = () => hoyIso().slice(0, 7);
/** Los últimos 12 meses (el actual, en curso, incluido). */
export const rmMeses = () => Array.from({ length: 12 }, (_, i) => rmMover(mesActual(), -i));
/** Por defecto, el último mes completo. */
export const rmDefecto = () => rmMover(mesActual(), -1);
export const rmEnCurso = (k: string) => k === mesActual();

interface Serie {
  n: string;
  c: string;
  v: number[];
}

/** Columnas agrupadas (SVG): cats = meses; el último mes (el del reporte) en negrilla. */
function rmColumnas(cats: string[], series: Serie[], w = 680, h = 200): string {
  const max = Math.max(1, ...series.flatMap(s => s.v));
  const paso = max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : 10;
  const top = Math.ceil(max / paso) * paso;
  const L = 30, R = 8, T = 16, B = 28, ah = h - T - B, cw = (w - L - R) / cats.length, gw = cw * 0.72, bw = gw / series.length;
  const yv = (v: number) => T + ah - (ah * v) / top;
  let g = '';
  for (let v = 0; v <= top; v += paso) {
    g += `<line x1="${L}" x2="${w - R}" y1="${yv(v)}" y2="${yv(v)}" stroke="${v ? '#E3E7EE' : '#9AA5BD'}" stroke-width="${v ? 0.8 : 1}"/><text x="${L - 6}" y="${yv(v) + 3}" text-anchor="end" font-size="8.5" fill="#666">${v}</text>`;
  }
  const bars = cats.map((c, i) => {
    const x0 = L + i * cw + (cw - gw) / 2, ult = i === cats.length - 1;
    return series.map((s, j) => {
      const v = s.v[i], x = x0 + j * bw, y = yv(v);
      return `<rect x="${x + 1}" y="${y}" width="${bw - 2}" height="${T + ah - y}" fill="${s.c}"/>${v ? `<text x="${x + bw / 2}" y="${y - 3}" text-anchor="middle" font-size="8.5" fill="#20315F"${ult ? ' font-weight="700"' : ''}>${v}</text>` : ''}`;
    }).join('') + `<text x="${x0 + gw / 2}" y="${h - 10}" text-anchor="middle" font-size="9" fill="${ult ? '#20315F' : '#555'}"${ult ? ' font-weight="700"' : ''}>${esc(c)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(series.map(s => s.n).join(', '))}" style="display:block">${g}${bars}</svg>`;
}

const rmLeyenda = (s: { n: string; c: string }[]) => `<div class="ley">${s.map(x => `<span><i style="background:${x.c}"></i>${esc(x.n)}</span>`).join('')}</div>`;

/** Barras horizontales: del mes (azul) y de antes (claro); a la derecha, el total. */
function rmBarras(items: { l: string; a: number; b: number }[], vacio: string): string {
  const mx = Math.max(1, ...items.map(x => x.a + x.b));
  return items.length
    ? items.map(x => `<div class="hb"><span class="l" title="${esc(x.l)}">${esc(x.l)}</span><span class="t"><i style="width:${(x.a / mx) * 100}%;background:#20315F"></i><i style="width:${(x.b / mx) * 100}%;background:#B9C3DA"></i></span><b>${x.a + x.b}</b></div>`).join('')
    : `<div class="gvac">${vacio}</div>`;
}

/** La hoja completa del mes k («2026-11») con los datos del servidor; nombreProceso traduce el id del proceso. */
export function rmHtml(D: ReporteMensual, nombreProceso: (id: string) => string): string {
  const k = D.mes, mes = rmNombre(k), ant = rmNombre(rmMover(k, -1)), mesl = mes.toLowerCase();
  const [y, mo] = k.split('-').map(Number);
  const ultimo = new Date(y, mo, 0).getDate();
  const corte = D.enCurso ? fd(hoyIso()) : '';
  let n = 0;
  const sec = (ti: string, body: string) => `<section><h2>${++n}. ${ti}</h2>${body}</section>`;
  const mas = (total: number, t: string) => (total > RM_MAX ? `<div class="mas">Se muestran ${RM_MAX} de ${total} ${t}; el detalle completo está en el reporte en Excel.</div>` : '');
  const cod = (c?: string) => `<span class="mono nw">${esc(c ?? '')}</span>`;

  // 1. Resumen: los números del mes y, debajo, los del mes anterior.
  const vari = (a: number, b: number) => {
    const d = a - b;
    return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : 'igual';
  };
  const kp = (l: string, a: number, b: number, f?: (x: number) => string) =>
    `<div class="kp"><div class="kl">${l}</div><div class="kn">${f ? f(a) : a}</div><div class="ka">${esc(ant)}: ${f ? f(b) : b}${f ? '' : ` · ${vari(a, b)}`}</div></div>`;
  const A = D.actual, P = D.anterior;
  const resumen = `<div class="kps">${kp('Trámites sissol recibidos', A.sis, P.sis)}${kp('Expedientes abiertos', A.abiertos, P.abiertos)}${kp('Expedientes resueltos o archivados', A.cerrados, P.cerrados)}`
    + `${kp('Actuaciones jurídicas registradas', A.actuaciones, P.actuaciones)}${kp('Expedientes en gestión al cierre', A.gestion, P.gestion)}${kp('Recuperado por reparación integral', A.recuperado, P.recuperado, dinero)}</div>`;

  // 2. Gráficas: seis meses hasta el del reporte; en gestión al cierre por proceso (o grupo) y por responsable.
  const S6: Serie[] = [
    { n: 'Expedientes abiertos', c: '#20315F', v: D.series.map(x => x.abiertos) },
    { n: 'Trámites sissol recibidos', c: '#6B7BA6', v: D.series.map(x => x.sis) },
    { n: 'Actuaciones registradas', c: '#B9C3DA', v: D.series.map(x => x.actuaciones) },
  ];
  const leyB = rmLeyenda([{ n: `Abiertos en ${mesl}`, c: '#20315F' }, { n: 'De meses anteriores', c: '#B9C3DA' }]);
  const graficas = `<div class="gbox"><div class="gt">Actividad de los últimos seis meses</div>${rmLeyenda(S6)}${rmColumnas(D.series.map(x => rmCorto(x.mes)), S6)}</div>
    <div class="g2"><div class="gbox"><div class="gt">Expedientes en gestión al cierre, por ${D.porGrupo ? 'grupo' : 'proceso jurídico'}</div>${leyB}${rmBarras(D.porProceso, 'Sin expedientes en gestión.')}</div>
      <div class="gbox"><div class="gt">Expedientes en gestión al cierre, por responsable</div>${leyB}${rmBarras(D.porResponsable, 'Sin expedientes en gestión.')}</div></div>`;

  // 3. Tablas cortas de lo importante del mes.
  const sitSis = (v: string, e?: string) => (v === 'Vinculado' && e ? `Vinculado a <span class="mono">${esc(e)}</span>` : v === 'Sin vincular' ? 'Por clasificar' : esc(v));
  const tSis = impTb(['Trámite', 'Ingreso', 'Solicitante', 'Asunto', 'Situación'], ['12%', '12%', '20%', '', '20%'],
    D.tramites.map(x => [`<span class="mono">${esc(x.numero)}</span>`, fd(x.fecha), esc(x.solicitante || '—'), esc(x.asunto), sitSis(x.vinculacion, x.expediente)]),
    `Sin trámites sissol recibidos en ${mesl}.`) + mas(A.sis, 'trámites');
  const tAb = impTb(['Código', 'Apertura', 'Proceso', 'Asunto', 'Responsable'], ['14%', '12.5%', '14%', '', '19%'],
    D.abiertos.map(e => [cod(e.codigo), fd(e.fecha), esc(nombreProceso(e.procesoId)), `${esc(e.asunto)}<br><small>${esc(e.origen)}</small>`, esc(e.responsable)]),
    `Sin expedientes abiertos en ${mesl}.`) + mas(A.abiertos, 'expedientes');
  const tCe = impTb(['Código', 'Fecha', 'Asunto', 'Estado', 'Resultado'], ['14%', '11%', '', '13%', '20%'],
    D.cerrados.map(e => [cod(e.codigo), fd(e.fecha), esc(e.asunto), esc(e.estado), esc(e.resultado || '—') + (e.recuperado ? `<br><small>Recuperado ${dinero(e.recuperado)}</small>` : '')]),
    `Ningún expediente se resolvió ni se archivó en ${mesl}.`) + mas(A.cerrados, 'expedientes');
  const estP = (a: ReporteMensual['plazos'][number]) => (a.cumplida ? `Cumplida${a.fechaCumplida ? ' el ' + fd(a.fechaCumplida) : ''}` : a.vencida ? '<span class="rojo">Vencida sin cumplir</span>' : 'Pendiente');
  const nCum = D.plazosCumplidos, nVen = D.plazosVencidos;
  const tPl = (D.plazosTotal ? `<div class="lin top">${pl(D.plazosTotal, 'plazo')} con vencimiento en el mes · ${nCum} cumplido${nCum !== 1 ? 's' : ''}${nVen ? ` · <span class="rojo">${nVen} vencido${nVen !== 1 ? 's' : ''} sin cumplir</span>` : ''}</div>` : '')
    + impTb(['Fecha límite', 'Actividad', 'Expediente', 'Responsable', 'Estado'], ['12%', '', '14%', '19%', '17%'],
      D.plazos.map(a => [`${fd(a.fecha)}${a.hora ? ' ' + esc(a.hora) : ''}`, `${esc(a.descripcion)}<br><small>${esc(a.tipo)}</small>`, cod(a.codigo), esc(a.responsable), estP(a)]),
      `Sin plazos con vencimiento en ${mesl}.`) + mas(D.plazosTotal, 'plazos');
  const tRep = impTb(['Fecha de pago', 'Expediente', 'Asunto', 'Respaldo · medio', 'Valor pagado'], ['13%', '14%', '', '20%', '15%'],
    D.pagos.map(p => [fd(p.fecha), cod(p.codigo), esc(p.asunto), esc(p.respaldo || '—'), dinero(p.monto)]),
    `Sin pagos de reparación integral en ${mesl}.`,
    { num: [4], tot: D.pagos.length ? ['', '', `Total recuperado en ${mesl} (${pl(D.pagos.length, 'pago')})`, '', dinero(A.recuperado)] : undefined })
    + `<div class="lin">Saldo pendiente de cobro de todos los procesos de Fiscalía a favor de la EEASA: <b>${dinero(D.saldoFiscalia)}</b> (${pl(D.procesosFiscalia, 'proceso')}).</div>`;

  return impDoc({
    titulo: `Reporte jurídico ${mes}`,
    cod: `Reporte jurídico · ${mes}`,
    h1: 'REPORTE JURÍDICO MENSUAL',
    h1s: `${mes.toUpperCase()}${corte ? ` · MES EN CURSO, CORTE AL ${corte}` : ''}`,
    memo: [['PERÍODO', `Del 1 al ${corte ? Number(hoyIso().slice(8)) : ultimo} de ${MESL[mo - 1]} de ${y}`], ['PROCESOS', esc(D.proceso)], ['ÁREA', 'Asesoría Jurídica'], ['FECHA', impHoy()]],
    css: RM_CSS,
    cuerpo: `${sec(`Resumen de ${mesl}`, resumen)}${sec('Gráficas del período', graficas)}${sec('Trámites sissol recibidos', tSis)}${sec('Expedientes abiertos', tAb)}`
      + `${sec('Expedientes resueltos o archivados', tCe)}${sec('Plazos con vencimiento en el mes', tPl)}${D.hayFiscalia ? sec('Reparación integral', tRep) : ''}`,
  });
}

const RM_CSS = `
  .kps{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #D5DBE5;border-bottom:0;break-inside:avoid}
  .kp{padding:7px 10px;border-right:1px solid #D5DBE5;border-bottom:1px solid #D5DBE5}
  .kp:nth-child(3n){border-right:0} .kp:nth-child(-n+3){background:#F7F7F7}
  .kl{font-size:7.5pt;color:#555;text-transform:uppercase;letter-spacing:.03em} .kn{font-size:15pt;font-weight:700;color:#20315F;line-height:1.25} .ka{font-size:7.8pt;color:#666}
  .gbox{border:1px solid #D5DBE5;border-top:0;padding:8px 10px 6px;break-inside:avoid;page-break-inside:avoid}
  .g2{display:grid;grid-template-columns:1fr 1fr}
  .g2>.gbox+.gbox{border-left:0}
  .gt{font-weight:700;color:#20315F;font-size:8.8pt;margin-bottom:3px}
  .ley{display:flex;flex-wrap:wrap;gap:3px 14px;font-size:7.8pt;color:#444;margin-bottom:4px}
  .ley i{display:inline-block;width:9px;height:9px;margin-right:4px;vertical-align:-1px}
  .hb{display:grid;grid-template-columns:38% 1fr 24px;align-items:center;gap:6px;font-size:8pt;margin:4px 0}
  .hb .l{white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .hb .t{display:flex;height:10px;background:#F7F7F7} .hb .t i{display:block;height:100%}
  .hb b{text-align:right;color:#20315F}
  .gvac{font-size:8pt;color:#666;font-style:italic;padding:6px 0}
  .lin{font-size:8.5pt;color:#333;margin:4px 0}
  .lin.top{border:1px solid #D5DBE5;border-top:0;border-bottom:0;margin:0;padding:4px 8px;background:#F7F7F7}`;
