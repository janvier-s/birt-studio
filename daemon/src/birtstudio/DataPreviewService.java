package birtstudio;

import static birtstudio.DataService.*;
import static birtstudio.DataMockGenerator.buildMockPreview;
import com.ibm.icu.util.ULocale;
import org.eclipse.birt.core.data.DataType;
import org.eclipse.birt.core.data.ExpressionUtil;
import org.eclipse.birt.core.data.IColumnBinding;
import org.eclipse.birt.data.engine.api.IPreparedQuery;
import org.eclipse.birt.data.engine.api.IQueryResults;
import org.eclipse.birt.data.engine.api.IResultIterator;
import org.eclipse.birt.data.engine.api.IResultMetaData;
import org.eclipse.birt.data.engine.api.querydefn.Binding;
import org.eclipse.birt.data.engine.api.querydefn.InputParameterBinding;
import org.eclipse.birt.data.engine.api.querydefn.QueryDefinition;
import org.eclipse.birt.data.engine.api.querydefn.ScriptExpression;
import org.eclipse.birt.report.data.adapter.api.DataAdapterUtil;
import org.eclipse.birt.report.data.adapter.api.DataRequestSession;
import org.eclipse.birt.report.data.adapter.api.DataSessionContext;
import org.eclipse.birt.report.data.adapter.api.IModelAdapter;
import org.eclipse.birt.report.model.api.*;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.Callable;

final class DataPreviewService {
    private static final DateTimeFormatter DATE_TIME_FMT = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

    record PreviewResult(int status, Map<String, Object> payload) {}

    @SuppressWarnings("unchecked")
    static PreviewResult previewDataSet(
        IDesignEngine designEngine,
        byte[] designXmlBytes,
        String baseName,
        long dataSetId,
        String dataSetName,
        boolean hasDdl,
        List<Map<String, Object>> cachedColumns,
        Map<String, Object> body,
        ReportTrust.Guard guard
    ) {
        long t0 = System.currentTimeMillis();
        String mode = str(body.get("mode"), "auto").toLowerCase(Locale.ROOT);
        if (!mode.equals("auto") && !mode.equals("live") && !mode.equals("mock")) {
            mode = "auto";
        }
        int maxRows = body.get("maxRows") instanceof Number n ? n.intValue() : 50;
        maxRows = Math.max(1, Math.min(500, maxRows));
        boolean allowDdl = Boolean.TRUE.equals(body.get("allowDdl"));
        Map<String, Object> params = body.get("params") instanceof Map<?, ?> m
            ? (Map<String, Object>) m : Collections.emptyMap();

        List<String> warnings = new ArrayList<>();

        // DDL Safety Guard
        if (hasDdl && (!allowDdl || readsOnly(body))) {
            if ("live".equals(mode) && readsOnly(body)) {
                return new PreviewResult(409, new LinkedHashMap<>(Map.of("ok", false, "code", "READ_ONLY_CONNECTION",
                    "error", "Not run: this query may change the database, and the chosen connection only reads.")));
            }
            if ("live".equals(mode)) {
                Map<String, Object> err = new LinkedHashMap<>();
                err.put("ok", false);
                err.put("error", "DDL/write SQL blocked by DDL Safety Guard. Pass allowDdl=true or switch to mock mode.");
                err.put("code", "DDL_BLOCKED");
                return new PreviewResult(400, err);
            }
            if ("auto".equals(mode)) {
                String reason = "DDL/write SQL blocked by DDL Safety Guard; switched to mock preview.";
                warnings.add(reason);
                return buildMockPreview(dataSetId, dataSetName, cachedColumns, maxRows, t0, reason, warnings);
            }
        }

        if ("mock".equals(mode)) {
            return buildMockPreview(dataSetId, dataSetName, cachedColumns, maxRows, t0, null, warnings);
        }

        // Try live execution via BIRT DataRequestSession
        try {
            int rows = maxRows;
            Callable<PreviewResult> live = () -> runLivePreview(
                designEngine, designXmlBytes, baseName, dataSetId, dataSetName,
                cachedColumns, rows, params, t0, warnings, body, guard != null
            );
            return body.get("expression") == null ? ScriptLimit.run(guard, live) : ComputeRunner.run(guard, live);
        } catch (Exception e) {
            String msg = redactAddress(rootErrorMessage(e));
            if ("live".equals(mode)) {
                Map<String, Object> err = new LinkedHashMap<>();
                err.put("ok", false);
                err.put("error", "Live preview failed: " + msg);
                if (e instanceof ComputeRunner.GaveUp gaveUp) err.put("code", gaveUp.code);
                return new PreviewResult(400, err);
            }
            String reason = "Live preview unavailable (" + msg + "); using mock data.";
            warnings.add(reason);
            return buildMockPreview(dataSetId, dataSetName, cachedColumns, maxRows, t0, reason, warnings);
        }
    }

    private static PreviewResult runLivePreview(
        IDesignEngine designEngine,
        byte[] designXmlBytes,
        String baseName,
        long dataSetId,
        String dataSetName,
        List<Map<String, Object>> cachedColumns,
        int maxRows,
        Map<String, Object> params,
        long t0,
        List<String> warnings,
        Map<String, Object> body,
        boolean untrusted
    ) throws Exception {
        SessionHandle tmpSession = designEngine.newSessionHandle(ULocale.ENGLISH);
        ModuleOption options = ReportResources.options(baseName, untrusted);
        ReportDesignHandle tmpDesign = options != null
            ? tmpSession.openDesign(baseName, new ByteArrayInputStream(designXmlBytes), options)
            : tmpSession.openDesign(baseName, new ByteArrayInputStream(designXmlBytes));
        try {
            Map<String, Object> login = useConnection(tmpDesign, body.get("connection"));
            if (!login.isEmpty()) {
                login.putAll(params == null ? Map.of() : params.entrySet().stream()
                    .filter(e -> !login.containsKey(e.getKey()) && e.getValue() != null)
                    .collect(java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue)));
                params = login;
            }
            if (params != null) ParameterList.answer(tmpDesign, params);
            DataSetHandle dsh = tmpDesign.findDataSet(dataSetName);
            if (dsh == null) {
                throw new IllegalArgumentException("DataSet not found in design: " + dataSetName);
            }

            DataSessionContext dsc = new DataSessionContext(DataSessionContext.MODE_DIRECT_PRESENTATION, tmpDesign);
            if (params != null && !params.isEmpty()) {
                Map<String, Object> appCtx = new HashMap<>();
                if (dsc.getAppContext() != null) {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> existing = (Map<String, Object>) dsc.getAppContext();
                    appCtx.putAll(existing);
                }
                appCtx.putAll(params);
                dsc.setAppContext(appCtx);
            }

            DataRequestSession drs = DataRequestSession.newSession(dsc);
            try {
                IModelAdapter adapter = drs.getModelAdaptor();
                DataSourceHandle src = dsh.getDataSource();
                if (src == null && dsh.getDataSourceName() != null) {
                    src = tmpDesign.findDataSource(dsh.getDataSourceName());
                }
                if (src != null) {
                    drs.defineDataSource(adapter.adaptDataSource(src));
                }
                drs.defineDataSet(adapter.adaptDataSet(dsh));

                QueryDefinition qd = new QueryDefinition(true);
                qd.setDataSetName(dsh.getName());
                qd.setMaxRows(maxRows);

                // Bind input parameters if provided
                if (params != null && !params.isEmpty()) {
                    Iterator<?> pit = dsh.parametersIterator();
                    while (pit != null && pit.hasNext()) {
                        Object pObj = pit.next();
                        if (pObj instanceof DataSetParameterHandle pHandle && pHandle.isInput()) {
                            String pName = pHandle.getName();
                            // A value of the report reaches the query under the name the query gave it
                            String asked = pName != null && !params.containsKey(pName) && pHandle instanceof OdaDataSetParameterHandle linked
                                ? linked.getParamName() : pName;
                            if (pName != null && asked != null && params.containsKey(asked)) {
                                Object val = params.get(asked);
                                String jsLiteral = toJsLiteral(val);
                                qd.addInputParamBinding(
                                    new InputParameterBinding(pName, new ScriptExpression(jsLiteral))
                                );
                            }
                        }
                    }
                }

                String expression = str(body.get("expression"), null);
                if (expression != null) bindExpression(tmpDesign, qd, expression, body);

                IPreparedQuery pq = drs.prepare(qd);
                IQueryResults qr = pq.execute(dsc.getTopScope());
                try {
                    IResultIterator ri = qr.getResultIterator();
                    try {
                        if (expression != null) {
                            Map<String, Object> out = new LinkedHashMap<>();
                            out.put("ok", true);
                            out.put("mode", "live");
                            out.put("rowCount", ri.next() ? 1 : 0);
                            out.put("value", ri.getRowIndex() < 0 ? null : toJsonSafeValue(ri.getValue(VALUE_BINDING)));
                            return new PreviewResult(200, out);
                        }
                        IResultMetaData meta = ri.getResultMetaData();
                        if (meta == null) meta = qr.getResultMetaData();

                        Map<String, String> hintDisplayByName = new HashMap<>();
                        for (Map<String, Object> c : cachedColumns) {
                            String cn = str(c.get("name"), null);
                            String dn = str(c.get("displayName"), null);
                            if (cn != null && dn != null) hintDisplayByName.put(cn, dn);
                        }

                        // BIRT does not say it of the columns added to a query
                        Set<String> computed = computedNames(dsh);
                        List<Map<String, Object>> liveColumns = new ArrayList<>();
                        List<String> colNames = new ArrayList<>();
                        if (meta != null) {
                            int count = meta.getColumnCount();
                            for (int i = 1; i <= count; i++) {
                                String colName = meta.getColumnName(i);
                                if (colName == null || colName.isBlank()) {
                                    colName = meta.getColumnAlias(i);
                                }
                                if (colName == null || colName.isBlank()) {
                                    colName = "col_" + i;
                                }
                                String colType = birtDataTypeName(meta.getColumnType(i));
                                String label = meta.getColumnLabel(i);
                                if (label == null || label.isBlank()) {
                                    label = hintDisplayByName.getOrDefault(colName, colName);
                                }
                                Map<String, Object> cm = new LinkedHashMap<>();
                                cm.put("name", colName);
                                cm.put("dataType", colType);
                                cm.put("displayName", label);
                                cm.put("isComputed", meta.isComputedColumn(i) || computed.contains(colName));
                                cm.put("expression", null);
                                liveColumns.add(cm);
                                colNames.add(colName);
                            }
                        }

                        List<Map<String, Object>> rows = new ArrayList<>();
                        while (rows.size() < maxRows && ri.next()) {
                            Map<String, Object> row = new LinkedHashMap<>();
                            for (String cn : colNames) {
                                Object val = ri.getValue(cn);
                                row.put(cn, toJsonSafeValue(val));
                            }
                            rows.add(row);
                        }

                        long elapsedMs = System.currentTimeMillis() - t0;
                        Map<String, Object> out = new LinkedHashMap<>();
                        out.put("ok", true);
                        out.put("mode", "live");
                        out.put("dataSetId", dataSetId);
                        out.put("dataSetName", dataSetName);
                        out.put("columns", liveColumns);
                        out.put("rows", rows);
                        out.put("rowCount", rows.size());
                        out.put("elapsedMs", elapsedMs);
                        out.put("fallbackReason", null);
                        out.put("warnings", warnings);
                        return new PreviewResult(200, out);
                    } finally {
                        if (ri != null) {
                            try { ri.close(); } catch (Exception ignored) {}
                        }
                    }
                } finally {
                    if (qr != null) {
                        try { qr.close(); } catch (Exception ignored) {}
                    }
                }
            } finally {
                try { drs.shutdown(); } catch (Exception ignored) {}
            }
        } finally {
            try { tmpDesign.close(); } catch (Exception ignored) {}
        }
    }

    private static final String VALUE_BINDING = "__birtStudioValue";

    /** Adds the expression to the query, with the bindings it reads: the others may not work outside their table. */
    private static void bindExpression(
        ReportDesignHandle design, QueryDefinition query, String expression, Map<String, Object> body
    ) throws Exception {
        Long elementId = parseOptionalLong(body.get("elementId"));
        DesignElementHandle element = elementId == null ? null : design.getElementByID(elementId);
        ReportItemHandle item = element == null ? null
            : ExpressionService.scopeOf(element, str(body.get("property"), "")).item();
        Map<String, ComputedColumnHandle> known = item == null ? Map.of() : ExpressionService.bindingsOf(item);
        query.addBinding(new Binding(VALUE_BINDING, new ScriptExpression(expression)));
        Deque<String> toRead = new ArrayDeque<>(List.of(expression));
        Set<String> added = new HashSet<>();
        while (!toRead.isEmpty()) {
            for (Object o : ExpressionUtil.extractColumnExpressions(toRead.pop(), ExpressionUtil.ROW_INDICATOR)) {
                IColumnBinding used = (IColumnBinding) o;
                String name = used.getResultSetColumnName();
                if (used.getOuterLevel() > 0 || !added.add(name)) continue;
                ComputedColumnHandle c = known.get(name);
                if (c == null) {
                    // Inside a data set, `row` reads the columns directly
                    query.addBinding(new Binding(name, new ScriptExpression("dataSetRow[\"" + escapeJsString(name) + "\"]")));
                    continue;
                }
                // An aggregation is computed over the whole preview: its group does not exist here
                Binding binding = new Binding(name, c.getExpression() == null ? null : new ScriptExpression(c.getExpression()));
                if (c.getAggregateFunction() != null) binding.setAggrFunction(DataAdapterUtil.adaptModelAggregationType(c.getAggregateFunction()));
                if (c.getFilterExpression() != null) binding.setFilter(new ScriptExpression(c.getFilterExpression()));
                if (c.getExpression() != null) toRead.push(c.getExpression());
                if (c.getFilterExpression() != null) toRead.push(c.getFilterExpression());
                for (Iterator<?> it = c.argumentsIterator(); it.hasNext();) {
                    if (it.next() instanceof AggregationArgumentHandle arg && arg.getValue() != null) {
                        binding.addArgument(arg.getName(), new ScriptExpression(arg.getValue()));
                        toRead.push(arg.getValue());
                    }
                }
                query.addBinding(binding);
            }
        }
    }

    private static String birtDataTypeName(int code) {
        return switch (code) {
            case DataType.INTEGER_TYPE -> "integer";
            case DataType.DECIMAL_TYPE -> "decimal";
            case DataType.DOUBLE_TYPE -> "float";
            case DataType.BOOLEAN_TYPE -> "boolean";
            case DataType.DATE_TYPE -> "date-time";
            case DataType.SQL_DATE_TYPE -> "date";
            case DataType.SQL_TIME_TYPE -> "time";
            case DataType.BLOB_TYPE, DataType.BINARY_TYPE -> "blob";
            case DataType.JAVA_OBJECT_TYPE -> "javaObject";
            default -> "string";
        };
    }

    /** The browser reads a JSON number as a double, so a value past 2^53 keeps its digits only as a string. */
    private static final long JS_SAFE = 9007199254740991L;

    private static Object toJsonSafeValue(Object val) {
        if (val == null) return null;
        if (val instanceof Boolean || val instanceof Integer || val instanceof Short || val instanceof Byte) {
            return val;
        }
        if (val instanceof Long l) {
            return (l > JS_SAFE || l < -JS_SAFE) ? l.toString() : l;
        }
        if (val instanceof java.math.BigInteger bi) {
            return bi.bitLength() > 52 ? bi.toString() : bi;
        }
        if (val instanceof Double d) {
            return Double.isFinite(d) ? d : null;
        }
        if (val instanceof Float f) {
            return Float.isFinite(f) ? f : null;
        }
        if (val instanceof BigDecimal bd) {
            double asDouble = bd.doubleValue();
            // A decimal that does not fit a double exactly would be rounded in the browser: keep every digit
            return !Double.isFinite(asDouble) || new BigDecimal(asDouble).compareTo(bd) != 0 ? bd.toString() : bd;
        }
        if (val instanceof java.sql.Date sd) {
            return sd.toString();
        }
        if (val instanceof java.sql.Time st) {
            return st.toString();
        }
        if (val instanceof Date d) {
            // The hour the report prints: in UTC, midnight shows as the day before
            return DATE_TIME_FMT.format(Instant.ofEpochMilli(d.getTime()).atZone(ZoneId.systemDefault()));
        }
        if (val instanceof byte[] bytes) {
            return "[binary " + bytes.length + " bytes]";
        }
        return val.toString();
    }

    private static String toJsLiteral(Object val) {
        if (val == null) return "null";
        if (val instanceof Number || val instanceof Boolean) return val.toString();
        return "\"" + escapeJsString(String.valueOf(val)) + "\"";
    }

    private static String rootErrorMessage(Throwable t) {
        Throwable cur = t;
        String lastMsg = t.getMessage();
        while (cur.getCause() != null && cur.getCause() != cur) {
            cur = cur.getCause();
            if (cur.getMessage() != null && !cur.getMessage().isBlank()) {
                lastMsg = cur.getMessage();
            }
        }
        return (lastMsg != null && !lastMsg.isBlank()) ? lastMsg : t.getClass().getSimpleName();
    }
}
