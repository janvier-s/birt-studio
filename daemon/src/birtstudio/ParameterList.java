package birtstudio;

import org.eclipse.birt.core.data.DataTypeUtil;
import org.eclipse.birt.core.exception.BirtException;
import org.eclipse.birt.report.engine.api.IGetParameterDefinitionTask;
import org.eclipse.birt.report.engine.api.IParameterSelectionChoice;
import org.eclipse.birt.report.engine.api.IReportEngine;
import org.eclipse.birt.report.engine.api.IReportRunnable;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.report.model.api.elements.structures.SelectionChoice;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The list a parameter offers: values written in the report, or read by a query. Lists that follow one another (a
 * country, then its cities) are a cascading group of BIRT. It has two forms: one query for all the lists, whose rows
 * BIRT sorts out itself, or one query for each, which takes the answer before it in place of a "?".
 */
final class ParameterList {
    private static final Pattern COLUMN = Pattern.compile("\\s*(?:dataSetRow|row)\\s*\\[\\s*([\"'])((?:\\\\.|(?!\\1).)*)\\1\\s*\\]\\s*");
    private static final String SINGLE = DesignChoiceConstants.DATA_SET_MODE_SINGLE;
    /** A longer list cannot be read by a person */
    private static final int MOST = 1000;

    private ParameterList() {}

    private static ExpressionService.Conflict refuse(String code, String message) {
        return new ExpressionService.Conflict(code, message);
    }

    // ---- Reading ------------------------------------------------------------

    static boolean multiple(ScalarParameterHandle p) {
        return DesignChoiceConstants.SCALAR_PARAM_TYPE_MULTI_VALUE.equals(p.getParamType());
    }

    /** Its list comes from a query */
    static boolean fromQuery(ScalarParameterHandle p) {
        return DesignChoiceConstants.PARAM_VALUE_TYPE_DYNAMIC.equals(p.getValueType()) && p.getDataSetName() != null && !p.getDataSetName().isEmpty();
    }

    private static String columnOf(String expression) {
        Matcher m = COLUMN.matcher(expression == null ? "" : expression);
        return m.matches() ? m.group(2).replaceAll("\\\\(.)", "$1") : null;
    }

    /** The default values, those that are plain text and not a formula */
    static List<String> defaults(ScalarParameterHandle p) {
        List<String> out = new ArrayList<>();
        if (p.getDefaultValueList() == null) return out;
        for (Object o : p.getDefaultValueList()) {
            if (o instanceof Expression e) {
                if (e.getStringExpression() != null && !ExpressionType.JAVASCRIPT.equals(e.getType())) out.add(e.getStringExpression());
            } else if (o != null) out.add(String.valueOf(o));
        }
        return out;
    }

    /** What the page needs to show the list, and to change it */
    static Map<String, Object> describe(ScalarParameterHandle p) {
        Map<String, Object> out = new LinkedHashMap<>();
        // Not `hidden`, which says that an element of the page is never shown
        if (p.isHidden()) out.put("notAsked", true);
        if (multiple(p)) {
            out.put("multiple", true);
            out.put("defaultValues", defaults(p));
        }
        if (fromQuery(p)) {
            Map<String, Object> list = new LinkedHashMap<>();
            list.put("dataSet", p.getDataSetName());
            // Null for a formula written by hand
            list.put("valueColumn", columnOf(p.getValueExpr()));
            if (p.getLabelExpr() != null && !p.getLabelExpr().isBlank()) list.put("labelColumn", columnOf(p.getLabelExpr()));
            out.put("list", list);
        }
        List<ScalarParameterHandle> ahead = ahead(p);
        if (!ahead.isEmpty()) out.put("after", ahead.get(ahead.size() - 1).getName());
        return out;
    }

    private static CascadingParameterGroupHandle chainOf(DesignElementHandle p) {
        return p.getContainer() instanceof CascadingParameterGroupHandle g ? g : null;
    }

    private static List<ScalarParameterHandle> members(CascadingParameterGroupHandle g) {
        List<ScalarParameterHandle> out = new ArrayList<>();
        for (Object o : g.getParameters().getContents()) if (o instanceof ScalarParameterHandle p) out.add(p);
        return out;
    }

    private static int placeOf(ScalarParameterHandle p, List<ScalarParameterHandle> chain) {
        for (int i = 0; i < chain.size(); i++) if (chain.get(i).getID() == p.getID()) return i;
        return -1;
    }

    /** The parameters answered before this one, in its chain of lists */
    private static List<ScalarParameterHandle> ahead(ScalarParameterHandle p) {
        CascadingParameterGroupHandle g = chainOf(p);
        if (g == null) return List.of();
        List<ScalarParameterHandle> chain = members(g);
        return chain.subList(0, Math.max(0, placeOf(p, chain)));
    }

    private static boolean hasFollower(ScalarParameterHandle p) {
        CascadingParameterGroupHandle g = chainOf(p);
        return g != null && placeOf(p, members(g)) < members(g).size() - 1;
    }

    // ---- Writing ------------------------------------------------------------

    /** Changes only what `body` names: choices or list (both null for no list), multiple, defaultValue or defaultValues. */
    static void write(ReportDesignHandle design, ScalarParameterHandle p, Map<String, Object> body) throws Exception {
        Object choices = body.get("choices");
        Object list = body.get("list");
        if (choices != null && list != null) throw refuse("LIST_BAD", "Give choices or list, not both.");
        boolean followed = hasFollower(p);
        if (choices != null) {
            if (followed) throw followed(p);
            leave(design, p);
            fixed(p, choices);
        } else if (list != null) {
            if (!(list instanceof Map<?, ?> asked)) throw refuse("LIST_BAD", "list: {dataSet, valueColumn, labelColumn, after}.");
            query(design, p, asked, followed);
        } else if (body.containsKey("choices") || body.containsKey("list")) {
            if (followed) throw followed(p);
            leave(design, p);
            free(p);
        }
        boolean several = body.get("multiple") == null ? multiple(p) : Boolean.TRUE.equals(body.get("multiple"));
        boolean listed = fromQuery(p) || !DataService.choicesOf(p).isEmpty();
        if (several && !listed) {
            // Asked on purpose, it is refused. Left over from a list that is gone, it goes with it.
            if (Boolean.TRUE.equals(body.get("multiple"))) throw refuse("MULTIPLE_LIST", "Several answers at once need a list: give choices or list.");
            several = false;
        }
        if (several && !multiple(p)) {
            if (hasFollower(p)) throw refuse("MULTIPLE_FOLLOWED", "Another list depends on \"" + p.getName() + "\": it takes one answer only.");
            for (Object o : design.getAllDataSets()) {
                if (o instanceof OdaDataSetHandle ds && ParameterService.parametersOf(ds).contains(p.getName())) {
                    throw refuse("MULTIPLE_MARK", "The query \"" + ds.getName() + "\" puts \"" + p.getName() + "\" in place of a \"?\", which takes one value only.");
                }
            }
        }
        List<String> before = defaults(p);
        p.setParamType(several ? DesignChoiceConstants.SCALAR_PARAM_TYPE_MULTI_VALUE : DesignChoiceConstants.SCALAR_PARAM_TYPE_SIMPLE);
        if (body.containsKey("defaultValues") || body.containsKey("defaultValue")) before = asked(body);
        // An answer that left the list is not the default any more, unless it is asked for
        else if (choices != null) before = before.stream().filter(v -> offers(p, v)).toList();
        defaults(p, several || before.isEmpty() ? before : before.subList(0, 1));
    }

    private static List<String> asked(Map<String, Object> body) {
        List<String> out = new ArrayList<>();
        Object given = body.get("defaultValues") != null ? body.get("defaultValues") : body.get("defaultValue");
        for (Object o : given instanceof List<?> l ? l : Collections.singletonList(given)) {
            if (o != null && !String.valueOf(o).isEmpty() && !out.contains(String.valueOf(o))) out.add(String.valueOf(o));
        }
        return out;
    }

    private static boolean offers(ScalarParameterHandle p, String value) {
        return DataService.choicesOf(p).stream().anyMatch(c -> value.equals(c.get("value")));
    }

    private static void defaults(ScalarParameterHandle p, List<String> values) throws Exception {
        List<Expression> out = new ArrayList<>();
        boolean text = "string".equals(p.getDataType());
        for (String one : values) {
            String value = text ? one : one.strip();
            if (!text) ParameterService.checkValue(p.getDataType(), value);
            if (!DataService.choicesOf(p).isEmpty() && !offers(p, value)) throw refuse("DEFAULT_NOT_LISTED", "The default value \"" + value + "\" is not in the list.");
            out.add(new Expression(value, ExpressionType.CONSTANT));
        }
        if (out.isEmpty()) p.clearProperty(ScalarParameterHandle.DEFAULT_VALUE_PROP);
        else p.setDefaultValueList(out);
    }

    private static void clear(ScalarParameterHandle p, String... properties) throws Exception {
        for (String name : properties) p.clearProperty(name);
    }

    private static void free(ScalarParameterHandle p) throws Exception {
        clear(p, "selectionList", "dataSetName", "valueExpr", "labelExpr", "sortBy", "sortByColumn", "sortDirection", "fixedOrder", "mustMatch", "distinct");
        p.setValueType(DesignChoiceConstants.PARAM_VALUE_TYPE_STATIC);
        p.setControlType("boolean".equals(p.getDataType()) ? DesignChoiceConstants.PARAM_CONTROL_CHECK_BOX : DesignChoiceConstants.PARAM_CONTROL_TEXT_BOX);
    }

    private static void fixed(ScalarParameterHandle p, Object asked) throws Exception {
        if (!(asked instanceof List<?> entries)) throw refuse("LIST_BAD", "choices: a list of {value, label}.");
        Map<String, String> choices = new LinkedHashMap<>();
        for (Object o : entries) {
            Object value = o instanceof Map<?, ?> m ? m.get("value") : o;
            Object label = o instanceof Map<?, ?> m ? m.get("label") : null;
            String text = value == null ? "" : String.valueOf(value).strip();
            if (text.isEmpty()) throw refuse("CHOICE_EMPTY", "Each choice of the list needs a value.");
            ParameterService.checkValue(p.getDataType(), text);
            if (choices.putIfAbsent(text, label == null ? "" : String.valueOf(label).strip()) != null) throw refuse("CHOICE_TWICE", "\"" + text + "\" is twice in the list.");
        }
        if (choices.isEmpty()) throw refuse("LIST_EMPTY", "The list has no value.");
        free(p);
        p.setControlType(DesignChoiceConstants.PARAM_CONTROL_LIST_BOX);
        p.setMustMatch(true);
        // As written, and not sorted
        p.setFixedOrder(true);
        PropertyHandle list = p.getPropertyHandle("selectionList");
        for (Map.Entry<String, String> e : choices.entrySet()) {
            SelectionChoice choice = StructureFactory.createSelectionChoice();
            choice.setValue(e.getKey());
            choice.setLabel(e.getValue().isEmpty() ? e.getKey() : e.getValue());
            list.addItem(choice);
        }
    }

    private static String text(Map<?, ?> from, String key) {
        return from.get(key) == null ? "" : String.valueOf(from.get(key)).strip();
    }

    private static void query(ReportDesignHandle design, ScalarParameterHandle p, Map<?, ?> asked, boolean followed) throws Exception {
        DataSetHandle ds = design.findDataSet(text(asked, "dataSet"));
        if (ds == null) throw refuse("NO_LIST_QUERY", "The report has no data set called \"" + text(asked, "dataSet") + "\".");
        Set<String> columns = new LinkedHashSet<>();
        for (Map<String, Object> c : DataService.extractDataSetColumns(ds)) columns.add(String.valueOf(c.get("name")));
        String value = text(asked, "valueColumn");
        String label = text(asked, "labelColumn");
        for (String column : label.isEmpty() ? List.of(value) : List.of(value, label)) {
            if (!columns.contains(column)) throw refuse("NO_LIST_COLUMN", "The data set \"" + ds.getName() + "\" has no column called \"" + column + "\". Columns: " + String.join(", ", columns));
        }
        if (followed && !ds.getName().equals(p.getDataSetName())) throw followed(p);
        for (Map<String, Object> one : ParameterService.among(ds)) if (one.get("parameter").equals(p.getName())) throw ParameterService.ownList(ds, p.getName());
        String after = text(asked, "after");
        List<ScalarParameterHandle> ahead = ahead(p);
        String now = ahead.isEmpty() ? "" : ahead.get(ahead.size() - 1).getName();
        boolean moves = !after.equals(now);
        if (moves && followed) throw followed(p);
        if (moves) leave(design, p);

        free(p);
        p.setValueType(DesignChoiceConstants.PARAM_VALUE_TYPE_DYNAMIC);
        p.setControlType(DesignChoiceConstants.PARAM_CONTROL_LIST_BOX);
        p.setMustMatch(true);
        p.setDataSetName(ds.getName());
        p.setValueExpr("dataSetRow[" + ExpressionService.quoted(value, '"') + "]");
        if (!label.isEmpty() && !label.equals(value)) p.setLabelExpr("dataSetRow[" + ExpressionService.quoted(label, '"') + "]");

        if (!after.isEmpty()) follow(design, p, ds, after);
        else {
            // Read before the answer it waits for, such a list would always be the one of the default value
            for (String name : ParameterService.parametersOf(ds)) {
                if (!name.equals(p.getName()) && design.findParameter(name) instanceof ScalarParameterHandle other && fromQuery(other)) {
                    throw refuse("LIST_WAITS", "The query \"" + ds.getName() + "\" waits for the answer to \"" + name + "\", which has a list too: give after: \"" + name + "\".");
                }
            }
        }
    }

    // ---- Lists that follow one another --------------------------------------

    private static ExpressionService.Conflict followed(ScalarParameterHandle p) {
        return refuse("LIST_FOLLOWED", "Another list depends on \"" + p.getName() + "\": change that one first.");
    }

    /** Puts `p` after `name` in a chain of lists, which is made when there is none yet */
    private static void follow(ReportDesignHandle design, ScalarParameterHandle p, DataSetHandle ds, String name) throws Exception {
        if (!(design.findParameter(name) instanceof ScalarParameterHandle parent) || parent.getID() == p.getID() || !fromQuery(parent)) {
            throw refuse("NO_LIST_BEFORE", "\"" + name + "\" is not a parameter whose list comes from a query.");
        }
        if (multiple(parent)) throw refuse("MULTIPLE_FOLLOWED", "\"" + name + "\" accepts several answers: a list can only depend on one answer.");
        CascadingParameterGroupHandle chain = chainOf(parent);
        if (chain == null && parent.getContainer() instanceof ParameterGroupHandle) {
            throw refuse("LIST_IN_GROUP", "\"" + name + "\" is inside a group of parameters: BIRT cannot put linked lists there.");
        }
        List<ScalarParameterHandle> before = chain == null ? List.of(parent) : members(chain).stream().filter(m -> m.getID() != p.getID()).toList();
        Set<String> answered = new HashSet<>();
        for (ScalarParameterHandle m : before) answered.add(m.getName());
        Set<String> waits = ParameterService.parametersOf(ds);
        boolean byMark = waits.contains(name);
        boolean sameQuery = ds.getName().equals(parent.getDataSetName());
        boolean single = chain != null && before.size() > 1 && SINGLE.equals(chain.getDataSetMode());
        if (!byMark && !sameQuery) {
            throw refuse("LIST_NOT_LINKED", "The query \"" + ds.getName() + "\" does not depend on \"" + name + "\". Put a \"?\" in it and connect it to \"" + name
                + "\", or take both lists from one query that gives both columns.");
        }
        if (before.size() > 1 && single == byMark) {
            throw refuse("LIST_MIXED", "The lists before this one " + (single ? "come from one query: take the same query." : "each have their own query: put a \"?\" in this one and connect it to \"" + name + "\"."));
        }
        if (single && before.get(before.size() - 1).getID() != parent.getID()) {
            throw refuse("LIST_TAKEN", "Another list already depends on \"" + name + "\" with this query. Take another query, with a \"?\".");
        }

        boolean already = chain != null && chainOf(p) != null && chainOf(p).getID() == chain.getID();
        if (chain == null) {
            int at = design.getParameters().findPosn(parent);
            chain = design.getElementFactory().newCascadingParameterGroup(name + "_" + p.getName());
            design.getParameters().add(chain, at);
            parent.moveTo(chain, ParameterGroupHandle.PARAMETERS_SLOT);
        }
        String title = titleOf(before);
        if (!already) p.moveTo(chain, ParameterGroupHandle.PARAMETERS_SLOT);
        if (chain.getPromptText() == null || chain.getPromptText().equals(title)) chain.setPromptText(titleOf(members(chain)));
        chain.setDataSetMode(byMark ? DesignChoiceConstants.DATA_SET_MODE_MULTIPLE : SINGLE);
        chain.setDataSet(byMark ? null : ds);
    }

    private static String titleOf(List<ScalarParameterHandle> chain) {
        return String.join(" > ", chain.stream().map(ScalarParameterHandle::getName).toList());
    }

    /** Takes the last list out of its chain. A chain of one list is not a chain. */
    private static void leave(ReportDesignHandle design, ScalarParameterHandle p) throws Exception {
        CascadingParameterGroupHandle chain = chainOf(p);
        if (chain == null) return;
        String title = titleOf(members(chain));
        int at = design.getParameters().findPosn(chain);
        p.getContainerSlotHandle().move(p, design, ModuleHandle.PARAMETER_SLOT, at + 1);
        List<ScalarParameterHandle> left = members(chain);
        if (left.size() > 1) {
            if (title.equals(chain.getPromptText())) chain.setPromptText(titleOf(left));
            return;
        }
        if (!left.isEmpty()) chain.getParameters().move(left.get(0), design, ModuleHandle.PARAMETER_SLOT, at);
        chain.drop();
    }

    // ---- Values -------------------------------------------------------------

    static boolean given(Object value) {
        return value instanceof List<?> l ? !l.isEmpty() : value != null && !String.valueOf(value).isEmpty();
    }

    /** The preview form sends text, but BIRT refuses a string for a typed parameter such as an integer. Several values are an array. */
    static Object typed(DesignElementHandle design, String name, Object value) {
        if (!(design instanceof ReportDesignHandle report) || !(report.findParameter(name) instanceof ScalarParameterHandle p)) return value;
        return typedAnswer(p, value);
    }

    private static Object typedAnswer(ScalarParameterHandle p, Object value) {
        if (!multiple(p)) return typed(p, value instanceof List<?> l ? (l.isEmpty() ? null : l.get(0)) : value);
        return (value instanceof List<?> l ? l : Collections.singletonList(value)).stream().map(v -> typed(p, v)).toArray();
    }

    private static Object typed(ScalarParameterHandle p, Object value) {
        if (!(value instanceof String text)) return value;
        String raw = text.trim();
        String type = String.valueOf(p.getDataType());
        try {
            return switch (type) {
                case DesignChoiceConstants.PARAM_TYPE_INTEGER -> DataTypeUtil.toInteger(raw);
                case DesignChoiceConstants.PARAM_TYPE_FLOAT -> DataTypeUtil.toDouble(raw);
                case DesignChoiceConstants.PARAM_TYPE_DECIMAL -> DataTypeUtil.toBigDecimal(raw);
                case DesignChoiceConstants.PARAM_TYPE_BOOLEAN -> DataTypeUtil.toBoolean(raw);
                case DesignChoiceConstants.PARAM_TYPE_DATE -> DataTypeUtil.toSqlDate(raw);
                case DesignChoiceConstants.PARAM_TYPE_TIME -> DataTypeUtil.toSqlTime(raw);
                case DesignChoiceConstants.PARAM_TYPE_DATETIME -> DataTypeUtil.toDate(raw);
                default -> value;
            };
        } catch (BirtException e) {
            throw new IllegalArgumentException("Parameter " + p.getName() + " (" + type + "): invalid value \"" + text + "\"");
        }
    }

    /** The value of every parameter: the one given, or the one the report has */
    static Map<String, Object> values(ReportDesignHandle design, Map<String, Object> given) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Object o : design.getAllParameters()) {
            if (!(o instanceof ScalarParameterHandle p)) continue;
            Object value = given.get(p.getName());
            if (!given(value)) value = defaults(p);
            if (given(value)) out.put(p.getName(), typedAnswer(p, value));
        }
        return out;
    }

    /** Makes the given answers the default ones of a copy of the report: that is where the rows of a query read params["Name"] */
    static void answer(ReportDesignHandle copy, Map<String, Object> given) throws Exception {
        for (Map.Entry<String, Object> e : given.entrySet()) {
            if (!given(e.getValue()) || !(copy.findParameter(e.getKey()) instanceof ScalarParameterHandle p)) continue;
            List<Expression> values = new ArrayList<>();
            for (Object one : e.getValue() instanceof List<?> l ? l : List.of(e.getValue())) values.add(new Expression(String.valueOf(one), ExpressionType.CONSTANT));
            p.setDefaultValueList(values);
        }
    }

    /** As BIRT reads it back, the same in every language */
    private static String written(Object value) {
        if (value instanceof java.sql.Date d) return d.toLocalDate().toString();
        if (value instanceof java.sql.Time t) return t.toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm:ss"));
        if (value instanceof Date d) return new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(d);
        if (value instanceof BigDecimal n) return n.toPlainString();
        return String.valueOf(value);
    }

    /**
     * What each list read by a query offers, for the answers given so far. A list that waits for another answer says
     * which one, and a list whose query fails says why: the others still show.
     */
    static Map<String, Object> choices(
        IReportEngine engine, byte[] xml, String baseName, Map<String, Object> asked, Object connection, ReportTrust.Guard guard
    ) throws Exception {
        Map<String, Object> out = new LinkedHashMap<>();
        IReportRunnable runnable = guard != null
            ? engine.openReportDesign(baseName, new ByteArrayInputStream(xml), ReportResources.confined(baseName))
            : engine.openReportDesign(baseName, new ByteArrayInputStream(xml));
        IGetParameterDefinitionTask task = engine.createGetParameterDefinitionTask(runnable);
        try {
            ReportDesignHandle design = (ReportDesignHandle) runnable.getDesignHandle();
            Map<String, Object> given = new HashMap<>(asked);
            given.putAll(DataService.useConnection(design, connection));
            Map<String, Object> values = values(design, given);
            for (Object o : design.getAllParameters()) {
                if (!(o instanceof ScalarParameterHandle p) || !fromQuery(p)) continue;
                out.put(p.getName(), read(task, design, p, values, guard));
            }
            if (guard != null) ReportTrust.require(List.of(), guard, xml);
        } finally {
            task.close();
        }
        return out;
    }

    private static Map<String, Object> read(
        IGetParameterDefinitionTask task, ReportDesignHandle design, ScalarParameterHandle p, Map<String, Object> values, ReportTrust.Guard guard
    ) throws Exception {
        Map<String, Object> one = new LinkedHashMap<>();
        List<Map<String, Object>> choices = new ArrayList<>();
        one.put("choices", choices);
        DataSetHandle ds = design.findDataSet(p.getDataSetName());
        if (ds == null) {
            one.put("error", "The data set \"" + p.getDataSetName() + "\" is not in the report.");
            return one;
        }
        if (DataSqlGuard.hasDdlStatements(ds)) {
            one.put("code", "DDL_BLOCKED");
            one.put("error", "The query of this list may change the database: it was not run.");
            return one;
        }
        List<Object> before = new ArrayList<>();
        for (ScalarParameterHandle first : ahead(p)) {
            if (!values.containsKey(first.getName())) {
                one.put("waitsFor", first.getName());
                return one;
            }
            before.add(values.get(first.getName()));
        }
        for (Map.Entry<String, Object> e : values.entrySet()) {
            if (e.getValue() instanceof Object[] several) task.setParameterValue(e.getKey(), several);
            else task.setParameterValue(e.getKey(), e.getValue());
        }
        int errors = task.getErrors().size();
        CascadingParameterGroupHandle chain = chainOf(p);
        Collection<?> found;
        try {
            found = ScriptLimit.run(guard, () -> chain == null ? task.getSelectionList(p.getName())
                : task.getSelectionListForCascadingGroup(chain.getName(), before.toArray()));
        } catch (Exception e) {
            one.put("error", DataService.redactAddress(e.getMessage() == null ? e.toString() : e.getMessage()));
            return one;
        }
        if (task.getErrors().size() > errors) {
            Object problem = task.getErrors().get(errors);
            Throwable cause = problem instanceof Throwable t ? t : null;
            while (cause != null && cause.getCause() != null && cause.getCause() != cause) cause = cause.getCause();
            one.put("error", DataService.redactAddress(cause == null || cause.getMessage() == null ? String.valueOf(problem) : cause.getMessage()));
            return one;
        }
        Set<String> seen = new HashSet<>();
        List<Map<String, Object>> all = new ArrayList<>();
        for (Object o : found == null ? List.of() : found) {
            if (!(o instanceof IParameterSelectionChoice c) || c.getValue() == null) continue;
            String value = written(c.getValue());
            if (value.isEmpty() || !seen.add(value)) continue;
            // A database fills up some texts with spaces: the value keeps them, for it is compared
            String label = c.getLabel() == null || c.getLabel().isBlank() ? value : c.getLabel();
            all.add(Map.of("value", value, "label", label.strip()));
        }
        if (!isSorted(p, ds)) sortByLabel(all);
        if (all.size() > MOST) one.put("more", true);
        choices.addAll(all.subList(0, Math.min(MOST, all.size())));
        return one;
    }

    private static final Pattern ORDER_BY = Pattern.compile("\\border\\s+by\\b", Pattern.CASE_INSENSITIVE);

    /** Does the report say in which order the list comes? Only plain SQL without ORDER BY surely does not. */
    private static boolean isSorted(ScalarParameterHandle p, DataSetHandle ds) {
        if (!ElementEdits.isBlank(p.getSortByColumn()) || !ElementEdits.isBlank(p.getSortBy()) && !"none".equalsIgnoreCase(p.getSortBy())) return true;
        if (!(ds instanceof OdaDataSetHandle sql) || !String.valueOf(sql.getExtensionID()).startsWith(DataService.JDBC)) return true;
        String script = sql.getBeforeOpen();
        return sql.getPropertyBinding("queryText") != null || script != null && script.contains("queryText")
            || sql.getQueryText() == null || ORDER_BY.matcher(sql.getQueryText()).find();
    }

    private static void sortByLabel(List<Map<String, Object>> choices) {
        if (choices.stream().allMatch(c -> String.valueOf(c.get("label")).matches("-?\\d+(\\.\\d+)?"))) {
            choices.sort(Comparator.comparing(c -> new BigDecimal(String.valueOf(c.get("label")))));
            return;
        }
        java.text.Collator words = java.text.Collator.getInstance(Locale.FRENCH);
        choices.sort((a, b) -> words.compare(a.get("label"), b.get("label")));
    }
}
