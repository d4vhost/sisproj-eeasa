-- SISPROJ · V7 · Listas de selección: nombre de la segunda columna de las listas que guardan un dato junto a cada opción
-- (identificación de la parte, correo del destinatario o del remitente). Se muestra en Administración › Listas de selección.
ALTER TABLE SPJ_LISTA ADD ETIQUETA_EXTRA VARCHAR2(80);
UPDATE SPJ_LISTA SET ETIQUETA_EXTRA = 'Identificación (cédula / RUC)' WHERE ID = 'partes';
UPDATE SPJ_LISTA SET ETIQUETA_EXTRA = 'Correo institucional' WHERE ID = 'dest_reportes';
UPDATE SPJ_LISTA SET ETIQUETA_EXTRA = 'Correo electrónico' WHERE ID = 'remitentes';
