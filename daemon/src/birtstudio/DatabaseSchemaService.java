package birtstudio;

import org.eclipse.birt.report.model.api.DesignElementHandle;
import org.eclipse.birt.report.model.api.OdaDataSourceHandle;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;

/** The tables and columns of a database, as its driver describes them: no SQL is sent, and nothing is written. */
final class DatabaseSchemaService {
    private static final int CONNECT_SECONDS = 5;
    private static final int SECONDS = 25;
    /** Up to this number of tables, the columns come at once. Beyond, those of one table at a time */
    private static final int WITH_COLUMNS = 80;
    private static final long COLUMNS_NANOS = 8_000_000_000L;
    private static final int MOST_TABLES = 3000;
    /** Each database has its own words. The system tables have others, and stay out */
    private static final Set<String> TABLES = Set.of("TABLE", "BASE TABLE", "PARTITIONED TABLE", "FOREIGN TABLE", "VIEW", "MATERIALIZED VIEW");
    /** Two databases call their own views plain views */
    private static final Set<String> SYSTEM = Set.of("information_schema", "sys", "pg_catalog");

    private DatabaseSchemaService() {}

    /** `chosen`: the user gave this database, the report did not. `problem`: why there is no address. */
    record Login(String driver, String url, String user, String password, boolean chosen, String problem) {}

    static Login loginOf(DesignElementHandle h, Object connection) {
        if (!(h instanceof OdaDataSourceHandle source) || !DataService.JDBC.equals(source.getExtensionID())) {
            return new Login(null, null, null, null, true, "NOT_JDBC");
        }
        if (connection instanceof Map<?, ?> c) {
            return new Login(text(c.get("driver")), text(c.get("url")), text(c.get("user")), text(c.get("password")), true, null);
        }
        return new Login(DataService.safePropStr(source, "odaDriverClass"), DataService.safePropStr(source, "odaURL"),
            DataService.safePropStr(source, "odaUser"), DataService.safePropStr(source, "odaPassword"), false,
            DataService.hasPropertyBindings(source) ? "CALCULATED" : null);
    }

    /** `body`: {search, schema, table}. `table` gives the columns of this one. */
    static Map<String, Object> browse(Login login, Map<String, Object> body) {
        if (login.problem() != null) return failure(login.problem(), "");
        String url = login.url() == null ? null : DataService.readOnlyAddress(login.url());
        Map<String, Object> got = DataService.ask(login.driver(), url, login.user(), login.password(), CONNECT_SECONDS, SECONDS, connection -> {
            try {
                connection.setReadOnly(true);
            } catch (SQLException ignored) {
                // Some drivers refuse it. Only the description of the database is read anyway
            }
            return read(connection, text(body.get("search")), text(body.get("schema")), text(body.get("table")));
        });
        return Boolean.TRUE.equals(got.get("ok")) ? got : failure(String.valueOf(got.get("code")), String.valueOf(got.get("detail")));
    }

    private static Map<String, Object> failure(String code, String detail) {
        String said = switch (code) {
            case "NOT_JDBC" -> "This data source is not a JDBC database.";
            case "CALCULATED" -> "The address of this database is worked out when the report runs. Choose a saved connection first.";
            case "INCOMPLETE" -> "The data source has no driver or no address.";
            case "NO_DRIVER" -> "The driver is not installed: " + detail;
            case "BAD_ADDRESS" -> "The address does not suit this driver.";
            case "TIMEOUT" -> "The database did not answer in time.";
            default -> detail.isBlank() ? "The database cannot be read." : detail;
        };
        return Map.of("ok", false, "code", code, "detail", detail, "error", said);
    }

    private static Map<String, Object> read(Connection connection, String search, String schema, String table) throws SQLException {
        DatabaseMetaData about = connection.getMetaData();
        // With MySQL the database is a catalog: the others of the server stay out
        String catalog = connection.getCatalog();
        String escape = Objects.requireNonNullElse(about.getSearchStringEscape(), "");
        String wanted = search == null ? "" : search.toLowerCase(Locale.ROOT);

        Set<String> schemas = new TreeSet<>();
        List<Map<String, Object>> tables = new ArrayList<>();
        boolean truncated = false;
        try (ResultSet rs = about.getTables(catalog, null, table == null ? "%" : escaped(table, escape), typesOf(about))) {
            while (rs.next()) {
                String in = rs.getString("TABLE_SCHEM");
                String name = rs.getString("TABLE_NAME");
                if (in != null && SYSTEM.contains(in.toLowerCase(Locale.ROOT))) continue;
                if (in != null) schemas.add(in);
                if (schema != null && !schema.equals(in) || table != null && !table.equals(name)) continue;
                if (!name.toLowerCase(Locale.ROOT).contains(wanted)) continue;
                if (tables.size() == MOST_TABLES) {
                    truncated = true;
                    continue;
                }
                Map<String, Object> one = new LinkedHashMap<>();
                one.put("schema", in);
                one.put("name", name);
                one.put("type", String.valueOf(rs.getString("TABLE_TYPE")).contains("VIEW") ? "VIEW" : "TABLE");
                tables.add(one);
            }
        }
        if (table != null || tables.size() <= WITH_COLUMNS) {
            long end = System.nanoTime() + COLUMNS_NANOS;
            for (Map<String, Object> one : tables) {
                // A slow server: the page asks for the others when they are opened
                if (table == null && System.nanoTime() > end) break;
                one.put("columns", columns(about, catalog, (String) one.get("schema"), (String) one.get("name"), escape));
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("productName", about.getDatabaseProductName());
        out.put("schemas", List.copyOf(schemas));
        out.put("defaultSchema", defaultSchema(connection));
        // How a name is written in SQL
        String quote = about.getIdentifierQuoteString();
        out.put("quote", quote == null || quote.isBlank() ? "" : quote.trim());
        out.put("nameCase", about.storesUpperCaseIdentifiers() ? "upper" : about.storesLowerCaseIdentifiers() ? "lower" : "mixed");
        out.put("truncated", truncated);
        out.put("tables", tables);
        return out;
    }

    private static List<Map<String, Object>> columns(DatabaseMetaData about, String catalog, String schema, String table, String escape) throws SQLException {
        Set<String> keys = new HashSet<>();
        try (ResultSet rs = about.getPrimaryKeys(catalog, schema, table)) {
            while (rs.next()) keys.add(rs.getString("COLUMN_NAME"));
        }
        List<Map<String, Object>> out = new ArrayList<>();
        try (ResultSet rs = about.getColumns(catalog, schema == null ? null : escaped(schema, escape), escaped(table, escape), "%")) {
            while (rs.next()) {
                // Without an escape sign, as with Derby, "_" in a name is any letter
                if (!table.equals(rs.getString("TABLE_NAME")) || schema != null && !schema.equals(rs.getString("TABLE_SCHEM"))) continue;
                String name = rs.getString("COLUMN_NAME");
                Map<String, Object> one = new LinkedHashMap<>();
                one.put("name", name);
                one.put("typeName", rs.getString("TYPE_NAME"));
                one.put("nullable", rs.getInt("NULLABLE") != DatabaseMetaData.columnNoNulls);
                one.put("primaryKey", keys.contains(name));
                out.add(one);
            }
        }
        return out;
    }

    private static String[] typesOf(DatabaseMetaData about) throws SQLException {
        List<String> types = new ArrayList<>();
        try (ResultSet rs = about.getTableTypes()) {
            while (rs.next()) {
                String type = rs.getString(1);
                if (type != null && TABLES.contains(type.trim())) types.add(type.trim());
            }
        }
        return types.isEmpty() ? new String[] {"TABLE", "VIEW"} : types.toArray(String[]::new);
    }

    private static String defaultSchema(Connection connection) {
        try {
            return connection.getSchema();
        } catch (SQLException | AbstractMethodError e) {
            return null;
        }
    }

    /** These calls take a pattern: "_" would be any letter */
    private static String escaped(String name, String escape) {
        if (escape.isEmpty()) return name;
        return name.replace(escape, escape + escape).replace("_", escape + "_").replace("%", escape + "%");
    }

    private static String text(Object value) {
        return value == null || String.valueOf(value).isBlank() ? null : String.valueOf(value);
    }
}
