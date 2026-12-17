package ec.com.eeasa.sisproj.config;

import org.hibernate.dialect.H2Dialect;
import org.hibernate.dialect.pagination.LimitHandler;
import org.hibernate.dialect.pagination.Oracle12LimitHandler;

/**
 * Solo para desarrollo: H2 en modo Oracle no acepta «limit», así que se pagina igual que en Oracle 12c
 * («offset n rows fetch next m rows only»). En producción se usa Oracle12cDialect.
 */
public class H2OracleDialect extends H2Dialect {

    @Override
    public LimitHandler getLimitHandler() {
        return Oracle12LimitHandler.INSTANCE;
    }
}
