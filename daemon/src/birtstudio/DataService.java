package birtstudio;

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
import org.eclipse.birt.report.model.api.elements.structures.*;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.Callable;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class DataService {
    private static final Pattern DDL_PATTERN = Pattern.compile(
        // The words of the AI permissions (server/ai-permissions.mjs)
        "\\b(INSERT|UPDATE|DELETE|MERGE|UPSERT|INTO|DROP|CREATE|ALTER|TRUNCATE|CALL|EXEC|EXECUTE|GRANT|REVOKE|DENY|LOCK|BACKUP|RESTORE"
            + "|SHUTDOWN|KILL|DBCC|BULK|RECONFIGURE|OPENROWSET|OPENQUERY|OPENDATASOURCE|WAITFOR|HANDLER|DECLARE|BEGIN|COMMIT|ROLLBACK)\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final DateTimeFormatter DATE_TIME_FMT = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

    private DataService() {}

    record PreviewResult(int status, Map<String, Object> payload) {}
    record BindResult(String bindingName, Long dataItemId, Long headerLabelId) {}

    static boolean hasDdlStatements(String queryText) {
        return queryText != null && !queryText.isBlank() && DDL_PATTERN.matcher(queryText).find();
    }

    static boolean hasDdlStatements(DataSetHandle dsh) {
        // They run the queries of others
        if (dsh instanceof JointDataSetHandle || dsh instanceof DerivedDataSetHandle) {
            return !writingQueries((ReportDesignHandle) dsh.getModuleHandle()).isEmpty();
        }
        return writingQuery(dsh) != null;
    }

    /** The query, or the code that makes it, when it may change the database. Null when it only reads. */
    private static String writingQuery(DataSetHandle dsh) {
        if (!(dsh instanceof OdaDataSetHandle odsh)) return null;
        String script = odsh.getBeforeOpen();
        for (String text : new String[] {odsh.getQueryText(), odsh.getPropertyBinding("queryText"), script != null && script.contains("queryText") ? script : null}) {
            if (hasDdlStatements(text)) return text;
        }
        return null;
    }

    /** What a render would run and that may change the database: {name, source, text}. */
    static List<Map<String, Object>> writingQueries(ReportDesignHandle design) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : design.getAllDataSets()) {
            if (!(o instanceof DataSetHandle dsh)) continue;
            String text = writingQuery(dsh);
            if (text != null) out.add(Map.of("name", String.valueOf(dsh.getName()), "source", str(dsh.getDataSourceName(), ""), "text", text));
        }
        for (String name : List.of("initialize", "beforeFactory")) {
            String script = design.getStringProperty(name);
            if (script != null && script.contains("queryText") && hasDdlStatements(script)) out.add(Map.of("name", name, "source", "", "text", script));
        }
        return out;
    }

    static final String JDBC = "org.eclipse.birt.report.data.oda.jdbc";
    private static final Pattern BOUND_TO = Pattern.compile("\\s*params\\[\\s*[\"']([^\"']+)[\"']\\s*\\](?:\\.value)?\\s*;?\\s*");

    static boolean readsOnly(Map<String, Object> body) {
        return body.get("connection") instanceof Map<?, ?> c && Boolean.TRUE.equals(c.get("readOnly"));
    }

    /**
     * Gives a copy of the report the database the user chose instead of its own address: every JDBC source, whether its
     * address is written or bound to a parameter, as Axelor does. Returns the values of these parameters, which the
     * scripts and the check of required parameters still read. `design` is a copy: nothing of it is ever saved.
     */
    static Map<String, Object> useConnection(ReportDesignHandle design, Object chosen) throws Exception {
        Map<String, Object> values = new LinkedHashMap<>();
        if (!(chosen instanceof Map<?, ?> c)) return values;
        String url = String.valueOf(c.get("url"));
        if (Boolean.TRUE.equals(c.get("readOnly"))) url = readOnlyAddress(url);
        Map<String, String> login = new LinkedHashMap<>();
        login.put("odaDriverClass", String.valueOf(c.get("driver")));
        login.put("odaURL", url);
        login.put("odaUser", String.valueOf(c.get("user")));
        login.put("odaPassword", String.valueOf(c.get("password")));
        for (Object source : design.getAllDataSources()) {
            if (!(source instanceof OdaDataSourceHandle oda) || !JDBC.equals(oda.getExtensionID())) continue;
            for (Map.Entry<String, String> e : login.entrySet()) {
                String formula = oda.getPropertyBinding(e.getKey());
                Matcher parameter = BOUND_TO.matcher(formula == null ? "" : formula);
                if (parameter.matches()) values.put(parameter.group(1), e.getValue());
                if (formula != null) oda.setPropertyBinding(e.getKey(), (String) null);
                oda.setProperty(e.getKey(), e.getValue());
            }
        }
        return values;
    }

    /** PostgreSQL then refuses every change itself, whatever the SQL or its functions do */
    static String readOnlyAddress(String url) {
        if (!url.startsWith("jdbc:postgresql:")) return url;
        String option = "-c%20default_transaction_read_only=on";
        Matcher m = Pattern.compile("([?&]options=)([^&]*)").matcher(url);
        if (m.find()) return m.replaceFirst(Matcher.quoteReplacement(m.group(1) + m.group(2) + "%20" + option));
        return url + (url.contains("?") ? "&" : "?") + "options=" + option;
    }

    static boolean hasPropertyBindings(DesignElementHandle h) {
        try {
            List<?> pbs = h.getPropertyBindings();
            if (pbs != null && !pbs.isEmpty()) return true;
        } catch (Exception ignored) {}
        try {
            List<?> propList = h.getListProperty("propertyBindings");
            if (propList != null && !propList.isEmpty()) return true;
        } catch (Exception ignored) {}
        return false;
    }

    static String safePropStr(DesignElementHandle h, String propName) {
        try {
            return h.getStringProperty(propName);
        } catch (Exception ignored) {
            return null;
        }
    }

    static List<Map<String, Object>> extractDataSetColumns(DataSetHandle dsh) {
        Map<String, String> displayHints = new LinkedHashMap<>();
        try {
            Iterator<?> hit = dsh.columnHintsIterator();
            while (hit != null && hit.hasNext()) {
                Object obj = hit.next();
                if (obj instanceof ColumnHintHandle ch) {
                    String colName = ch.getColumnName();
                    String disp = ch.getDisplayName();
                    String alias = ch.getAlias();
                    if (colName != null && disp != null && !disp.isBlank()) {
                        displayHints.put(colName, disp);
                    }
                    if (alias != null && !alias.isBlank() && disp != null && !disp.isBlank()) {
                        displayHints.put(alias, disp);
                    }
                }
            }
        } catch (Exception ignored) {}

        Map<String, Map<String, Object>> byName = new LinkedHashMap<>();

        // 1. cachedMetaData.resultSet
        try {
            CachedMetaDataHandle cmd = dsh.getCachedMetaDataHandle();
            if (cmd != null) {
                MemberHandle rs = cmd.getResultSet();
                if (rs != null) {
                    Iterator<?> it = rs.iterator();
                    while (it != null && it.hasNext()) {
                        addResultSetCol(byName, it.next(), displayHints);
                    }
                }
            }
        } catch (Exception ignored) {}

        // 2. resultSet
        try {
            Iterator<?> it = dsh.resultSetIterator();
            while (it != null && it.hasNext()) {
                addResultSetCol(byName, it.next(), displayHints);
            }
        } catch (Exception ignored) {}

        // 3. resultSetHints
        try {
            Iterator<?> it = dsh.resultSetHintsIterator();
            while (it != null && it.hasNext()) {
                addResultSetCol(byName, it.next(), displayHints);
            }
        } catch (Exception ignored) {}

        // 4. computedColumns
        try {
            Iterator<?> it = dsh.computedColumnsIterator();
            while (it != null && it.hasNext()) {
                Object obj = it.next();
                if (obj instanceof ComputedColumnHandle cch) {
                    String name = cch.getName();
                    if (name == null || name.isBlank()) continue;
                    // Eclipse also lists it with the columns of the query: it stays a computed one
                    Map<String, Object> col = new LinkedHashMap<>();
                    col.put("name", name);
                    col.put("dataType", normalizeDataType(cch.getDataType()));
                    String disp = displayHints.get(name);
                    if (disp == null || disp.isBlank()) disp = cch.getDisplayName();
                    col.put("displayName", (disp != null && !disp.isBlank()) ? disp : name);
                    col.put("isComputed", true);
                    col.put("expression", cch.getExpression());
                    byName.put(name, col);
                }
            }
        } catch (Exception ignored) {}

        return new ArrayList<>(byName.values());
    }

    private static Set<String> computedNames(DataSetHandle dsh) {
        Set<String> names = new HashSet<>();
        for (Iterator<?> it = dsh.computedColumnsIterator(); it != null && it.hasNext();) {
            if (it.next() instanceof ComputedColumnHandle c && c.getName() != null) names.add(c.getName());
        }
        return names;
    }

    private static void addResultSetCol(
        Map<String, Map<String, Object>> byName,
        Object item,
        Map<String, String> displayHints
    ) {
        if (!(item instanceof ResultSetColumnHandle rsc)) return;
        String name = rsc.getColumnName();
        if (name == null || name.isBlank()) return;
        if (byName.containsKey(name)) return;
        Map<String, Object> col = new LinkedHashMap<>();
        col.put("name", name);
        col.put("dataType", normalizeDataType(rsc.getDataType()));
        String disp = displayHints.get(name);
        col.put("displayName", (disp != null && !disp.isBlank()) ? disp : name);
        col.put("isComputed", false);
        col.put("expression", null);
        byName.put(name, col);
    }

    static void serializeTableMetadata(ListingHandle th, Map<String, Object> node) {
        // boundDataColumns
        List<Map<String, Object>> bindings = new ArrayList<>();
        try {
            Iterator<?> bit = th.columnBindingsIterator();
            while (bit != null && bit.hasNext()) {
                Object obj = bit.next();
                if (obj instanceof ComputedColumnHandle cch) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("name", cch.getName());
                    m.put("displayName", cch.getDisplayName());
                    m.put("dataType", cch.getDataType());
                    String expr = cch.getExpression();
                    String field = "expression";
                    if (expr == null) {
                        Iterator<?> ait = cch.argumentsIterator();
                        while (ait != null && ait.hasNext()) {
                            Object aObj = ait.next();
                            if (aObj instanceof AggregationArgumentHandle aah
                                && "Expression".equalsIgnoreCase(aah.getName())) {
                                expr = aah.getValue();
                                field = "arguments." + aah.getName();
                                break;
                            }
                        }
                    }
                    m.put("expression", expr);
                    m.put("expressionField", field);
                    m.put("aggregateFunction", cch.getAggregateFunction());
                    m.put("aggregateOn", cch.getAggregateOn());
                    m.put("filterExpr", cch.getFilterExpression());
                    m.put("separator", Calculations.separator(cch));
                    m.put("ascending", Calculations.ascending(cch));
                    bindings.add(m);
                }
            }
        } catch (Exception ignored) {}
        node.put("boundDataColumns", bindings);

        // tableGroups
        List<Map<String, Object>> groups = new ArrayList<>();
        try {
            SlotHandle gSlot = th.getGroups();
            if (gSlot != null) {
                for (DesignElementHandle g : gSlot.getContents()) {
                    if (g instanceof GroupHandle tgh) {
                        Map<String, Object> gm = new LinkedHashMap<>();
                        gm.put("id", tgh.getID());
                        gm.put("name", tgh.getName());
                        gm.put("keyExpr", tgh.getKeyExpr());
                        gm.put("sortDirection", tgh.getSortDirection());
                        gm.put("pageBreakBefore", tgh.getPageBreakBefore());
                        gm.put("pageBreakAfter", tgh.getPageBreakAfter());
                        gm.put("repeatHeader", tgh.repeatHeader());
                        gm.put("hasHeader", tgh.getHeader() != null && tgh.getHeader().getCount() > 0);
                        gm.put("hasFooter", tgh.getFooter() != null && tgh.getFooter().getCount() > 0);
                        groups.add(gm);
                    }
                }
            }
        } catch (Exception ignored) {}
        node.put("tableGroups", groups);

        // sortKeys
        List<Map<String, Object>> sorts = new ArrayList<>();
        try {
            Iterator<?> sit = th.sortsIterator();
            while (sit != null && sit.hasNext()) {
                Object obj = sit.next();
                if (obj instanceof SortKeyHandle sk) {
                    Map<String, Object> sm = new LinkedHashMap<>();
                    sm.put("key", sk.getKey());
                    sm.put("direction", sk.getDirection());
                    sorts.add(sm);
                }
            }
        } catch (Exception ignored) {}
        node.put("sortKeys", sorts);

        // filterConds
        List<Map<String, Object>> filters = new ArrayList<>();
        try {
            Iterator<FilterConditionHandle> fit = th.filtersIterator();
            while (fit != null && fit.hasNext()) {
                FilterConditionHandle fc = fit.next();
                Map<String, Object> fm = new LinkedHashMap<>();
                fm.put("expr", fc.getExpr());
                fm.put("operator", fc.getOperator());
                fm.put("value1", fc.getValue1());
                fm.put("value2", fc.getValue2());
                filters.add(fm);
            }
        } catch (Exception ignored) {}
        node.put("filterConds", filters);
    }

    static long createDataSource(ReportDesignHandle design, Map<String, Object> body) throws Exception {
        String kind = str(body.get("kind"), "jdbc").toLowerCase(Locale.ROOT);
        String name = str(body.get("name"), "");
        if (name.isBlank()) {
            throw new IllegalArgumentException("DataSource name is required.");
        }

        ElementFactory factory = design.getElementFactory();
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Create Data Source");
        try {
            DataSourceHandle created;
            if ("script".equals(kind)) {
                created = factory.newScriptDataSource(name);
            } else {
                String extId = switch (kind) {
                    case "jdbc" -> "org.eclipse.birt.report.data.oda.jdbc";
                    case "flatfile" -> "org.eclipse.datatools.connectivity.oda.flatfile";
                    case "xml" -> "org.eclipse.datatools.enablement.oda.xml";
                    default -> throw new IllegalArgumentException("Unsupported DataSource kind: " + kind);
                };
                OdaDataSourceHandle oda = factory.newOdaDataSource(name, extId);
                if (oda == null) {
                    oda = factory.newOdaDataSource(name);
                    oda.getElement().setProperty(OdaDataSourceHandle.EXTENSION_ID_PROP, extId);
                }
                if ("jdbc".equals(kind)) {
                    setOdaPropertySafe(oda, "odaDriverClass", str(body.get("odaDriverClass"), null));
                    setOdaPropertySafe(oda, "odaURL", str(body.get("odaURL"), null));
                    setOdaPropertySafe(oda, "odaUser", str(body.get("odaUser"), null));
                    setOdaPropertySafe(oda, "odaPassword", str(body.get("odaPassword"), null));
                } else if ("flatfile".equals(kind)) {
                    setOdaPropertySafe(oda, "HOME", str(body.get("homeFolder"), null));
                } else if ("xml".equals(kind)) {
                    String xmlPath = str(body.get("xmlFile"), null);
                    if (xmlPath == null || xmlPath.isBlank()) {
                        xmlPath = str(body.get("fileList"), null);
                    }
                    setOdaPropertySafe(oda, "FILELIST", xmlPath);
                }
                created = oda;
            }
            design.getDataSources().add(created);
            cs.commit();
            return created.getID();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static void setOdaPropertySafe(OdaDataSourceHandle ds, String propName, String value) throws Exception {
        if (value == null || value.isBlank()) return;
        if (ds.getPropertyDefn(propName) != null) {
            ds.setProperty(propName, value);
        } else {
            ds.setPrivateDriverProperty(propName, value);
        }
    }

    static long createDataSet(ReportDesignHandle design, Map<String, Object> body) throws Exception {
        String kind = str(body.get("kind"), "oda").toLowerCase(Locale.ROOT);
        String name = str(body.get("name"), "");
        if (name.isBlank()) {
            throw new IllegalArgumentException("DataSet name is required.");
        }
        String dataSourceName = str(body.get("dataSource"), null);
        String queryText = str(body.get("queryText"), null);
        String explicitExtId = str(body.get("extensionId"), null);
        String openScript = str(body.get("openScript"), null);
        String fetchScript = str(body.get("fetchScript"), null);
        List<?> rawCols = body.get("columns") instanceof List<?> l ? l : Collections.emptyList();

        ElementFactory factory = design.getElementFactory();
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Create Data Set");
        try {
            DataSetHandle created;
            if ("script".equals(kind)) {
                ScriptDataSetHandle sds = factory.newScriptDataSet(name);
                if (dataSourceName != null && !dataSourceName.isBlank()) {
                    sds.setDataSource(dataSourceName);
                }
                if (openScript != null && !openScript.isBlank()) {
                    sds.setOpen(openScript);
                }
                if (fetchScript != null && !fetchScript.isBlank()) {
                    sds.setFetch(fetchScript);
                }
                created = sds;
            } else if ("oda".equals(kind)) {
                String extId = explicitExtId;
                if (extId == null || extId.isBlank()) {
                    extId = inferOdaDataSetExtensionId(design, dataSourceName);
                }
                OdaDataSetHandle ods = factory.newOdaDataSet(name, extId);
                if (ods == null) {
                    ods = factory.newOdaDataSet(name);
                    ods.getElement().setProperty(OdaDataSetHandle.EXTENSION_ID_PROP, extId);
                }
                if (dataSourceName != null && !dataSourceName.isBlank()) {
                    ods.setDataSource(dataSourceName);
                }
                if (queryText != null) {
                    ods.setQueryText(queryText);
                }
                created = ods;
            } else {
                throw new IllegalArgumentException("Unsupported DataSet kind: " + kind);
            }

            design.getDataSets().add(created);
            if (!rawCols.isEmpty()) populateDataSetColumns(created, rawCols);
            cs.commit();
            return created.getID();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static String inferOdaDataSetExtensionId(ReportDesignHandle design, String dataSourceName) {
        if (dataSourceName != null && !dataSourceName.isBlank()) {
            DataSourceHandle dsrc = design.findDataSource(dataSourceName);
            if (dsrc instanceof OdaDataSourceHandle odsrc) {
                String dsExt = odsrc.getExtensionID();
                if ("org.eclipse.datatools.connectivity.oda.flatfile".equals(dsExt)) {
                    return "org.eclipse.datatools.connectivity.oda.flatfile.dataSet";
                }
                if ("org.eclipse.datatools.enablement.oda.xml".equals(dsExt)) {
                    return "org.eclipse.datatools.enablement.oda.xml.dataSet";
                }
            }
        }
        return "org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet";
    }

    private static void populateDataSetColumns(DataSetHandle dsh, List<?> rawCols) throws Exception {
        CachedMetaData cmd = StructureFactory.createCachedMetaData();
        CachedMetaDataHandle cmdh = dsh.setCachedMetaData(cmd);
        MemberHandle cachedRs = cmdh.getResultSet();
        // An SQL data set learns its columns from the query: as in Eclipse, only what was read is kept
        PropertyHandle hintsProp = dsh instanceof OdaDataSetHandle ? null : dsh.getPropertyHandle(DataSetHandle.RESULT_SET_HINTS_PROP);

        int pos = 1;
        for (Object item : rawCols) {
            if (!(item instanceof Map<?, ?> m)) continue;
            String colName = str(m.get("name"), "");
            if (colName.isBlank()) continue;
            String colType = normalizeDataType(str(m.get("dataType"), "string"));

            ResultSetColumn c1 = StructureFactory.createResultSetColumn();
            c1.setPosition(pos);
            c1.setColumnName(colName);
            c1.setDataType(colType);
            cachedRs.addItem(c1);

            if (hintsProp != null) {
                ResultSetColumn c2 = StructureFactory.createResultSetColumn();
                c2.setPosition(pos);
                c2.setColumnName(colName);
                c2.setDataType(colType);
                hintsProp.addItem(c2);
            }
            pos++;
        }
    }

    /** The query could not run: the data set can still be created, without its columns. */
    static final class Unread extends Exception {
        Unread(String message) {
            super(message);
        }
    }

    static boolean needsColumns(Map<String, Object> body) {
        return "oda".equalsIgnoreCase(str(body.get("kind"), "oda"))
            && !str(body.get("queryText"), "").isBlank()
            // It cannot run before its "?" have a value: connecting them reads the columns
            && ParameterService.marks(str(body.get("queryText"), "")) == 0
            && !(body.get("columns") instanceof List<?> l && !l.isEmpty());
    }

    /** The columns the query gives, tried on a copy of the report. */
    static List<Map<String, Object>> readColumns(
        IDesignEngine designEngine, byte[] designXmlBytes, String baseName, boolean trusted, Map<String, Object> body
    ) throws Exception {
        if (hasDdlStatements(str(body.get("queryText"), null))) throw new Unread("This query changes the database: it was not run.");
        ReportDesignHandle copy = designEngine.newSessionHandle(ULocale.ENGLISH)
            .openDesign(baseName, new ByteArrayInputStream(designXmlBytes));
        try {
            // BIRT changes a name that is taken
            return columnsOf(designEngine, copy, copy.getElementByID(createDataSet(copy, body)).getName(), baseName, trusted, body.get("connection"));
        } finally {
            copy.close();
        }
    }

    /** The columns of one data set of a copy of the report, asked to its database. */
    static List<Map<String, Object>> columnsOf(
        IDesignEngine designEngine, ReportDesignHandle copy, String name, String baseName, boolean trusted, Object connection
    ) throws Exception {
        java.io.ByteArrayOutputStream xmlOut = new java.io.ByteArrayOutputStream();
        copy.serialize(xmlOut);
        byte[] xml = xmlOut.toByteArray();
        // Reading the columns runs the query. An untrusted report must ask the same question the preview asks,
        // so a risky database is not reached only to read columns. A refusal leaves the columns unread.
        ReportTrust.Guard guard = trusted ? null : new ReportTrust.Guard();
        try {
            if (guard != null) ReportTrust.require(ReportTrust.parts(copy), guard, xml);
            PreviewResult result = previewDataSet(designEngine, xml, baseName, 0, name,
                false, List.of(), connection == null ? Map.of("mode", "live", "maxRows", 1)
                    : Map.of("mode", "live", "maxRows", 1, "connection", connection), guard);
            if (guard != null) ReportTrust.require(List.of(), guard, xml);
            if (result.status() != 200) throw new Unread(String.valueOf(result.payload().get("error")));
            List<Map<String, Object>> columns = new ArrayList<>();
            for (Object c : (List<?>) result.payload().get("columns")) {
                @SuppressWarnings("unchecked") Map<String, Object> column = (Map<String, Object>) c;
                columns.add(column);
            }
            return columns;
        } catch (References.Question q) {
            throw new Unread(q.getMessage());
        }
    }

    /** Replaces the known columns by those a preview read. Titles, aliases and computed columns stay. */
    static void keepColumns(ReportDesignHandle design, DataSetHandle dsh, Object columns) throws Exception {
        List<Map<String, Object>> read = new ArrayList<>();
        Set<String> names = new HashSet<>();
        Set<String> computed = computedNames(dsh);
        Map<String, Object> known = new HashMap<>();
        for (Map<String, Object> c : extractDataSetColumns(dsh)) known.put(str(c.get("name"), ""), c.get("dataType"));
        if (columns instanceof List<?> l) {
            for (Object o : l) {
                if (!(o instanceof Map<?, ?> c) || Boolean.TRUE.equals(c.get("isComputed"))) continue;
                String name = str(c.get("name"), "");
                if (computed.contains(name)) continue;
                String type = str(c.get("dataType"), "string");
                // A driver reads a small DECIMAL as a float: the exact type of the report is not lost for that
                if ("float".equals(normalizeDataType(type)) && "decimal".equals(known.get(name))) type = "decimal";
                read.add(Map.of("name", name, "dataType", type));
                names.add(name);
            }
        }
        if (read.isEmpty()) throw new IllegalArgumentException("No column to keep.");
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Keep columns");
        try {
            for (String prop : List.of(DataSetHandle.RESULT_SET_PROP, DataSetHandle.RESULT_SET_HINTS_PROP)) {
                PropertyHandle list = dsh.getPropertyHandle(prop);
                if (list == null || list.getListValue() == null) continue;
                for (int i = list.getListValue().size() - 1; i >= 0; i--) {
                    if (list.getAt(i) instanceof ResultSetColumnHandle c && !names.contains(c.getColumnName())) list.removeItem(i);
                }
            }
            populateDataSetColumns(dsh, read);
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    /** The values a parameter with a fixed list accepts. */
    static List<Map<String, Object>> choicesOf(ScalarParameterHandle param) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Iterator<?> it = param.choiceIterator(); it != null && it.hasNext();) {
            if (!(it.next() instanceof SelectionChoiceHandle choice) || choice.getValue() == null) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("value", choice.getValue());
            m.put("label", choice.getLabel() == null ? choice.getValue() : choice.getLabel());
            out.add(m);
        }
        return out;
    }

    /** Is the program that talks to this kind of database installed? */
    static Map<String, Object> describeDriver(String className) {
        boolean installed;
        try {
            Class.forName(className, false, DataService.class.getClassLoader());
            installed = true;
        } catch (ClassNotFoundException | LinkageError e) {
            installed = false;
        }
        return Map.of("installed", installed, "folder", System.getProperty("birt.drivers.dir", "drivers"));
    }

    private static final int CONNECT_SECONDS = 10;

    /** Opens a connection to a database and closes it at once: nothing is read, nothing is written. */
    static Map<String, Object> testConnection(String driverClass, String url, String user, String password) {
        return ask(driverClass, url, user, password, CONNECT_SECONDS, CONNECT_SECONDS, connection -> {
            var about = connection.getMetaData();
            return Map.of("connected", true,
                "database", (about.getDatabaseProductName() + " " + about.getDatabaseProductVersion()).lines().findFirst().orElse("").trim());
        });
    }

    interface Reading {
        Map<String, Object> read(java.sql.Connection connection) throws java.sql.SQLException;
    }

    /** What `reading` answers, or the problem met: {connected: false, code, detail}. `seconds` counts from the start. */
    static Map<String, Object> ask(
        String driverClass, String url, String user, String password, int connectSeconds, int seconds, Reading reading
    ) {
        if (driverClass == null || driverClass.isBlank() || url == null || url.isBlank()) return connectionProblem("INCOMPLETE", "");
        java.sql.Driver driver;
        try {
            Class<?> type = Class.forName(driverClass, false, DataService.class.getClassLoader());
            if (!java.sql.Driver.class.isAssignableFrom(type)) return connectionProblem("NO_DRIVER", driverClass);
            driver = (java.sql.Driver) type.getDeclaredConstructor().newInstance();
        } catch (ReflectiveOperationException | LinkageError e) {
            return connectionProblem("NO_DRIVER", driverClass);
        }
        Properties login = new Properties();
        if (user != null && !user.isBlank()) login.setProperty("user", user);
        if (password != null && !password.isEmpty()) login.setProperty("password", password);
        // Some drivers wait for minutes: the answer does not, and a connection that comes too late is closed
        var opened = new java.util.concurrent.CompletableFuture<Object>();
        var answer = new java.util.concurrent.CompletableFuture<Map<String, Object>>();
        Thread thread = new Thread(() -> {
            try (java.sql.Connection connection = driver.connect(url, login)) {
                if (connection == null) {
                    answer.complete(connectionProblem("BAD_ADDRESS", ""));
                    return;
                }
                opened.complete(true);
                if (!answer.isDone()) answer.complete(reading.read(connection));
            } catch (Throwable e) {
                String state = e instanceof java.sql.SQLException sql && sql.getSQLState() != null ? sql.getSQLState() : "";
                String code = state.startsWith("28") || "08004".equals(state) ? "LOGIN"
                    : state.startsWith("3D") ? "NO_DATABASE"
                    : state.startsWith("08") ? "UNREACHABLE" : "FAILED";
                answer.complete(connectionProblem(code, e.getMessage() == null ? e.toString() : e.getMessage()));
            }
        }, "database-question");
        thread.setDaemon(true);
        thread.start();
        long end = System.nanoTime() + seconds * 1_000_000_000L;
        try {
            java.util.concurrent.CompletableFuture.anyOf(opened, answer).get(connectSeconds, java.util.concurrent.TimeUnit.SECONDS);
            return answer.get(Math.max(0, end - System.nanoTime()), java.util.concurrent.TimeUnit.NANOSECONDS);
        } catch (java.util.concurrent.TimeoutException e) {
            Map<String, Object> late = connectionProblem("TIMEOUT", "");
            answer.complete(late);
            thread.interrupt();
            return late;
        } catch (InterruptedException | java.util.concurrent.ExecutionException e) {
            return connectionProblem("FAILED", String.valueOf(e.getMessage()));
        }
    }

    private static Map<String, Object> connectionProblem(String code, String detail) {
        return Map.of("connected", false, "code", code, "detail", detail);
    }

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
        if (hasDdl && !allowDdl) {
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
                cachedColumns, rows, params, t0, warnings, body
            );
            return body.get("expression") == null ? ScriptLimit.run(guard, live) : ComputeRunner.run(guard, live);
        } catch (Exception e) {
            String msg = rootErrorMessage(e);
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
        Map<String, Object> body
    ) throws Exception {
        SessionHandle tmpSession = designEngine.newSessionHandle(ULocale.ENGLISH);
        ReportDesignHandle tmpDesign = tmpSession.openDesign(baseName, new ByteArrayInputStream(designXmlBytes));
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

    private static PreviewResult buildMockPreview(
        long dataSetId,
        String dataSetName,
        List<Map<String, Object>> cachedColumns,
        int maxRows,
        long t0,
        String fallbackReason,
        List<String> warnings
    ) {
        // Without known columns there is nothing to make up: the page says so
        List<Map<String, Object>> cols = cachedColumns == null ? List.of() : cachedColumns;
        int count = cols.isEmpty() ? 0 : Math.min(maxRows, 15);
        List<Map<String, Object>> rows = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (Map<String, Object> c : cols) {
                String colName = str(c.get("name"), "col");
                String dataType = normalizeDataType(str(c.get("dataType"), "string"));
                row.put(colName, generateMockValue(colName, dataType, i));
            }
            rows.add(row);
        }

        long elapsedMs = System.currentTimeMillis() - t0;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("mode", "mock");
        out.put("dataSetId", dataSetId);
        out.put("dataSetName", dataSetName);
        out.put("columns", cols);
        out.put("rows", rows);
        out.put("rowCount", rows.size());
        out.put("elapsedMs", elapsedMs);
        out.put("fallbackReason", fallbackReason);
        out.put("warnings", warnings);
        return new PreviewResult(200, out);
    }

    private static Object generateMockValue(String colName, String dataType, int i) {
        return switch (dataType) {
            case "integer" -> 1001 + i;
            case "decimal", "float" -> Math.round(125.50 * (i + 1) * 100.0) / 100.0;
            case "boolean" -> (i % 2 == 0);
            case "date" -> String.format("2026-01-%02d", (i % 28) + 1);
            case "date-time" -> String.format("2026-01-%02dT09:%02d:00Z", (i % 28) + 1, (i * 5) % 60);
            case "time" -> String.format("09:%02d:00", (i * 5) % 60);
            default -> generateSmartMockString(colName, i);
        };
    }

    private static final List<String> SAMPLE_LINES = List.of("Classic Cars", "Motorcycles", "Planes", "Ships", "Trains");
    private static final List<String> SAMPLE_COUNTRIES = List.of("USA", "France", "Germany", "Japan", "UK");
    private static final List<String> SAMPLE_CITIES = List.of("San Francisco", "Paris", "Berlin", "Tokyo", "London");
    private static final List<String> SAMPLE_STATUSES = List.of("Active", "Pending", "Completed");

    private static String generateSmartMockString(String colName, int i) {
        String lower = colName.toLowerCase(Locale.ROOT);
        if (lower.contains("email")) return "user" + (i + 1) + "@example.com";
        if (lower.contains("invoice") || lower.contains("inv")) return String.format("INV-2026-%03d", i + 1);
        if (lower.contains("order")) return String.format("ORD-2026-%03d", i + 1);
        if (lower.contains("customer") || lower.contains("client")) return "Customer " + (i + 1);
        if (lower.contains("productline") || lower.contains("category")) return SAMPLE_LINES.get(i % SAMPLE_LINES.size());
        if (lower.contains("product") || lower.contains("item")) return "Product " + (i + 1);
        if (lower.contains("country")) return SAMPLE_COUNTRIES.get(i % SAMPLE_COUNTRIES.size());
        if (lower.contains("city")) return SAMPLE_CITIES.get(i % SAMPLE_CITIES.size());
        if (lower.contains("status") || lower.contains("state")) return SAMPLE_STATUSES.get(i % SAMPLE_STATUSES.size());
        if (lower.contains("code") || lower.contains("sku")) return String.format("CODE-%04d", 100 + i);
        return colName + " " + (i + 1);
    }

    static BindResult bindTableColumn(ReportDesignHandle design, long id, Map<String, Object> body) throws Exception {
        Long targetCellId = parseOptionalLong(body.get("targetCellId"));
        Long targetParentId = parseOptionalLong(body.get("targetParentId"));
        ListingHandle table = findEnclosingTable(design, id, targetCellId);

        String columnName = str(body.get("columnName"), "").trim();
        String bindingName = str(body.get("bindingName"), "").trim();
        if (bindingName.isBlank()) bindingName = columnName;
        if (bindingName.isBlank()) {
            throw new IllegalArgumentException("columnName or bindingName is required.");
        }

        String displayName = str(body.get("displayName"), null);
        if (displayName != null && displayName.isBlank()) displayName = null;
        String dataType = str(body.get("dataType"), null);
        if (dataType != null && !dataType.isBlank()) {
            dataType = normalizeDataType(dataType);
        } else {
            dataType = null;
        }
        String expression = str(body.get("expression"), null);
        boolean dropped = expression == null || expression.isBlank();
        if (dropped) {
            String refCol = !columnName.isBlank() ? columnName : bindingName;
            expression = "dataSetRow[\"" + escapeJsString(refCol) + "\"]";
        }
        String aggregateFunction = str(body.get("aggregateFunction"), null);
        if (aggregateFunction != null && aggregateFunction.isBlank()) aggregateFunction = null;
        // The usual name of the average, which BIRT does not know
        if ("AVG".equalsIgnoreCase(aggregateFunction)) aggregateFunction = "AVE";
        String aggregateOn = str(body.get("aggregateOn"), null);
        if (aggregateOn != null && aggregateOn.isBlank()) aggregateOn = null;
        String filterExpr = str(body.get("filterExpr"), null);
        if (filterExpr != null && filterExpr.isBlank()) filterExpr = null;
        String dataSetName = str(body.get("dataSetName"), null);
        if (dataSetName != null && dataSetName.isBlank()) dataSetName = null;

        boolean createHeaderLabel = body.containsKey("createHeaderLabel") && body.get("createHeaderLabel") != null
            ? Boolean.TRUE.equals(body.get("createHeaderLabel"))
            : (targetCellId != null);

        ElementFactory factory = design.getElementFactory();
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Bind column " + bindingName);
        try {
            if (dataSetName != null && table.getDataSet() == null) {
                DataSetHandle dsh = design.findDataSet(dataSetName);
                if (dsh != null) {
                    table.setDataSet(dsh);
                } else {
                    table.setProperty("dataSet", dataSetName);
                }
            }

            ComputedColumnHandle existing = table.findColumnBinding(bindingName);
            // A column dropped on the table must not change a binding of the same name that computes something else
            if (dropped && aggregateFunction == null) {
                String base = bindingName;
                for (int n = 1; existing != null && !isPlain(existing, expression); n++) {
                    bindingName = base + "_" + n;
                    existing = table.findColumnBinding(bindingName);
                }
            }
            if (dropped && existing != null && aggregateFunction == null) {
                // Already there: use it as it is
            } else if (existing != null) {
                ExpressionService.Place aggregated = ExpressionService.find(existing, "arguments.Expression");
                ExpressionService.write(aggregated != null ? aggregated : ExpressionService.find(existing, "expression"), expression);
                if (dataType != null) existing.setDataType(dataType);
                if (displayName != null) existing.setDisplayName(displayName);
                if (aggregateFunction != null) existing.setAggregateFunction(aggregateFunction);
                if (aggregateOn != null) existing.setAggregateOn(aggregateOn);
                if (filterExpr != null) ExpressionService.write(ExpressionService.find(existing, "filterExpr"), filterExpr);
            } else {
                ComputedColumn cc = StructureFactory.createComputedColumn();
                cc.setName(bindingName);
                cc.setExpression(expression);
                if (dataType != null) cc.setDataType(dataType);
                if (displayName != null) cc.setDisplayName(displayName);
                if (aggregateFunction != null) cc.setAggregateFunction(aggregateFunction);
                if (aggregateOn != null) cc.setAggregateOn(aggregateOn);
                if (filterExpr != null) cc.setFilterExpression(filterExpr);
                // Forced: BIRT would otherwise keep only a binding of another name that computes the same, and the cell would stay empty
                table.addColumnBinding(cc, true);
            }
            Calculations.setOptions(table.findColumnBinding(bindingName), body);
            Calculations.settle(table.findColumnBinding(bindingName));

            Long dataItemId = null;
            Long headerLabelId = null;

            // Asked to show the column without saying where: the first empty cell of the repeated rows
            // A running total changes on each row: it goes there too
            boolean onEachRow = aggregateFunction == null || Calculations.onEachRow(aggregateFunction);
            if (targetCellId == null && !onEachRow && Boolean.TRUE.equals(body.get("showTotal"))) {
                Long[] placed = placeTotal(table, bindingName, columnName, aggregateOn, str(body.get("totalLabel"), ""));
                dataItemId = placed[0];
                headerLabelId = placed[1];
            }
            if (targetCellId == null && targetParentId == null && createHeaderLabel && onEachRow && table instanceof ListHandle) {
                targetParentId = table.getID();
            }
            if (targetParentId != null) {
                SlotHandle band = bandOf(design.getElementByID(targetParentId), str(body.get("targetSlotName"), "detail"));
                DataItemHandle dataItem = factory.newDataItem(null);
                dataItem.setResultSetColumn(bindingName);
                band.add(dataItem);
                dataItemId = dataItem.getID();
            } else if (targetCellId == null && createHeaderLabel && onEachRow) {
                targetCellId = new TableGrid(table.getDetail()).spots.stream()
                    .filter(s -> s.cell().getContent().getCount() == 0)
                    .min(Comparator.comparingInt(TableGrid.Spot::row).thenComparingInt(TableGrid.Spot::col))
                    .map(s -> s.cell().getID()).orElse(null);
            }

            if (targetCellId != null) {
                DesignElementHandle cellObj = design.getElementByID(targetCellId);
                if (!(cellObj instanceof CellHandle targetCell)) {
                    throw new IllegalArgumentException("targetCellId #" + targetCellId + " is not a Cell.");
                }
                DataItemHandle dataItem = factory.newDataItem(null);
                dataItem.setResultSetColumn(bindingName);
                targetCell.getContent().add(dataItem);
                dataItemId = dataItem.getID();

                if (createHeaderLabel
                    && targetCell.getContainer() instanceof RowHandle detailRow
                    && detailRow.getContainer() != null
                    && detailRow.getContainer().getID() == table.getID()
                    && detailRow.getContainerSlotHandle() != null
                    && detailRow.getContainerSlotHandle().getSlotID() == TableHandle.DETAIL_SLOT
                    && table.getHeader() != null
                    && table.getHeader().getCount() > 0) {
                    TableGrid.Spot header = new TableGrid(table.getHeader()).at(0, TableGrid.around(targetCell).of(targetCell).col());
                    if (header != null) {
                        CellHandle headerCell = header.cell();
                        if (headerCell.getContent().getCount() == 0) {
                            LabelHandle lbl = factory.newLabel(null);
                            String labelText = displayName != null
                                ? displayName
                                : (!columnName.isBlank() ? columnName : bindingName);
                            lbl.setText(labelText);
                            headerCell.getContent().add(lbl);
                            headerLabelId = lbl.getID();
                        }
                    }
                }
            }

            cs.commit();
            return new BindResult(bindingName, dataItemId, headerLabelId);
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    /**
     * Shows a total in the last row of the table, or of its group, under the column it adds up, with its text on the
     * left. A row is added when the last one has no room. Gives the new item, then the label if any.
     */
    private static Long[] placeTotal(ListingHandle table, String binding, String column, String group, String text) throws Exception {
        SlotHandle section = table.getFooter();
        if (group != null) {
            section = null;
            for (DesignElementHandle h : table.getGroups().getContents()) {
                if (h instanceof GroupHandle g && group.equals(g.getName())) section = g.getFooter();
            }
            if (section == null) throw new IllegalArgumentException("This table has no group named " + group + ".");
        }
        ElementFactory factory = table.getModuleHandle().getElementFactory();
        if (table instanceof ListHandle) return placeInBand(section, binding, text);
        int width = Math.max(1, ((TableHandle) table).getColumnCount());
        int col = column.isBlank() ? 0 : Math.min(shownAt(table, column, width - 1), width - 1);
        boolean labelled = !text.isBlank();

        TableGrid grid = new TableGrid(section);
        int row = grid.rows.size() - 1;
        if (row < 0 || !isFree(grid, row, col) || (labelled && col > 0 && !isFree(grid, row, col - 1))) {
            section.add(factory.newTableRow(width));
            grid = new TableGrid(section);
            row = grid.rows.size() - 1;
        }
        CellHandle cell = grid.at(row, col).cell();
        LabelHandle label = null;
        if (labelled) {
            label = factory.newLabel(null);
            label.setText(text.strip());
            (col > 0 ? grid.at(row, col - 1).cell() : cell).getContent().add(label);
        }
        DataItemHandle item = factory.newDataItem(null);
        item.setResultSetColumn(binding);
        cell.getContent().add(item);
        return new Long[] {item.getID(), label == null ? null : label.getID()};
    }

    /** A list has no cells: the text and the total follow each other on one line. */
    private static Long[] placeInBand(SlotHandle band, String binding, String text) throws Exception {
        ElementFactory factory = band.getElementHandle().getModuleHandle().getElementFactory();
        LabelHandle label = null;
        if (!text.isBlank()) {
            label = factory.newLabel(null);
            label.setText(text.strip() + " ");
            label.setProperty("display", "inline");
            band.add(label);
        }
        DataItemHandle item = factory.newDataItem(null);
        item.setResultSetColumn(binding);
        if (label != null) item.setProperty("display", "inline");
        band.add(item);
        return new Long[] {item.getID(), label == null ? null : label.getID()};
    }

    /** The header, the repeated part or the footer of a list or of one of its groups. */
    static SlotHandle bandOf(DesignElementHandle owner, String name) {
        String band = name == null || name.isBlank() ? "detail" : name.toLowerCase(Locale.ROOT);
        if (owner instanceof ListHandle list) {
            switch (band) {
                case "header": return list.getHeader();
                case "footer": return list.getFooter();
                case "detail": return list.getDetail();
                default: break;
            }
        } else if (owner instanceof ListGroupHandle group) {
            if ("footer".equals(band)) return group.getFooter();
            if ("header".equals(band) || "detail".equals(band)) return group.getHeader();
        }
        throw new IllegalArgumentException("Not a part of a list: " + name);
    }

    private static boolean isFree(TableGrid grid, int row, int col) {
        TableGrid.Spot spot = grid.at(row, col);
        return spot != null && spot.row() == row && spot.cell().getContent().getCount() == 0;
    }

    /** The place, from 0, where the repeated rows show a column of the data set. */
    private static int shownAt(ListingHandle table, String column, int otherwise) {
        String formula = "dataSetRow[\"" + escapeJsString(column) + "\"]";
        for (TableGrid.Spot spot : new TableGrid(table.getDetail()).spots) {
            for (DesignElementHandle h : spot.cell().getContent().getContents()) {
                if (!(h instanceof DataItemHandle item) || item.getResultSetColumn() == null) continue;
                ComputedColumnHandle shown = table.findColumnBinding(item.getResultSetColumn());
                if (shown != null && isPlain(shown, formula)) return spot.col();
            }
        }
        return otherwise;
    }

    private static boolean isPlain(ComputedColumnHandle binding, String expression) {
        return binding.getAggregateFunction() == null && expression.equals(binding.getExpression());
    }

    /** Totals name the group they are computed on: BIRT refuses the whole table when that group is gone. */
    static void renameGroup(GroupHandle group, String name) throws Exception {
        String old = group.getName();
        CommandStack cs = group.getModuleHandle().getCommandStack();
        cs.startTrans("Rename group");
        try {
            group.setName(name);
            if (old != null && !old.equals(name)) {
                for (DesignElementHandle h : inScope(group.getContainer(), old)) renameInTotals(h, old, name);
            }
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static void renameInTotals(DesignElementHandle h, String old, String name) throws Exception {
        if (h instanceof ReportItemHandle item) {
            for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
                if (it.next() instanceof ComputedColumnHandle c && c.getAggregateOnList().contains(old)) {
                    List<Object> groups = new ArrayList<>(c.getAggregateOnList());
                    groups.replaceAll(g -> old.equals(g) ? name : g);
                    c.clearAggregateOnList();
                    for (Object g : groups) c.addAggregateOn(String.valueOf(g));
                }
            }
        }
        ExpressionService.renameGroup(h, old, name);
    }

    /** The element and all it holds, where `group` means the same group. */
    private static List<DesignElementHandle> inScope(DesignElementHandle h, String group) {
        List<DesignElementHandle> out = new ArrayList<>(List.of(h));
        for (int i = 0; i < h.getDefn().getSlotCount(); i++) {
            for (DesignElementHandle child : h.getSlot(i).getContents()) {
                // A table inside this one may have a group of the same name
                if (child instanceof ListingHandle inner && hasGroup(inner, group)) continue;
                out.addAll(inScope(child, group));
            }
        }
        return out;
    }

    /** Without its group, a total makes BIRT refuse the whole table. What the group holds goes with it. */
    static void requireUnused(GroupHandle group) {
        String name = group.getName();
        if (name == null) return;
        Set<String> users = new LinkedHashSet<>();
        Set<Long> own = new HashSet<>();
        for (DesignElementHandle h : inScope(group, name)) own.add(h.getID());
        for (DesignElementHandle h : inScope(group.getContainer(), name)) {
            if (own.contains(h.getID())) continue;
            if (h instanceof ReportItemHandle item) {
                for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
                    if (it.next() instanceof ComputedColumnHandle c && c.getAggregateOnList().contains(name)) {
                        users.add(ExpressionService.label(c));
                    }
                }
            }
            users.addAll(ExpressionService.groupUsers(h, name));
        }
        if (users.isEmpty()) return;
        String list = String.join(", ", users);
        throw new ExpressionService.Conflict("GROUP_USED",
            "The group \"" + name + "\" was not removed: totals use it: " + list + ". Change or remove them first.", list);
    }

    private static boolean hasGroup(ListingHandle list, String name) {
        for (DesignElementHandle g : list.getGroups().getContents()) {
            if (g instanceof GroupHandle group && name.equals(group.getName())) return true;
        }
        return false;
    }

    static long mutateTableGroup(ReportDesignHandle design, long id, Map<String, Object> body) throws Exception {
        ListingHandle table = findEnclosingTable(design, id, null);
        String action = str(body.get("action"), "").toLowerCase(Locale.ROOT);
        Long groupId = parseOptionalLong(body.get("groupId"));
        String name = str(body.get("name"), null);
        String keyExpr = str(body.get("keyExpr"), null);
        String sortDirection = str(body.get("sortDirection"), null);
        String pageBreakBefore = str(body.get("pageBreakBefore"), null);
        String pageBreakAfter = str(body.get("pageBreakAfter"), null);

        ElementFactory factory = design.getElementFactory();
        CommandStack cs = design.getCommandStack();

        switch (action) {
            case "add" -> {
                boolean addHeaderRow = !Boolean.FALSE.equals(body.get("addHeaderRow"));
                boolean addFooterRow = Boolean.TRUE.equals(body.get("addFooterRow"));
                cs.startTrans("Add table group");
                try {
                    GroupHandle grp = table instanceof TableHandle ? factory.newTableGroup() : factory.newListGroup();
                    if (name != null && !name.isBlank()) grp.setName(name);
                    if (keyExpr != null && !keyExpr.isBlank()) grp.setKeyExpr(keyExpr);
                    if (sortDirection != null && !sortDirection.isBlank()) grp.setSortDirection(sortDirection);
                    if (pageBreakBefore != null && !pageBreakBefore.isBlank()) grp.setPageBreakBefore(pageBreakBefore);
                    if (pageBreakAfter != null && !pageBreakAfter.isBlank()) grp.setPageBreakAfter(pageBreakAfter);
                    if (body.containsKey("repeatHeader") && body.get("repeatHeader") != null) {
                        grp.setRepeatHeader(Boolean.TRUE.equals(body.get("repeatHeader")));
                    }
                    // A list has no rows: its bands are simply there
                    int cols = table instanceof TableHandle t ? Math.max(1, t.getColumnCount()) : 0;
                    if (addHeaderRow && cols > 0) {
                        grp.getHeader().add(factory.newTableRow(cols));
                    }
                    if (addFooterRow && cols > 0) {
                        grp.getFooter().add(factory.newTableRow(cols));
                    }
                    table.getGroups().add(grp);
                    cs.commit();
                    return grp.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }
            case "update" -> {
                GroupHandle grp = findTableGroup(design, table, groupId, name);
                cs.startTrans("Update table group");
                try {
                    if (name != null && !name.isBlank() && !name.equals(grp.getName())) {
                        renameGroup(grp, name);
                    }
                    if (body.containsKey("keyExpr") && keyExpr != null) {
                        ExpressionService.write(ExpressionService.find(grp, "keyExpr"), body.get("keyExpr"));
                    }
                    if (sortDirection != null && !sortDirection.isBlank()) {
                        grp.setSortDirection(sortDirection);
                    }
                    if (body.containsKey("pageBreakBefore") && pageBreakBefore != null) {
                        if (pageBreakBefore.isBlank()) grp.clearProperty("pageBreakBefore");
                        else grp.setPageBreakBefore(pageBreakBefore);
                    }
                    if (body.containsKey("pageBreakAfter") && pageBreakAfter != null) {
                        if (pageBreakAfter.isBlank()) grp.clearProperty("pageBreakAfter");
                        else grp.setPageBreakAfter(pageBreakAfter);
                    }
                    if (body.containsKey("repeatHeader") && body.get("repeatHeader") != null) {
                        grp.setRepeatHeader(Boolean.TRUE.equals(body.get("repeatHeader")));
                    }
                    cs.commit();
                    return grp.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }
            case "remove" -> {
                GroupHandle grp = findTableGroup(design, table, groupId, name);
                requireUnused(grp);
                long removedId = grp.getID();
                cs.startTrans("Remove table group");
                try {
                    grp.drop();
                    cs.commit();
                    return removedId;
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }
            default -> throw new IllegalArgumentException("Unsupported group action: " + action);
        }
    }

    private static GroupHandle findTableGroup(
        ReportDesignHandle design,
        ListingHandle table,
        Long groupId,
        String name
    ) {
        if (groupId != null) {
            DesignElementHandle h = design.getElementByID(groupId);
            if (h instanceof GroupHandle tgh) return tgh;
        }
        SlotHandle groups = table.getGroups();
        if (groups != null) {
            for (DesignElementHandle g : groups.getContents()) {
                if (g instanceof GroupHandle tgh) {
                    if (groupId != null && tgh.getID() == groupId) return tgh;
                    if (name != null && !name.isBlank() && name.equals(tgh.getName())) return tgh;
                }
            }
        }
        throw new IllegalArgumentException("Table group not found (groupId=" + groupId + ", name=" + name + ").");
    }

    private static ListingHandle findEnclosingTable(ReportDesignHandle design, long id, Long fallbackCellId) {
        ListingHandle th = walkToTable(design.getElementByID(id));
        if (th != null) return th;
        if (fallbackCellId != null) {
            th = walkToTable(design.getElementByID(fallbackCellId));
            if (th != null) return th;
        }
        throw new IllegalArgumentException("Element #" + id + " is not a Table or a List, nor inside one.");
    }

    private static ListingHandle walkToTable(DesignElementHandle h) {
        DesignElementHandle cur = h;
        while (cur != null) {
            if (cur instanceof ListingHandle th) return th;
            cur = cur.getContainer();
        }
        return null;
    }

    static String normalizeDataType(String raw) {
        if (raw == null || raw.isBlank()) return "string";
        String lower = raw.trim().toLowerCase(Locale.ROOT);
        return switch (lower) {
            case "int", "integer", "long", "short" -> "integer";
            case "decimal", "bigdecimal", "currency" -> "decimal";
            case "float", "double", "number" -> "float";
            case "bool", "boolean" -> "boolean";
            case "datetime", "date-time", "timestamp" -> "date-time";
            case "date" -> "date";
            case "time" -> "time";
            case "blob", "binary" -> "blob";
            case "any" -> "any";
            case "javaobject", "object" -> "javaObject";
            default -> "string";
        };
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

    static String escapeJsString(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "\\r");
    }

    private static String str(Object obj, String def) {
        return obj != null ? String.valueOf(obj) : def;
    }

    private static Long parseOptionalLong(Object obj) {
        if (obj == null) return null;
        if (obj instanceof Number n) return n.longValue();
        String s = String.valueOf(obj).replaceAll("[^0-9]", "");
        return s.isEmpty() ? null : Long.parseLong(s);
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
