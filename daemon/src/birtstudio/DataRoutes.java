package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;
import static birtstudio.RouteSupport.*;

import com.ibm.icu.util.ULocale;
import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;
import org.eclipse.birt.report.model.api.metadata.IPropertyType;

import java.io.*;
import java.util.*;

/** Calls about data sources, data sets, parameters and page variables. */
final class DataRoutes {
    private static final String DATA_SET = "/api/data/dataset/";
    private static final String[] LOGIN = { "odaDriverClass", "odaURL", "odaUser", "odaPassword" };

    private static final Routes ROUTES = new Routes()
        .on("GET", "/api/data/drivers", ex -> sendJson(ex, 200, DataService.describeDriver(queryOf(ex).getOrDefault("class", ""))))
        .on("POST", "/api/data/connection-test", DataRoutes::testConnection)
        .on("POST", "/api/data/source", DataRoutes::createSource)
        .onId("POST", "/api/data/source/", "/schema", DataRoutes::browseSchema)
        .onId("POST", DATA_SET, "/computed-column", (ex, id) -> changeRule(ex, id, true))
        .onId("POST", DATA_SET, "/filter", (ex, id) -> changeRule(ex, id, false))
        .on("POST", "/api/variables", DataRoutes::changeVariable)
        .on("POST", "/api/data/dataset", DataRoutes::createDataSet)
        .onId("POST", DATA_SET, "", DataRoutes::updateDataSet)
        .on("POST", "/api/data/parameter", DataRoutes::createParameter)
        .onId("POST", "/api/data/parameter/", "", DataRoutes::updateParameter)
        .on("POST", "/api/data/parameter-choices", ex -> sendParameterChoices(ex, readJsonBody(ex)))
        .onId("GET", DATA_SET, "/inputs", (ex, id) -> reading(() -> sendJson(ex, 200, ParameterService.inputs(ParameterService.queryOf(findElement(id), id)))))
        .onId("POST", DATA_SET, "/inputs", (ex, id) -> connectQuery(ex, id, readJsonBody(ex)))
        .onId("POST", DATA_SET, "/columns", DataRoutes::keepColumns)
        .onId("POST", DATA_SET, "/preview", DataRoutes::previewDataSet);

    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        return ROUTES.handle(ex, method, path);
    }

    private static DataSetHandle dataSet(long id) {
        if (!(findElement(id) instanceof DataSetHandle dsh)) throw new IllegalArgumentException("Element #" + id + " is not a DataSet.");
        return dsh;
    }

    private static void testConnection(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        String[] login = body.get("id") == null ? typedLogin(body) : storedLogin(body.get("id"));
        if (login == null) sendJson(ex, 200, Map.of("connected", false, "code", "CALCULATED", "detail", ""));
        else sendJson(ex, 200, DataService.testConnection(login[0], login[1], login[2], login[3]));
    }

    private static String[] typedLogin(Map<String, Object> body) {
        String[] login = new String[LOGIN.length];
        for (int i = 0; i < LOGIN.length; i++) login[i] = body.get(LOGIN[i]) instanceof String text ? text.trim() : null;
        // Its spaces may be part of it
        if (body.get("odaPassword") instanceof String password) login[3] = password;
        return login;
    }

    /** Null when the report calculates its login. */
    private static String[] storedLogin(Object id) throws Exception {
        synchronized (LOCK) {
            requireOpen();
            if (!(findElement(parseId(String.valueOf(id))) instanceof OdaDataSourceHandle source)) {
                throw new IllegalArgumentException("This element is not a database.");
            }
            // The address was written by the author of the file, not by the user
            if (!trusted) ReportTrust.require(ReportTrust.parts(currentDesign), new ReportTrust.Guard(), serializeDesignBytes());
            if (DataService.hasPropertyBindings(source)) return null;
            String[] login = new String[LOGIN.length];
            for (int i = 0; i < LOGIN.length; i++) login[i] = DataService.safePropStr(source, LOGIN[i]);
            return login;
        }
    }

    private static void createSource(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "id", DataService.createDataSource(currentDesign, body)));
    }

    private static void browseSchema(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        DatabaseSchemaService.Login login;
        synchronized (LOCK) {
            requireOpen();
            login = DatabaseSchemaService.loginOf(findElement(id), body.get("connection"));
            // The address was written by the author of the file, not by the user
            if (!trusted && !login.chosen() && login.problem() == null) {
                ReportTrust.require(ReportTrust.parts(currentDesign, false), new ReportTrust.Guard(), serializeDesignBytes(), ReportTrust.companionTexts(currentDesign, currentPath));
            }
        }
        sendJson(ex, 200, DatabaseSchemaService.browse(login, body));
    }

    private static void changeRule(HttpExchange ex, long id, boolean column) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            DataSetHandle dsh = dataSet(id);
            sendChanged(ex, "index", column ? DatasetRules.changeColumn(dsh, body) : DatasetRules.changeFilter(dsh, body));
        });
    }

    private static void changeVariable(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            PageVariableService.change(currentDesign, body);
            sendChanged(ex);
        });
    }

    private static void createDataSet(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        String unread = null;
        ReportDesignHandle original = null;
        List<String> readFrom = List.of();
        if (DataService.needsColumns(body)) {
            byte[] xmlBytes;
            String baseName;
            boolean trustedNow;
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                original = currentDesign;
                readFrom = columnsReadFrom(null, sourceOf(body));
                xmlBytes = serializeDesignBytes();
                baseName = currentPath;
                trustedNow = trusted;
            }
            SlowWork.takeSlowPlace(null);
            try {
                body.put("columns", DataService.readColumns(Engines.designEngine, xmlBytes, baseName, trustedNow, body));
            } catch (DataService.Unread e) {
                unread = e.getMessage();
            } finally {
                SlowWork.SLOW_WORK.release();
            }
        }
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            if (original != null) requireSameDesign(original);
            if (original != null && !readFrom.equals(columnsReadFrom(null, sourceOf(body)))) {
                body.remove("columns");
                unread = "The connection changed while the columns were read.";
            }
            long createdId = DataService.createDataSet(currentDesign, body);
            sendChanged(ex, unread == null ? fields("id", createdId) : fields("columnsError", unread, "id", createdId));
        }
    }

    private static void updateDataSet(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        String unread = null;
        ReportDesignHandle original = null;
        List<String> readFrom = List.of();
        byte[] xmlBytes = null;
        String baseName = null;
        boolean trustedNow = false;
        boolean clearColumns = false;
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            DataSetHandle dsh = dataSet(id);
            if (dsh instanceof OdaDataSetHandle ods) {
                String currentQuery = ods.getQueryText();
                String currentSource = ods.getDataSourceName();
                boolean queryGiven = body.containsKey("queryText");
                String nextQuery = queryGiven ? DataService.str(body.get("queryText"), "") : currentQuery;
                if (queryGiven && nextQuery.isBlank()) throw new IllegalArgumentException("Query text is required.");
                boolean sourceGiven = body.containsKey("dataSource");
                String nextSource = sourceGiven ? DataService.str(body.get("dataSource"), "").trim() : currentSource;
                if (sourceGiven && nextSource.isBlank()) throw new IllegalArgumentException("DataSet data source is required.");
                boolean queryChanged = queryGiven && !Objects.equals(nextQuery, currentQuery);
                boolean sourceChanged = sourceGiven && !Objects.equals(nextSource, currentSource);
                boolean explicitColumns = body.get("columns") instanceof List<?> l && !l.isEmpty();
                boolean columnsGiven = body.containsKey("columns");
                if ((queryChanged || sourceChanged) && !explicitColumns && !columnsGiven) {
                    if (ParameterService.marks(nextQuery == null ? "" : nextQuery) == 0) {
                        if (DataSqlGuard.hasDdlStatements(nextQuery)) {
                            unread = "This query changes the database: it was not run.";
                            clearColumns = true;
                        } else {
                            original = currentDesign;
                            readFrom = columnsReadFrom(ods, ods.getDataSource());
                            xmlBytes = serializeDesignBytes();
                            baseName = currentPath;
                            trustedNow = trusted;
                        }
                    } else {
                        // Its "?" have no value yet: the old columns no longer match the new question
                        clearColumns = true;
                    }
                }
            }
        }
        if (xmlBytes != null) {
            SlowWork.takeSlowPlace(null);
            try {
                body.put("columns", DataService.readColumnsForUpdate(Engines.designEngine, xmlBytes, baseName, trustedNow, id, body));
            } catch (DataService.Unread e) {
                unread = e.getMessage();
                clearColumns = true;
            } finally {
                SlowWork.SLOW_WORK.release();
            }
        }
        if (clearColumns) body.put("columns", List.of());
        String note = unread;
        ReportDesignHandle expectedDesign = original;
        List<String> expectedReadFrom = readFrom;
        changing(ex, () -> {
            DataSetHandle now = dataSet(id);
            if (expectedDesign != null) {
                requireSameDesign(expectedDesign);
                if (!(now instanceof OdaDataSetHandle odsNow) || !expectedReadFrom.equals(columnsReadFrom(odsNow, odsNow.getDataSource()))) {
                    throw new ExpressionService.Conflict("REPORT_CHANGED", "The data set changed while its columns were read. Nothing was changed: try again.");
                }
            }
            DataService.updateDataSet(currentDesign, now, body);
            sendChanged(ex, note == null ? fields("id", id) : fields("columnsError", note, "id", id));
        });
    }

    private static void createParameter(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "id", ParameterService.create(currentDesign, body)));
    }

    private static void updateParameter(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            ParameterService.update(currentDesign, findElement(id), body);
            sendChanged(ex, "id", id);
        });
    }

    private static void keepColumns(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            DataService.keepColumns(currentDesign, dataSet(id), body.get("columns"));
            sendChanged(ex);
        });
    }

    private static void previewDataSet(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        byte[] xmlBytes;
        String baseName;
        String dsName;
        boolean hasDdl;
        List<Map<String, Object>> cachedCols;
        ReportTrust.Guard guard;
        synchronized (LOCK) {
            requireOpen();
            DataSetHandle dsh = dataSet(id);
            dsName = dsh.getName();
            hasDdl = DataSqlGuard.hasDdlStatements(dsh);
            cachedCols = DataService.extractDataSetColumns(dsh);
            xmlBytes = serializeDesignBytes();
            baseName = currentPath;
            guard = trusted ? null : new ReportTrust.Guard();
            if (guard != null && !"mock".equals(body.get("mode"))) {
                ReportTrust.require(ReportTrust.parts(currentDesign, body.get("connection") != null), guard, xmlBytes, ReportTrust.companionTexts(currentDesign, baseName));
            }
        }
        DataPreviewService.PreviewResult pr;
        SlowWork.takeSlowPlace(null);
        try {
            pr = DataPreviewService.previewDataSet(Engines.designEngine, xmlBytes, baseName, id, dsName, hasDdl, cachedCols, body, guard);
        } finally {
            SlowWork.SLOW_WORK.release();
        }
        if (guard != null) ReportTrust.require(List.of(), guard, xmlBytes);
        sendJson(ex, pr.status(), pr.payload());
    }

    /** What the lists read by a query offer, for the answers given so far. The report is not changed. */
    private static void sendParameterChoices(HttpExchange ex, Map<String, Object> body) throws Exception {
        @SuppressWarnings("unchecked")
        Map<String, Object> params = body.get("params") instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
        byte[] xmlBytes;
        String baseName;
        ReportTrust.Guard guard;
        synchronized (LOCK) {
            requireOpen();
            xmlBytes = serializeDesignBytes();
            baseName = currentPath;
            guard = trusted ? null : new ReportTrust.Guard();
            if (guard != null) {
                ReportTrust.require(ReportTrust.parts(currentDesign, body.get("connection") != null), guard, xmlBytes, ReportTrust.companionTexts(currentDesign, baseName));
            }
        }
        SlowWork.takeSlowPlace(null);
        try {
            sendJson(ex, 200, Map.of("ok", true, "lists", ParameterList.choices(Engines.reportEngine, xmlBytes, baseName, params, body.get("connection"), guard)));
        } finally {
            SlowWork.SLOW_WORK.release();
        }
    }

    private static void requireSameDesign(ReportDesignHandle original) {
        if (currentDesign != original) throw new ExpressionService.Conflict("REPORT_CHANGED", "The report changed while reading columns.");
    }

    private static DataSourceHandle sourceOf(Map<String, Object> body) {
        return body.get("dataSource") == null ? null : currentDesign.findDataSource(String.valueOf(body.get("dataSource")));
    }

    /** What decides the columns of a query: its text, its connection, and their scripts and formulas. Read before and after the database, to compare. */
    private static List<String> columnsReadFrom(OdaDataSetHandle query, DataSourceHandle source) {
        List<String> out = new ArrayList<>();
        if (query != null) {
            out.add(query.getQueryText());
            out.add(query.getPropertyBinding("queryText"));
            addLocal(out, query, query.getDefn().getMethods());
        }
        if (source != null) {
            out.add(String.valueOf(source.getID()));
            addLocal(out, source, source.getDefn().getMethods());
            addLocal(out, source, source.getDefn().getProperties());
        }
        return out;
    }

    private static void addLocal(List<String> out, DesignElementHandle h, List<IElementPropertyDefn> properties) {
        for (IElementPropertyDefn p : properties) {
            // A new name or note changes nothing that is read
            if (List.of("name", "displayName", "comments").contains(p.getName())) continue;
            PropertyHandle value = h.getPropertyHandle(p.getName());
            if (value == null || p.getTypeCode() == IPropertyType.STRUCT_TYPE) continue;
            if (value.isLocal()) out.add(p.getName() + "=" + value.getStringValue());
            String formula = h.getPropertyBinding(p.getName());
            if (formula != null) out.add(p.getName() + ":" + formula);
        }
    }

    /** Gives values to the "?" of a query. A query that could not run before may now tell its columns: one undo step for both. */
    private static void connectQuery(HttpExchange ex, long id, Map<String, Object> body) throws Exception {
        // An empty change list retries column discovery without rewriting existing bindings.
        boolean retry = body.get("inputs") instanceof List<?> inputs && inputs.isEmpty() && !body.containsKey("among");
        byte[] xmlBytes = null;
        ReportDesignHandle original;
        String baseName;
        boolean trustedNow;
        List<String> readFrom;
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            OdaDataSetHandle ds = ParameterService.queryOf(findElement(id), id);
            original = currentDesign;
            readFrom = columnsReadFrom(ds, ds.getDataSource());
            baseName = currentPath;
            trustedNow = trusted;
            if (DataService.extractDataSetColumns(ds).isEmpty() && !DataSqlGuard.hasDdlStatements(ds)) xmlBytes = serializeDesignBytes();
        }
        List<Map<String, Object>> columns = List.of();
        String unread = null;
        if (xmlBytes != null) {
            SlowWork.takeSlowPlace(null);
            try {
                ReportDesignHandle copy = Engines.designEngine.newSessionHandle(ULocale.ENGLISH).openDesign(baseName, new ByteArrayInputStream(xmlBytes));
                try {
                    OdaDataSetHandle ds = ParameterService.queryOf(copy.getElementByID(id), id);
                    if (!retry) ParameterService.connect(ds, body);
                    if (ParameterService.missing(ds) == 0) {
                        columns = DataService.columnsOf(Engines.designEngine, copy, ds.getName(), baseName, trustedNow, body.get("connection"));
                    }
                } catch (DataService.Unread e) {
                    unread = e.getMessage();
                } finally {
                    copy.close();
                }
            } finally {
                SlowWork.SLOW_WORK.release();
            }
        }
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            requireSameDesign(original);
            OdaDataSetHandle ds = ParameterService.queryOf(findElement(id), id);
            if (!readFrom.equals(columnsReadFrom(ds, ds.getDataSource()))) {
                throw new ExpressionService.Conflict("NO_INPUT", "The query or its connection changed while its columns were read. Nothing was changed: try again.");
            }
            List<Map<String, Object>> found = columns;
            inTransaction(currentDesign.getCommandStack(), "Connect Query", () -> {
                if (!retry) ParameterService.connect(ds, body);
                if (!found.isEmpty()) DataService.keepColumns(currentDesign, ds, found);
                return null;
            });
            sendChanged(ex, unread == null ? Map.of() : Map.of("columnsError", unread));
        }
    }
}
