-- SISPROJ · Reportes jurídicos › «Programar envío»: el reporte llega por correo a los encargados elegidos (lista dest_reportes),
-- con la frecuencia y la hora indicadas. Uno por persona (cada uno recibe lo que puede ver). El envío lo hace la tarea de correo.
CREATE TABLE SPJ_REPORTE_ENVIO (
    USUARIO_ID      NUMBER(19)      NOT NULL,
    DESTINATARIOS   VARCHAR2(2000)  NOT NULL,
    FORMATO         VARCHAR2(5)     NOT NULL,
    FRECUENCIA      VARCHAR2(12)    NOT NULL,
    HORA            VARCHAR2(5)     NOT NULL,
    PROCESO_ID      VARCHAR2(10),
    PROXIMO_ENVIO   DATE            NOT NULL,
    ULTIMO_ENVIO    TIMESTAMP,
    FECHA_REGISTRO  TIMESTAMP       DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT PK_SPJ_REPORTE_ENVIO PRIMARY KEY (USUARIO_ID),
    CONSTRAINT FK_SPJ_REP_ENVIO_USU FOREIGN KEY (USUARIO_ID) REFERENCES SPJ_USUARIO (ID),
    CONSTRAINT CK_SPJ_REP_ENVIO_FMT CHECK (FORMATO IN ('xlsx', 'pdf', 'csv')),
    CONSTRAINT CK_SPJ_REP_ENVIO_FRQ CHECK (FRECUENCIA IN ('Semanal', 'Mensual', 'Trimestral'))
);
