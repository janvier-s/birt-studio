package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.ibm.icu.util.ULocale;
import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;

import java.io.*;
import java.util.*;

/** Calls about data sources, data sets, parameters and page variables. */
final class DataRoutes {
    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        if ("GET".equals(method) && "/api/data/drivers".equals(path)) {
            sendJson(ex, 200, DataService.describeDriver(parseQuery(ex.getRequestURI().getRawQuery()).getOrDefault("class", "")));
            return true;
        }
        if ("POST".equals(method) && "/api/data/connection-test".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            String[] login = new String[4];
            String[] names = { "odaDriverClass", "odaURL", "odaUser", "odaPassword" };
            if (body.get("id") == null) {
                for (int i = 0; i < names.length; i++) login[i] = body.get(names[i]) instanceof String text ? text.trim() : null;
                if (body.get("odaPassword") instanceof String password) login[3] = password;
            } else {
                synchronized (LOCK) {
                    requireOpen();
                    if (!(findElement(parseId(String.valueOf(body.get("id")))) instanceof OdaDataSourceHandle source)) {
                        throw new IllegalArgumentException("This element is not a database.");
                    }
                    // The address was written by the author of the file, not by the user
                    if (!trusted) ReportTrust.require(ReportTrust.parts(currentDesign), new ReportTrust.Guard(), serializeDesignBytes());
                    if (DataService.hasPropertyBindings(source)) {
                        sendJson(ex, 200, Map.of("connected", false, "code", "CALCULATED", "detail", ""));
                        return true;
                    }
                    for (int i = 0; i < names.length; i++) login[i] = DataService.safePropStr(source, names[i]);
                }
            }
            sendJson(ex, 200, DataService.testConnection(login[0], login[1], login[2], login[3]));
            return true;
        }
        if ("POST".equals(method) && "/api/data/source".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long createdId = DataService.createDataSource(currentDesign, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("id", createdId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/data/source/") && path.endsWith("/schema")) {
            long id = parseId(path.substring("/api/data/source/".length(), path.length() - "/schema".length()));
            Map<String, Object> body = readJsonBody(ex);
            DatabaseSchemaService.Login login;
            synchronized (LOCK) {
                requireOpen();
                login = DatabaseSchemaService.loginOf(findElement(id), body.get("connection"));
                // The address was written by the author of the file, not by the user
                if (!trusted && !login.chosen()) ReportTrust.require(ReportTrust.parts(currentDesign), new ReportTrust.Guard(), serializeDesignBytes());
            }
            sendJson(ex, 200, DatabaseSchemaService.browse(login, body));
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/data/dataset/") && (path.endsWith("/computed-column") || path.endsWith("/filter"))) {
            boolean column = path.endsWith("/computed-column");
            long id = parseId(path.substring("/api/data/dataset/".length(), path.lastIndexOf('/')));
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                if (!(findElement(id) instanceof DataSetHandle dsh)) throw new IllegalArgumentException("Element #" + id + " is not a DataSet.");
                int index = column ? DatasetRules.changeColumn(dsh, body) : DatasetRules.changeFilter(dsh, body);
                sendJson(ex, 200, Map.of("ok", true, "index", index, "report", ReportSnapshot.buildReportSnapshot()));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/variables".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                PageVariableService.change(currentDesign, body);
                sendJson(ex, 200, Map.of("ok", true, "report", ReportSnapshot.buildReportSnapshot()));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/data/dataset".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            String unread = null;
            ReportDesignHandle original = null;
            if (DataService.needsColumns(body)) {
                byte[] xmlBytes;
                String baseName;
                boolean trustedNow;
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    original = currentDesign;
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
                long createdId = DataService.createDataSet(currentDesign, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                if (unread != null) out.put("columnsError", unread);
                out.put("id", createdId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && "/api/data/parameter".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long createdId = ParameterService.create(currentDesign, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("id", createdId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/data/parameter/")) {
            long id = parseId(path.substring("/api/data/parameter/".length()));
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                ParameterService.update(currentDesign, findElement(id), body);
                sendJson(ex, 200, Map.of("ok", true, "id", id, "report", ReportSnapshot.buildReportSnapshot()));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/data/parameter-choices".equals(path)) {
            sendParameterChoices(ex, readJsonBody(ex));
            return true;
        }
        if (path.startsWith("/api/data/dataset/") && path.endsWith("/inputs") && ("GET".equals(method) || "POST".equals(method))) {
            long id = parseId(path.substring("/api/data/dataset/".length(), path.length() - "/inputs".length()));
            if ("GET".equals(method)) {
                synchronized (LOCK) {
                    requireOpen();
                    sendJson(ex, 200, ParameterService.inputs(ParameterService.queryOf(findElement(id), id)));
                }
                return true;
            }
            connectQuery(ex, id, readJsonBody(ex));
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/data/dataset/") && path.endsWith("/columns")) {
            long id = parseId(path.substring("/api/data/dataset/".length(), path.length() - "/columns".length()));
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                if (!(findElement(id) instanceof DataSetHandle dsh)) {
                    throw new IllegalArgumentException("Element #" + id + " is not a DataSet.");
                }
                DataService.keepColumns(currentDesign, dsh, body.get("columns"));
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/data/dataset/") && path.endsWith("/preview")) {
            String mid = path.substring("/api/data/dataset/".length(), path.length() - "/preview".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            byte[] xmlBytes;
            String baseName;
            String dsName;
            boolean hasDdl;
            List<Map<String, Object>> cachedCols;
            ReportTrust.Guard guard;
            synchronized (LOCK) {
                requireOpen();
                DesignElementHandle h = findElement(id);
                if (!(h instanceof DataSetHandle dsh)) {
                    throw new IllegalArgumentException("Element #" + id + " is not a DataSet.");
                }
                dsName = dsh.getName();
                hasDdl = DataSqlGuard.hasDdlStatements(dsh);
                cachedCols = DataService.extractDataSetColumns(dsh);
                xmlBytes = serializeDesignBytes();
                baseName = currentPath;
                guard = trusted ? null : new ReportTrust.Guard();
                if (guard != null && !"mock".equals(body.get("mode"))) ReportTrust.require(ReportTrust.parts(currentDesign), guard, xmlBytes);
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
            return true;
        }
        return false;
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
            if (guard != null) ReportTrust.require(ReportTrust.parts(currentDesign), guard, xmlBytes);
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

    /** Gives values to the "?" of a query. A query that could not run before may now tell its columns: one undo step for both. */
    private static void connectQuery(HttpExchange ex, long id, Map<String, Object> body) throws Exception {
        // An empty change list retries column discovery without rewriting existing bindings.
        boolean retry = body.get("inputs") instanceof List<?> inputs && inputs.isEmpty() && !body.containsKey("among");
        byte[] xmlBytes = null;
        ReportDesignHandle original;
        String baseName;
        boolean trustedNow;
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            OdaDataSetHandle ds = ParameterService.queryOf(findElement(id), id);
            original = currentDesign;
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
            CommandStack cs = currentDesign.getCommandStack();
            cs.startTrans("Connect Query");
            try {
                if (!retry) ParameterService.connect(ds, body);
                if (!columns.isEmpty()) DataService.keepColumns(currentDesign, ds, columns);
                cs.commit();
            } catch (Exception e) {
                cs.rollback();
                throw e;
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            if (unread != null) out.put("columnsError", unread);
            out.put("report", ReportSnapshot.buildReportSnapshot());
            sendJson(ex, 200, out);
        }
    }
}
