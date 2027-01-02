package birtstudio;

import static birtstudio.DataPreviewService.*;
import com.ibm.icu.util.ULocale;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.*;

import java.io.ByteArrayInputStream;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class DataService {
    private DataService() {}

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
            // Clear any report-authored JNDI lookup when replacing with a saved connection
            if (oda.getPropertyBinding("odaJndiName") != null) oda.setPropertyBinding("odaJndiName", (String) null);
            if (oda.getPropertyDefn("odaJndiName") != null) oda.setProperty("odaJndiName", null);
            for (Map.Entry<String, String> e : login.entrySet()) {
                String formula = oda.getPropertyBinding(e.getKey());
                Matcher parameter = BOUND_TO.matcher(formula == null ? "" : formula);
                // Never expose the real saved password to report parameters (placeholder satisfies isRequired)
                if (parameter.matches()) values.put(parameter.group(1), "odaPassword".equals(e.getKey()) ? "********" : e.getValue());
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

    static Set<String> computedNames(DataSetHandle dsh) {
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
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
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
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** Changes a data set and its known columns in one undo step. `body` names only what changes. */
    static long updateDataSet(ReportDesignHandle design, DataSetHandle dsh, Map<String, Object> body) throws Exception {
        String name = body.containsKey("name") ? str(body.get("name"), "").trim() : null;
        if (name != null && name.isBlank()) {
            throw new IllegalArgumentException("DataSet name is required.");
        }
        String dataSourceName = body.containsKey("dataSource") ? str(body.get("dataSource"), "").trim() : null;
        if (dataSourceName != null && dataSourceName.isBlank()) {
            throw new IllegalArgumentException("DataSet data source is required.");
        }
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Change Data Set");
        try {
            if (name != null && !name.equals(dsh.getName())) Renames.renameIn(dsh, name);
            if (dataSourceName != null && !dataSourceName.equals(dsh.getDataSourceName())) dsh.setDataSource(dataSourceName);
            if (dsh instanceof OdaDataSetHandle ods && body.containsKey("queryText")) {
                String query = str(body.get("queryText"), "");
                if (query.isBlank()) throw new IllegalArgumentException("Query text is required.");
                if (!query.equals(ods.getQueryText())) ods.setQueryText(query);
            }
            if (body.containsKey("columns")) {
                List<?> rawCols = body.get("columns") instanceof List<?> l ? l : Collections.emptyList();
                replaceDataSetColumns(dsh, rawCols);
            }
            cs.commit();
            return dsh.getID();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** Replaces the known columns and keeps the computed ones. */
    static void replaceDataSetColumns(DataSetHandle dsh, List<?> rawCols) throws Exception {
        for (String prop : List.of(DataSetHandle.RESULT_SET_PROP, DataSetHandle.RESULT_SET_HINTS_PROP)) {
            PropertyHandle list = dsh.getPropertyHandle(prop);
            if (list == null || list.getListValue() == null) continue;
            for (int i = list.getListValue().size() - 1; i >= 0; i--) list.removeItem(i);
        }
        populateDataSetColumns(dsh, rawCols);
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
        if (DataSqlGuard.hasDdlStatements(str(body.get("queryText"), null))) throw new Unread("This query changes the database: it was not run.");
        ModuleOption options = ReportResources.options(baseName, !trusted);
        SessionHandle tmpSession = designEngine.newSessionHandle(ULocale.ENGLISH);
        ReportDesignHandle copy = options != null
            ? tmpSession.openDesign(baseName, new ByteArrayInputStream(designXmlBytes), options)
            : tmpSession.openDesign(baseName, new ByteArrayInputStream(designXmlBytes));
        try {
            // BIRT changes a name that is taken
            return columnsOf(designEngine, copy, copy.getElementByID(createDataSet(copy, body)).getName(), baseName, trusted, body.get("connection"));
        } finally {
            copy.close();
        }
    }

    /** The columns a changed data set will have, read on a copy of the report with its new query and source. */
    static List<Map<String, Object>> readColumnsForUpdate(
        IDesignEngine designEngine, byte[] designXmlBytes, String baseName, boolean trusted, long id, Map<String, Object> body
    ) throws Exception {
        ModuleOption options = ReportResources.options(baseName, !trusted);
        SessionHandle tmpSession = designEngine.newSessionHandle(ULocale.ENGLISH);
        ReportDesignHandle copy = options != null
            ? tmpSession.openDesign(baseName, new ByteArrayInputStream(designXmlBytes), options)
            : tmpSession.openDesign(baseName, new ByteArrayInputStream(designXmlBytes));
        try {
            if (!(copy.getElementByID(id) instanceof DataSetHandle copyDs)) throw new IllegalArgumentException("Element #" + id + " is not a DataSet.");
            updateDataSet(copy, copyDs, body);
            return columnsOf(designEngine, copy, copyDs.getName(), baseName, trusted, body.get("connection"));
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
            if (guard != null) ReportTrust.require(ReportTrust.parts(copy, connection != null), guard, xml, ReportTrust.companionTexts(copy, baseName));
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
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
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
                String detail = e.getMessage() == null ? e.toString() : e.getMessage();
                if (password != null && !password.isEmpty()) detail = detail.replace(password, "***");
                answer.complete(connectionProblem(code, redactAddress(detail)));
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

    private static final Pattern SECRET = Pattern.compile(
        "(?i)([?;&]\\s*(?:password|pwd|sslpassword|accessToken)\\s*=)[^;&]*|((?:[a-z]+://)[^/@\\s:]+:)[^/@\\s]*@");

    static String redactAddress(String value) {
        if (value == null) return null;
        return SECRET.matcher(value).replaceAll(m -> Matcher.quoteReplacement(m.group(1) != null ? m.group(1) + "***" : m.group(2) + "***@"));
    }

    private static Map<String, Object> connectionProblem(String code, String detail) {
        return Map.of("connected", false, "code", code, "detail", detail);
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

    static String escapeJsString(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "\\r");
    }

    static String str(Object obj, String def) {
        return obj != null ? String.valueOf(obj) : def;
    }

    static Long parseOptionalLong(Object obj) {
        if (obj == null) return null;
        if (obj instanceof Number n) return n.longValue();
        String s = String.valueOf(obj).replaceAll("[^0-9]", "");
        return s.isEmpty() ? null : Long.parseLong(s);
    }
}
