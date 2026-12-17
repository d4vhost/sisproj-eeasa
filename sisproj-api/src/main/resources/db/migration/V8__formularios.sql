-- SISPROJ · V8 · Configuración de formularios: cada grupo tiene su propio formulario (como en el prototipo), con borrador,
-- versión publicada y versiones anteriores. ESTADO: PUBLICADO (la que usan el asistente y la edición), BORRADOR (cambios sin
-- publicar; uno por grupo como máximo) o ANTERIOR (historial). El formulario del proceso (GRUPO_ID nulo) queda como base de los
-- grupos nuevos.
ALTER TABLE SPJ_FORMULARIO ADD PUBLICADO_POR VARCHAR2(120);
ALTER TABLE SPJ_FORMULARIO ADD RESUMEN VARCHAR2(1000);
CREATE INDEX IX_SPJ_FORMULARIO_GRUPO ON SPJ_FORMULARIO (PROCESO_ID, GRUPO_ID, ESTADO);

INSERT INTO SPJ_FORMULARIO (PROCESO_ID, GRUPO_ID, NOMBRE, VERSION, ESTADO, DEFINICION)
SELECT g.PROCESO_ID, g.ID, g.CODIGO || '. ' || g.NOMBRE, 1, 'PUBLICADO', f.DEFINICION
  FROM SPJ_GRUPO g JOIN SPJ_FORMULARIO f ON f.PROCESO_ID = g.PROCESO_ID AND f.GRUPO_ID IS NULL
 WHERE NOT EXISTS (SELECT 1 FROM SPJ_FORMULARIO x WHERE x.GRUPO_ID = g.ID);

UPDATE SPJ_FORMULARIO SET RESUMEN = 'Versión inicial.' WHERE RESUMEN IS NULL;
