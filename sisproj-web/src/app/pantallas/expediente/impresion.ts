import { CatalogoServicio } from '../../nucleo/api/catalogo';
import { ExpedienteDetalle, Perfil } from '../../nucleo/api/modelos';
import { dinero, fd, hora } from '../../nucleo/formato/formato';
import { camposDe, esCausa, valorCampo } from '../../nucleo/formularios/campos';
import { esc, impDoc, impHoy, impImprimir, impKv, impTb, txt } from '../../nucleo/impresion/impresion';
import { etiquetaSeguimiento } from '../nuevo/filas';
import { situacion } from './contexto';
import { partesPago } from './resolucion';

const fh = (s?: string | null) => (s ? `${fd(s)}${hora(s) ? ' ' + hora(s) : ''}` : '—');

/**
 * Imprimir el expediente completo (botón «Imprimir expediente» del encabezado): TODA su información, en el orden de sus pestañas,
 * con el formato de la EEASA. Se abre el cuadro de impresión del navegador (también sirve para «Guardar como PDF»).
 */
export function imprimirExpediente(d: ExpedienteDetalle, cat: CatalogoServicio, perfil: Perfil | null, alFallar?: () => void): void {
  impImprimir(htmlExpediente(d, cat, perfil), alFallar);
}

export function htmlExpediente(d: ExpedienteDetalle, cat: CatalogoServicio, perfil: Perfil | null): string {
  const e = d.resumen;
  const proc = cat.proceso(e.procesoId);
  const sp = cat.subproceso(e.subprocesoId);
  const campos = camposDe(cat, e.procesoId, e.grupoId).campos;
  const etapas = d.etapas.length ? d.etapas : proc?.etapas ?? [];
  const quien = (u?: number | null) => (u ? esc(cat.usuario(u)?.nombre ?? cat.nombreCorto(u)) : 'sissol (automático)');
  let n = 0;
  const sec = (ti: string, cuerpo: string) => `<section><h2>${++n}. ${ti}</h2>${cuerpo}</section>`;
  const externos = d.documentos.filter(x => x.origen !== 'SISSOL');
  const origen = [d.tramites.length ? 'Trámite sissol' : '', d.externos.length ? 'Documento externo' : ''].filter(Boolean).join(' y ') || 'Registro manual (externo)';
  const estAct = (s: ReturnType<typeof situacion>) =>
    s === 'vencida' ? '<span class="rojo">Vencida</span>' : { proxima: 'Próxima a vencer', pendiente: 'Pendiente', cumplida: 'Cumplida' }[s];
  const actividades = [...d.actividades].sort((a, b) => (a.fechaLimite + (a.hora ?? '')).localeCompare(b.fechaLimite + (b.hora ?? '')));
  const c = d.cierre;
  const arc = d.historial.filter(h => h.categoria === 'arc');
  const rp = d.reparacion;

  const datosGenerales = impKv([
    ['Clasificación', esc(d.clasificacion.join(' › '))],
    ['Etapa del proceso', esc(etapas[Math.min(d.etapa, etapas.length - 1)] ?? '—')],
    e.seguimiento ? [esc(etiquetaSeguimiento(sp?.seguimientoTipo) ?? 'Seguimiento'), esc(e.seguimiento)] : null,
    ['Prioridad', esc(e.prioridad)],
    [campos.some(esCausa) ? 'Número de causa' : 'Nº de causa o referencia', `<span class="mono">${txt(e.numCausa)}</span>`],
    ['Fecha de apertura', fd(e.fechaApertura)],
    ['Origen', origen],
    d.colaboradores.length ? ['Colaboradores', d.colaboradores.map(quien).join(', ')] : null,
    ['Próxima actividad', e.proximaFecha && e.estado !== 'Archivado' ? `${esc(e.proximaActividad)} · ${fd(e.proximaFecha)}${e.proximaHora ? ' ' + e.proximaHora : ''}` : 'Sin plazos'],
    ['Último movimiento', e.ultimaFecha ? `${esc(e.ultimaActuacion)} · ${fd(e.ultimaFecha)}` : '—'],
  ]);

  const reparacion = rp
    ? impKv([
        ['Monto fijado / acordado', rp.monto ? dinero(rp.monto) : '—'],
        ['Pagado', dinero(rp.pagado)],
        ['Saldo pendiente', rp.monto ? dinero(rp.saldo ?? 0) : '—'],
      ]) +
      '<div class="esp"></div>' +
      impTb(['Fecha', 'Monto', 'Respaldo', 'Medio', 'Comprobantes', 'Observación'], ['11%', '13%', '15%', '14%', '', '25%'],
        rp.pagos.map(p => {
          const q = partesPago(p);
          return [fd(p.fecha), `<span class="nw">${dinero(p.monto)}</span>`, txt(q.tipo), txt(q.medio), p.archivos.map(a => esc(a.nombre)).join('<br>') || '—', txt(q.obs)];
        }),
        'Sin pagos registrados.')
    : '';

  const resolucion =
    (c.resultado
      ? impKv([
          ['Tipo de resolución', esc(c.tipoResolucion || 'Resolución')],
          ['Fecha', fd(c.fechaCierre)],
          ['Resultado', esc(c.resultado)],
          ['Valor recuperado', c.valorRecuperado ? dinero(c.valorRecuperado) : '—'],
          ['Observaciones', txt(c.observacion)],
        ])
      : '<div class="vac">Sin resolución registrada.</div>') +
    (e.estado === 'Archivado'
      ? '<div class="esp"></div>' + impKv([['Archivado el', fd(arc[arc.length - 1]?.fechaHora ?? e.ultimaFecha)], ['Ubicación física', txt(c.ubicacion)], c.observacionArchivo ? ['Observaciones del archivo', esc(c.observacionArchivo)] : null])
      : '');

  const cuerpo = [
    sec('Datos generales', datosGenerales),
    campos.length ? sec('Campos específicos', impKv(campos.map(f => [esc(f.l), f.k === 'reparacion' && rp ? (rp.monto ? dinero(rp.monto) : '—') : txt(valorCampo(f, d.datos[f.k]))]))) : '',
    d.antecedentes ? sec('Antecedentes', `<p class="tx">${esc(d.antecedentes)}</p>`) : '',
    sec('Partes involucradas', impTb(['Rol procesal', 'Nombre o razón social', 'Identificación', 'Patrocinio'], ['22%', '', '18%', '24%'],
      d.partes.map(p => [esc(p.rol), esc(p.nombre), txt(p.identificacion), txt(p.patrocinio)]), 'Sin partes registradas.')),
    sec('Expedientes relacionados', impTb(['Código', 'Relación', 'Asunto'], ['20%', '20%', ''],
      d.relaciones.map(r => [`<span class="mono">${esc(r.codigo)}</span>`, esc(r.tipo), esc(r.asunto)]), 'Sin expedientes relacionados.')),
    sec('Trámites sissol vinculados', impTb(['Trámite', 'Nº de oficio', 'Ingreso', 'Solicitante', 'Asunto', 'Adjuntos'], ['12.5%', '15%', '11%', '15%', '', '12%'],
      d.tramites.map(t => [`<span class="mono">${esc(t.numeroTramite)}</span>`, `<span class="mono">${txt(t.numeroOficio)}</span>`, fh(t.fechaIngreso), txt(t.solicitante), txt(t.asunto), String(t.numAdjuntos || 0)]),
      'Sin trámites sissol vinculados.')),
    sec('Documentos externos', impTb(['Documento', 'Tipo', 'Recepción', 'Origen', 'Responsable'], ['', '16%', '12%', '18%', '19%'],
      externos.map(x => [esc(x.nombre), txt(x.tipoDocumento), fd(x.fecha), txt(x.medio), x.responsableId ? quien(x.responsableId) : txt(x.subidoPor)]), 'Sin documentos externos.')),
    rp ? sec('Reparación integral', reparacion) : '',
    sec('Plazos y actividades', impTb(['Fecha límite', 'Actividad', 'Tipo', 'Responsable', 'Estado'], ['13%', '', '16%', '18%', '14%'],
      actividades.map(a => {
        const s = situacion(a);
        return [`${fd(a.fechaLimite)}${a.hora ? ' ' + a.hora : ''}`, esc(a.descripcion) + (a.lugar ? `<br><small>${esc(a.lugar)}</small>` : ''), esc(a.tipo), quien(a.responsableId),
          estAct(s) + (s === 'cumplida' && a.fechaCumplida ? ` (${fd(a.fechaCumplida)})` : '')];
      }), 'Sin plazos ni actividades.')),
    sec('Actuaciones jurídicas', impTb(['Fecha', 'Tipo', 'Actuación', 'Responsable', 'Estado'], ['12%', '15%', '', '17%', '12%'],
      d.actuaciones.map(x => [fh(x.fechaHora), esc(x.tipo), `<b>${esc(x.titulo)}</b>${x.descripcion ? '<br>' + esc(x.descripcion) : ''}${x.documento ? `<br><small>Documento: ${esc(x.documento)}</small>` : ''}`,
        quien(x.usuarioId), txt(x.estado)]), 'Sin actuaciones registradas.')),
    sec('Resolución y archivo', resolucion),
    sec('Historial y trazabilidad', impTb(['Fecha y hora', 'Evento', 'Detalle', 'Registrado por'], ['13%', '16%', '', '18%'],
      d.historial.map(x => [fh(x.fechaHora), esc(x.tipo), `<b>${esc(x.titulo)}</b>${x.descripcion ? '<br>' + esc(x.descripcion) : ''}`, quien(x.usuarioId)]), 'Sin eventos.')),
  ].join('\n');

  return impDoc({
    titulo: `Expediente ${e.codigo}`,
    cod: `Expediente ${e.codigo}`,
    h1: `EXPEDIENTE ${esc(e.codigo)}`,
    memo: [['ASUNTO', esc(e.asunto)], ['PROCESO', esc(proc?.nombre ?? e.procesoId)], ['RESPONSABLE', quien(e.responsableId)], ['ESTADO', esc(e.estado)], ['FECHA', impHoy()]],
    cuerpo,
    firma: perfil ? { nombre: perfil.nombre, titulo: perfil.titulo, cargo: perfil.cargo } : null,
  });
}
