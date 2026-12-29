package birtstudio;

import org.eclipse.birt.core.data.ExpressionUtil;
import org.eclipse.birt.core.data.IColumnBinding;
import org.eclipse.birt.core.exception.BirtException;
import org.eclipse.birt.core.script.functionservice.IScriptFunction;
import org.eclipse.birt.core.script.functionservice.IScriptFunctionArgument;
import org.eclipse.birt.core.script.functionservice.IScriptFunctionCategory;
import org.eclipse.birt.core.script.functionservice.impl.FunctionProvider;
import org.eclipse.birt.data.engine.api.aggregation.AggregationManager;
import org.eclipse.birt.data.engine.api.aggregation.IAggrFunction;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.EmbeddedImage;
import org.eclipse.birt.report.model.api.elements.structures.TOC;
import org.eclipse.birt.report.model.api.metadata.*;
import org.eclipse.birt.report.model.api.olap.CubeHandle;
import org.eclipse.birt.report.model.api.olap.DimensionHandle;
import org.eclipse.birt.report.model.api.olap.HierarchyHandle;
import org.eclipse.birt.report.model.api.olap.LevelHandle;
import org.eclipse.birt.report.model.api.olap.MeasureGroupHandle;
import org.eclipse.birt.report.model.api.olap.MeasureHandle;
import org.eclipse.birt.report.model.core.Structure;
import org.eclipse.birt.report.model.metadata.PropertyDefn;
import org.mozilla.javascript.CompilerEnvirons;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ErrorReporter;
import org.mozilla.javascript.EvaluatorException;
import org.mozilla.javascript.Parser;
import org.mozilla.javascript.ast.AstNode;
import org.mozilla.javascript.ast.FunctionCall;
import org.mozilla.javascript.ast.Name;
import org.mozilla.javascript.ast.PropertyGet;
import org.mozilla.javascript.ast.StringLiteral;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/** Reads, writes and checks BIRT expressions, and lists what each one may use. */
final class ExpressionService {
    private static final List<String> FUNCTION_GROUPS =
        List.of("BirtMath", "BirtDateTime", "BirtStr", "BirtComp", "Formatter");

    private ExpressionService() {}

    // ---- Stored expressions -------------------------------------------------

    static boolean isExpression(IPropertyDefn defn) {
        return defn != null && (defn.getTypeCode() == IPropertyType.EXPRESSION_TYPE || isExpressionList(defn));
    }

    /** Filter values, data set parameters and default values: BIRT stores a list, almost always of one entry. */
    static boolean isExpressionList(IPropertyDefn defn) {
        return defn instanceof PropertyDefn pd && pd.getTypeCode() == IPropertyType.LIST_TYPE
            && (pd.getSubTypeCode() == IPropertyType.EXPRESSION_TYPE || pd.allowExpression());
    }

    /** Where an expression is stored. `index` is its position in a list of expressions, or -1. */
    record Place(SimpleValueHandle handle, int index, Object current) {
        String type() {
            return current instanceof Expression e ? e.getType() : null;
        }

        String text() {
            return current == null ? null : current instanceof Expression e ? e.getStringExpression() : current.toString();
        }
    }

    /**
     * The expression called `name` on an element: "bookmark", or "defaultValue.1" in a list, "toc.expressionValue",
     * and "pageVariables.Step" on the report. Null when it is not one.
     */
    static Place find(DesignElementHandle owner, String name) {
        int dot = name.indexOf('.');
        String prop = dot < 0 ? name : name.substring(0, dot);
        IElementPropertyDefn defn = owner.getPropertyDefn(prop);
        if (PAGE_VARIABLES.equals(prop) && dot > 0) {
            for (VariableElementHandle v : pageVariables(owner)) {
                if (name.substring(dot + 1).equals(v.getName())) return find(v, "value");
            }
            return null;
        }
        if (dot > 0 && isSingleEntry(defn)) {
            PropertyHandle entry = owner.getPropertyHandle(prop);
            return entry.getValue() instanceof Structure s ? find(s.getHandle(entry), name.substring(dot + 1)) : null;
        }
        if (!isExpression(defn)) return null;
        PropertyHandle handle = owner.getPropertyHandle(prop);
        if (isExpressionList(defn)) return inList(handle, name, dot);
        return new Place(handle, -1, owner.getExpressionProperty(prop).getValue());
    }

    /** The same for a field of a list entry: "valueExpr", "value1.1", or "arguments.Expression" for an aggregation. */
    static Place find(StructureHandle owner, String name) {
        int dot = name.indexOf('.');
        String field = dot < 0 ? name : name.substring(0, dot);
        MemberHandle handle = owner.getMember(field);
        if (handle == null) return null;
        if (dot > 0 && handle.getDefn().getTypeCode() == IPropertyType.STRUCT_TYPE) {
            for (Iterator<?> it = handle.iterator(); it.hasNext();) {
                if (it.next() instanceof AggregationArgumentHandle arg && name.substring(dot + 1).equals(arg.getName())) {
                    return find(arg, "value");
                }
            }
            return null;
        }
        if (!isExpression(handle.getDefn())) return null;
        if (isExpressionList(handle.getDefn())) return inList(handle, name, dot);
        return new Place(handle, -1, owner.getExpressionProperty(field).getValue());
    }

    private static Place inList(SimpleValueHandle handle, String name, int dot) {
        return inList(handle, dot < 0 ? -1 : Integer.parseInt(name.substring(dot + 1)));
    }

    private static Place inList(SimpleValueHandle handle, int index) {
        List<?> all = handle.getListValue();
        int i = Math.max(0, index);
        return new Place(handle, index, all != null && i < all.size() ? all.get(i) : null);
    }

    static final String PAGE_VARIABLES = "pageVariables";

    /** Page variables have no ID in the file: they are reached from the report. */
    static List<VariableElementHandle> pageVariables(DesignElementHandle owner) {
        List<VariableElementHandle> out = new ArrayList<>();
        if (owner instanceof ReportDesignHandle report) {
            for (Object o : report.getPageVariables()) if (o instanceof VariableElementHandle v) out.add(v);
        }
        return out;
    }

    /** A property made of one structure, such as the table of contents entry. */
    static boolean isSingleEntry(IPropertyDefn defn) {
        return defn != null && defn.getTypeCode() == IPropertyType.STRUCT_TYPE && !defn.isList();
    }

    /** The table of contents entry of an element that has none yet. */
    static void addToc(DesignElementHandle owner, Object value) throws Exception {
        requireUnchanged(value, null);
        Object expression = toExpression(value, null);
        if (expression == null) return;
        TOC toc = StructureFactory.createTOC();
        toc.setProperty(TOC.TOC_EXPRESSION, expression);
        owner.getPropertyHandle(TOC_ENTRY).setValue(toc);
    }

    static final String TOC_ENTRY = "toc";

    /** Another client changed the report while the user was typing. */
    static final class Conflict extends IllegalStateException {
        final String code;
        /** What the page shows inside its own message */
        final String detail;

        Conflict(String code, String message) {
            this(code, message, "");
        }

        Conflict(String code, String message, String detail) {
            super(message);
            this.code = code;
            this.detail = detail;
        }
    }

    /** {value, was, report}: `was` is the text the edit started from, in the report at that path. */
    static void requireUnchanged(Object edit, String current) {
        if (!(edit instanceof Map<?, ?> m)) return;
        if (m.get("report") != null && !m.get("report").equals(OpenReport.currentPath)) {
            throw new Conflict("OTHER_REPORT", "Another report is open now.");
        }
        if (m.get("was") != null && !m.get("was").equals(current == null ? "" : current)) {
            throw new Conflict("CHANGED", "This text changed in the report since the edit started.");
        }
    }

    /** Writes an expression. Plain text keeps the stored type; {value, type} changes it. */
    static void write(Place place, Object value) throws Exception {
        requireUnchanged(value, place.text());
        Object next = toExpression(value, place.current());
        if (!isExpressionList(place.handle().getDefn())) {
            place.handle().setValue(next);
            return;
        }
        List<Object> all = new ArrayList<>();
        if (place.index() >= 0 && place.handle().getListValue() != null) all.addAll(place.handle().getListValue());
        if (place.index() >= 0 && place.index() < all.size()) all.remove(place.index());
        if (next != null) all.add(place.index() < 0 ? 0 : Math.min(place.index(), all.size()), next);
        place.handle().setValue(all.isEmpty() ? null : all);
    }

    private static Object toExpression(Object value, Object current) {
        Object text = value instanceof Map<?, ?> m ? m.get("value") : value;
        if (text == null || String.valueOf(text).isEmpty()) return null;
        String type = value instanceof Map<?, ?> m && m.get("type") != null ? String.valueOf(m.get("type"))
            : current instanceof Expression e ? e.getUserDefinedType() : null;
        // A new expression is left to BIRT, which knows the usual type of each field
        return type == null && !(current instanceof Expression) ? String.valueOf(text) : new Expression(String.valueOf(text), type);
    }

    /** Value of a field for an entry that is not in the report yet. */
    static Object newValue(IPropertyDefn defn, Object value) {
        if (!isExpression(defn)) return value;
        Object expression = toExpression(value, null);
        return isExpressionList(defn) ? new ArrayList<>(List.of(expression)) : expression;
    }

    /** Fields of a list entry as text, with one "name.part" key per part when a field holds several expressions. */
    static Map<String, Object> describeEntry(StructureHandle entry) {
        Map<String, Object> row = new LinkedHashMap<>();
        for (Iterator<?> it = entry.iterator(); it.hasNext();) {
            if (!(it.next() instanceof MemberHandle field)) continue;
            String name = field.getDefn().getName();
            // The bytes of an image are no text to show
            if (entry instanceof EmbeddedImageHandle && EmbeddedImage.DATA_MEMBER.equals(name)) continue;
            if (field.getDefn().getTypeCode() == IPropertyType.STRUCT_TYPE) {
                for (Iterator<?> parts = field.iterator(); parts != null && parts.hasNext();) {
                    if (parts.next() instanceof AggregationArgumentHandle arg && arg.getValue() != null) {
                        row.put(name + "." + arg.getName(), arg.getValue());
                    }
                }
                continue;
            }
            List<?> several = isExpressionList(field.getDefn()) ? field.getListValue() : null;
            if (several != null && several.size() > 1) {
                for (int i = 0; i < several.size(); i++) row.put(name + "." + i, String.valueOf(several.get(i)));
            } else if (field.getStringValue() != null) {
                row.put(name, field.getStringValue());
            }
        }
        return row;
    }

    // ---- Groups named by totals ---------------------------------------------

    /** Dynamic parts of a text: expressions kept inside its content. */
    static final Pattern VALUE_OF =
        Pattern.compile("(<value-of\\b[^>]*>)(.*?)(</value-of>)", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);

    private record Labelled(String label, String property, Place place) {}

    /** An expression, and the property of the element that holds it. */
    record Found(String property, Place place) {}

    static String label(ComputedColumnHandle binding) {
        return binding.getName() + " (#" + binding.getElementHandle().getID() + ")";
    }

    /** What reads a total of `group` in the element itself, such as "total (#10)" or "#12 bookmark". */
    static List<String> groupUsers(DesignElementHandle h, String group) {
        List<String> out = new ArrayList<>();
        for (Labelled e : expressions(h)) {
            if (!groupArguments(e.place().text(), group).isEmpty()) out.add(e.label());
        }
        if (h instanceof TextItemHandle text && text.getContent() != null) {
            Matcher part = VALUE_OF.matcher(text.getContent());
            while (part.find()) if (!groupArguments(part.group(2), group).isEmpty()) out.add("#" + h.getID() + " content");
        }
        return out;
    }

    static void renameGroup(DesignElementHandle h, String old, String name) throws Exception {
        for (Labelled e : expressions(h)) {
            String next = renameGroup(e.place().text(), old, name);
            if (!next.equals(e.place().text())) write(e.place(), next);
        }
        if (h instanceof TextItemHandle text && text.getContent() != null) {
            String next = VALUE_OF.matcher(text.getContent()).replaceAll(part ->
                Matcher.quoteReplacement(part.group(1) + renameGroup(part.group(2), old, name) + part.group(3)));
            if (!next.equals(text.getContent())) text.setContent(next);
        }
    }

    private static String renameGroup(String source, String old, String name) {
        StringBuilder out = new StringBuilder(source);
        List<StringLiteral> found = groupArguments(source, old);
        // From the end: the positions before stay right
        found.sort(Comparator.comparingInt(AstNode::getAbsolutePosition).reversed());
        for (StringLiteral s : found) {
            int start = s.getAbsolutePosition();
            out.replace(start, start + s.getLength(), quoted(name, source.charAt(start)));
        }
        return out.toString();
    }

    /** `name` as a JavaScript text between these quotes. */
    /** A pattern for the name between quotes: as it is, or escaped as {@link #quoted} writes it. */
    static String quotedName(String name) {
        Set<String> forms = new LinkedHashSet<>(List.of(name));
        for (char quote : new char[] {'"', '\''}) {
            String text = quoted(name, quote);
            forms.add(text.substring(1, text.length() - 1));
        }
        return forms.stream().map(Pattern::quote).collect(Collectors.joining("|", "(?:", ")"));
    }

    static String quoted(String name, char quote) {
        String text = DataService.escapeJsString(name);
        if (quote == '\'') text = text.replace("\\\"", "\"").replace("'", "\\'");
        return quote + text + quote;
    }

    /** How many arguments a call of each total has when the last one is a group, by its name in capitals. */
    private static final class TotalArguments {
        static final Map<String, Integer> WITH_GROUP = new HashMap<>();

        static {
            try {
                for (Object o : AggregationManager.getInstance().getAggregations()) {
                    // Its own arguments, also the optional ones, then the filter and the group
                    if (o instanceof IAggrFunction f) WITH_GROUP.put(f.getName().toUpperCase(Locale.ROOT), f.getParameterDefn().length + 2);
                }
            } catch (BirtException e) {
                throw new IllegalStateException(e);
            }
            // BIRT counts rows without an expression: Total.count(filter, group)
            WITH_GROUP.put("COUNT", 2);
            WITH_GROUP.put("RUNNINGCOUNT", 2);
        }
    }

    /** With fewer arguments, the last one is a filter or an option, as in Total.sum(row["x"], "true"). */
    private static boolean endsWithGroup(String function, int arguments) {
        return Objects.equals(arguments, TotalArguments.WITH_GROUP.get(function.toUpperCase(Locale.ROOT)));
    }

    /** Where `source` gives this group to a total, as in Total.sum(row["x"], null, "Group"). */
    private static List<StringLiteral> groupArguments(String source, String group) {
        List<StringLiteral> out = new ArrayList<>();
        if (!TOTAL_CALL.matcher(source).find()) return out;
        CompilerEnvirons env = new CompilerEnvirons();
        Context cx = Context.enter();
        try {
            cx.setLanguageVersion(Context.VERSION_ES6);
            env.initFromContext(cx);
            new Parser(env, env.getErrorReporter()).parse(source, "expression", 1).visit(node -> {
                if (node instanceof FunctionCall call && call.getTarget() instanceof PropertyGet target
                    && target.getTarget() instanceof Name object && "Total".equals(object.getIdentifier())
                    && endsWithGroup(target.getProperty().getIdentifier(), call.getArguments().size())
                    && call.getArguments().getLast() instanceof StringLiteral s && group.equals(s.getValue())) out.add(s);
                return true;
            });
        } catch (EvaluatorException ignored) {
            // Not valid code: nothing to find
        } finally {
            Context.exit();
        }
        return out;
    }

    static List<Place> places(DesignElementHandle h) {
        return expressions(h).stream().map(Labelled::place).toList();
    }

    static List<Found> found(DesignElementHandle h) {
        return expressions(h).stream().map(e -> new Found(e.property(), e.place())).toList();
    }

    /** Every JavaScript expression of an element, also those inside its lists: bindings, filters, sorts, rules... */
    private static List<Labelled> expressions(DesignElementHandle h) {
        List<Labelled> out = new ArrayList<>();
        for (Iterator<?> it = h.getPropertyIterator(); it.hasNext();) {
            PropertyHandle p = (PropertyHandle) it.next();
            if (!p.isLocal()) continue;
            String name = p.getDefn().getName();
            String label = "#" + h.getID() + " " + name;
            if (isSingleEntry(p.getDefn())) {
                if (p.getValue() instanceof Structure s) addFields(out, label, name, s.getHandle(p));
            } else if (p.getDefn().getTypeCode() == IPropertyType.STRUCT_TYPE) {
                for (Iterator<?> entries = p.iterator(); entries.hasNext();) {
                    if (entries.next() instanceof StructureHandle entry) addFields(out, label, name, entry);
                }
            } else {
                addPlace(out, label, name, find(h, name));
            }
        }
        return out;
    }

    private static void addFields(List<Labelled> out, String label, String property, StructureHandle entry) {
        String own = entry instanceof ComputedColumnHandle c ? label(c) : label;
        for (Iterator<?> it = entry.iterator(); it.hasNext();) {
            if (!(it.next() instanceof MemberHandle field)) continue;
            if (field.getDefn().getTypeCode() == IPropertyType.STRUCT_TYPE) {
                for (Iterator<?> parts = field.iterator(); parts != null && parts.hasNext();) {
                    if (parts.next() instanceof StructureHandle part) addFields(out, own, property, part);
                }
            } else {
                addPlace(out, own, property, find(entry, field.getDefn().getName()));
            }
        }
    }

    private static void addPlace(List<Labelled> out, String label, String property, Place place) {
        if (place == null) return;
        int count = isExpressionList(place.handle().getDefn())
            ? place.handle().getListValue() == null ? 0 : place.handle().getListValue().size() : -1;
        if (count < 0) {
            if (place.text() != null && !ExpressionType.CONSTANT.equals(place.type())) out.add(new Labelled(label, property, place));
            return;
        }
        for (int i = 0; i < count; i++) {
            Place one = inList(place.handle(), i);
            if (one.text() != null && !ExpressionType.CONSTANT.equals(one.type())) out.add(new Labelled(label, property, one));
        }
    }

    // ---- Syntax check -------------------------------------------------------

    /** Parses with the engine's own parser. The code is never run. */
    static Map<String, Object> check(String source) {
        if (source == null || source.isBlank()) throw new IllegalArgumentException("An expression is required.");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("valid", true);
        ErrorReporter reporter = new ErrorReporter() {
            @Override
            public void warning(String message, String name, int line, String code, int column) {}

            @Override
            public void error(String message, String name, int line, String code, int column) {
                // The first error is the cause, the next ones often follow from it
                if (Boolean.FALSE.equals(out.put("valid", false))) return;
                out.put("line", line);
                out.put("column", column);
                out.put("message", message);
            }

            @Override
            public EvaluatorException runtimeError(String message, String name, int line, String code, int column) {
                return new EvaluatorException(message, name, line, code, column);
            }
        };
        CompilerEnvirons env = new CompilerEnvirons();
        Context cx = Context.enter();
        try {
            // The version BIRT runs reports with
            cx.setLanguageVersion(Context.VERSION_ES6);
            env.initFromContext(cx);
            new Parser(env, reporter).parse(source, "expression", 1);
        } catch (EvaluatorException e) {
            if (Boolean.TRUE.equals(out.get("valid"))) {
                reporter.error(e.details(), null, e.lineNumber(), null, e.columnNumber());
            }
        } finally {
            Context.exit();
        }
        return out;
    }

    // ---- What an expression may use -----------------------------------------

    /** Rows read at a place: those of `item`, or directly those of `dataSet` when `item` is null. */
    record Scope(ReportItemHandle item, DataSetHandle dataSet) {}

    /** The nearest item with rows of its own, one `_outer` level each: a list, or an item with data or bindings. */
    static ReportItemHandle rowsOwner(DesignElementHandle from) {
        for (DesignElementHandle h = from; h != null; h = h.getContainer()) {
            if (h instanceof ListingHandle || h instanceof ReportItemHandle item && (hasOwnData(item)
                || item.getDataBindingReference() != null || item.columnBindingsIterator().hasNext())) return (ReportItemHandle) h;
        }
        return null;
    }

    static boolean hasOwnData(ReportItemHandle item) {
        return item.getDataSet() != null || item.getCube() != null;
    }

    static Scope scopeOf(DesignElementHandle h, String property) {
        if (h instanceof DataSetHandle dsh) {
            return new Scope(null, "parameters".equals(property) ? null : dsh);
        }
        if (h instanceof AbstractScalarParameterHandle param) {
            boolean fromRows = !property.startsWith("defaultValue") && param.getDataSetName() != null;
            return new Scope(null, fromRows ? param.getModuleHandle().findDataSet(param.getDataSetName()) : null);
        }
        ReportItemHandle item = rowsOwner(h);
        // Data set parameters are computed before the query of their own item
        if (item == h && "paramBindings".equals(property)) item = rowsOwner(h.getContainer());
        return new Scope(item, item == null ? null : dataSetOf(item));
    }

    private static DataSetHandle dataSetOf(DesignElementHandle from) {
        for (DesignElementHandle h = from; h != null; h = h.getContainer()) {
            if (h instanceof ReportItemHandle item) {
                if (item.getDataSet() != null) return item.getDataSet();
                if (item.getDataBindingReference() != null) return dataSetOf(item.getDataBindingReference());
            }
        }
        return null;
    }

    /** The item that really has the bindings of this one, which may use those of another by `dataBindingRef`. */
    static ReportItemHandle bindingsOwner(ReportItemHandle item) {
        Set<Long> seen = new HashSet<>();
        ReportItemHandle owner = item;
        while (owner.getDataBindingReference() != null && seen.add(owner.getID())) owner = owner.getDataBindingReference();
        return owner;
    }

    /**
     * Bindings that `row` reads on an item, by name. Without data of its own, an item also sees those of its parent,
     * except the totals: BIRT gives null for them, and only `row._outer` reads them.
     */
    static Map<String, ComputedColumnHandle> bindingsOf(ReportItemHandle item) {
        return bindingsOf(item, new HashSet<>());
    }

    private static Map<String, ComputedColumnHandle> bindingsOf(ReportItemHandle item, Set<Long> seen) {
        Map<String, ComputedColumnHandle> byName = new LinkedHashMap<>();
        if (item == null || !seen.add(item.getID())) return byName;
        // BIRT lists the bindings of the other item as if they were its own
        if (item.getDataBindingReference() != null) return bindingsOf(item.getDataBindingReference(), seen);
        for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
            if (it.next() instanceof ComputedColumnHandle c && c.getName() != null) byName.putIfAbsent(c.getName(), c);
        }
        if (hasOwnData(item)) return byName;
        Map<String, ComputedColumnHandle> parent = bindingsOf(rowsOwner(item.getContainer()), seen);
        parent.keySet().removeAll(totalsOf(parent));
        parent.forEach(byName::putIfAbsent);
        return byName;
    }

    /** Aggregations, and the columns computed from them. */
    private static Set<String> totalsOf(Map<String, ComputedColumnHandle> bindings) {
        Set<String> totals = new HashSet<>();
        for (boolean more = true; more;) {
            more = false;
            for (ComputedColumnHandle c : bindings.values()) {
                if (!totals.contains(c.getName()) && readsTotal(c, totals)) more = totals.add(c.getName());
            }
        }
        return totals;
    }

    private static boolean readsTotal(ComputedColumnHandle c, Set<String> totals) {
        if (c.getAggregateFunction() != null) return true;
        if (c.getExpression() == null) return false;
        if (TOTAL_CALL.matcher(c.getExpression()).find()) return true;
        try {
            for (Object o : ExpressionUtil.extractColumnExpressions(c.getExpression(), ExpressionUtil.ROW_INDICATOR)) {
                IColumnBinding used = (IColumnBinding) o;
                if (used.getOuterLevel() == 0 && totals.contains(used.getResultSetColumnName())) return true;
            }
        } catch (BirtException ignored) {
            // Not valid code: it reads nothing
        }
        return false;
    }

    private static final Pattern TOTAL_CALL = Pattern.compile("\\bTotal\\s*\\.");

    static Map<String, Object> context(
        IDesignEngine engine, ModuleHandle design, DesignElementHandle h, String property, String member, int index
    ) throws BirtException {
        requireKnown(h, property, member);
        Place place = placeOf(h, property, member, index);
        boolean isDefaultValue = h instanceof AbstractScalarParameterHandle && property.startsWith("defaultValue");
        Scope scope = scopeOf(h, property);
        String prefix = null;
        List<Map<String, Object>> columns = new ArrayList<>();

        if (scope.item() != null) {
            boolean crosstab = scope.item().getCube() != null;
            prefix = crosstab ? "data" : "row";
            // A column is listed once, with its shortest reference
            Set<Object> listed = new HashSet<>();
            if ("boundDataColumns".equals(property)) {
                // Skip the binding being defined
                if (entryOf(h, property, index) instanceof ComputedColumnHandle c) listed.add(bindingKey(c));
                if (crosstab) {
                    addCubeFields(columns, scope.item().getCube());
                } else {
                    prefix = "dataSetRow";
                    addDataSetColumns(columns, scope.dataSet(), prefix, null);
                }
            }
            addBindings(columns, scope.item(), crosstab ? "data" : "row", listed);
            String outer = "row";
            for (ReportItemHandle up = rowsOwner(scope.item().getContainer()); up != null; up = rowsOwner(up.getContainer())) {
                outer += "._outer";
                addBindings(columns, up, outer, listed);
            }
        } else if (scope.dataSet() != null) {
            prefix = h instanceof DataSetHandle ? "row" : "dataSetRow";
            // Skip the computed column being defined
            String edited = "computedColumns".equals(property)
                && entryOf(h, property, index) instanceof ComputedColumnHandle c ? c.getName() : null;
            addDataSetColumns(columns, scope.dataSet(), prefix, edited);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("elementId", h.getID());
        out.put("type", place != null && place.type() != null ? place.type()
            : isDefaultValue ? ExpressionType.CONSTANT : ExpressionType.JAVASCRIPT);
        // The dynamic parts of a text are edited inside its whole content
        out.put("value", place != null ? place.text() : "content".equals(property) ? h.getStringProperty(property) : null);
        out.put("prefix", prefix);
        out.put("dataSetId", scope.dataSet() == null ? null : scope.dataSet().getID());
        out.put("columns", columns);
        out.put("parameters", parameters(design));
        out.put("variables", variables(design));
        out.put("functions", functions(engine));
        return out;
    }

    private static void requireKnown(DesignElementHandle h, String property, String member) {
        String name = property.split("\\.", 2)[0];
        IElementPropertyDefn defn = name.isEmpty() ? null : h.getPropertyDefn(name);
        if (defn == null) throw new IllegalArgumentException("Unknown property: \"" + property + "\"");
        if (member == null) return;
        String field = member.split("\\.", 2)[0];
        if (defn.getStructDefn() == null || defn.getStructDefn().getMember(field) == null) {
            throw new IllegalArgumentException("Unknown field of " + property + ": \"" + member + "\"");
        }
    }

    private static Place placeOf(DesignElementHandle h, String property, String member, int index) {
        if (member == null) return find(h, property);
        StructureHandle entry = entryOf(h, property, index);
        return entry == null ? null : find(entry, member);
    }

    /** An entry of a list, or null when it is still being typed in the form. */
    private static StructureHandle entryOf(DesignElementHandle h, String property, int index) {
        PropertyHandle list = h.getPropertyHandle(property);
        if (list == null) return null;
        int i = 0;
        for (Iterator<?> it = list.iterator(); it.hasNext(); i++) {
            if (it.next() instanceof StructureHandle entry && i == index) return entry;
        }
        return null;
    }

    private static Map<String, Object> item(String name, String displayName, String dataType, String insert) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("displayName", displayName);
        m.put("dataType", dataType);
        m.put("insert", insert);
        return m;
    }

    private static String reference(String prefix, String name) {
        return prefix + "[\"" + DataService.escapeJsString(name) + "\"]";
    }

    private static void addDataSetColumns(List<Map<String, Object>> out, DataSetHandle dataSet, String prefix, String except) {
        if (dataSet == null) return;
        for (Map<String, Object> c : DataService.extractDataSetColumns(dataSet)) {
            String name = String.valueOf(c.get("name"));
            if (name.equals(except)) continue;
            Map<String, Object> m = item(name, (String) c.get("displayName"), (String) c.get("dataType"), reference(prefix, name));
            m.put("origin", dataSet.getName());
            out.add(m);
        }
    }

    private static Object bindingKey(ComputedColumnHandle c) {
        // Reached through an item that uses the bindings of another, it is still the same binding
        long owner = c.getElementHandle() instanceof ReportItemHandle item ? bindingsOwner(item).getID() : c.getElementHandle().getID();
        return List.of(owner, c.getName());
    }

    private static void addBindings(List<Map<String, Object>> out, ReportItemHandle item, String prefix, Set<Object> listed) {
        for (ComputedColumnHandle c : bindingsOf(item).values()) {
            if (!listed.add(bindingKey(c))) continue;
            DesignElementHandle owner = c.getElementHandle();
            Map<String, Object> m = item(c.getName(), c.getDisplayName(), c.getDataType(), reference(prefix, c.getName()));
            m.put("origin", owner.getName() != null ? owner.getName() : owner.getDefn().getName() + " #" + owner.getID());
            out.add(m);
        }
    }

    private static void addCubeFields(List<Map<String, Object>> out, CubeHandle cube) {
        for (Object d : cube.getContents(CubeHandle.DIMENSIONS_PROP)) {
            if (!(d instanceof DimensionHandle dim) || dim.getDefaultHierarchy() == null) continue;
            for (Object l : dim.getDefaultHierarchy().getContents(HierarchyHandle.LEVELS_PROP)) {
                if (!(l instanceof LevelHandle level)) continue;
                Map<String, Object> m = item(level.getName(), null, level.getDataType(),
                    reference(reference("dimension", dim.getName()), level.getName()));
                m.put("origin", cube.getName());
                out.add(m);
            }
        }
        for (Object g : cube.getContents(CubeHandle.MEASURE_GROUPS_PROP)) {
            if (!(g instanceof MeasureGroupHandle group)) continue;
            for (Object o : group.getContents(MeasureGroupHandle.MEASURES_PROP)) {
                if (!(o instanceof MeasureHandle measure)) continue;
                Map<String, Object> m = item(measure.getName(), null, measure.getDataType(), reference("measure", measure.getName()));
                m.put("origin", cube.getName());
                out.add(m);
            }
        }
    }

    private static List<Map<String, Object>> parameters(ModuleHandle design) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : design.getFlattenParameters()) {
            if (!(o instanceof AbstractScalarParameterHandle p)) continue;
            out.add(item(p.getName(), p.getPromptText(), p.getDataType(), reference("params", p.getName()) + ".value"));
        }
        return out;
    }

    private static List<Map<String, Object>> variables(ModuleHandle design) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (VariableElementHandle v : pageVariables(design)) {
            out.add(item(v.getName(), null, v.getType(), reference("vars", v.getName())));
        }
        return out;
    }

    private static Map<String, Object> function(String group, String name, String args, String description, String call) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("group", group);
        m.put("name", name);
        m.put("signature", name + "(" + args + ")");
        m.put("description", description == null ? "" : description.strip());
        m.put("insert", call + "()");
        return m;
    }

    private static List<Map<String, Object>> functions(IDesignEngine engine) throws BirtException {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : engine.getMetaData().getClass("Total").getMethods()) {
            IMethodInfo method = (IMethodInfo) o;
            // "Class.Total.runningSum": the metadata name itself is not the script name
            String name = method.getDisplayNameKey().substring(method.getDisplayNameKey().lastIndexOf('.') + 1);
            out.add(function("Total", name, "expression, filter, group", method.getToolTip(), "Total." + name));
        }
        for (String group : FUNCTION_GROUPS) {
            for (IScriptFunctionCategory category : FunctionProvider.getCategories()) {
                if (!group.equals(category.getName())) continue;
                for (IScriptFunction f : category.getFunctions()) {
                    if (!f.isVisible() || f.isConstructor()) continue;
                    StringJoiner args = new StringJoiner(", ");
                    for (IScriptFunctionArgument a : f.getArguments()) args.add(a.isOptional() ? a.getName() + "?" : a.getName());
                    out.add(function(group, f.getName(), args.toString(), f.getDescription(), group + "." + f.getName()));
                }
            }
        }
        for (String[] f : new String[][] {
            {"getParameterValue", "name", "Value of a report parameter"},
            {"getParameterDisplayText", "name", "Displayed text of a report parameter"},
            {"getPageVariable", "name", "Value of a page variable"},
            {"getGlobalVariable", "name", "Value stored by a script of the report"},
            {"getPersistentGlobalVariable", "name", "Value stored by a script, also kept in the report document"},
            {"getMessage", "key", "Text of the report's resource file"},
            {"getOutputFormat", "", "Output format, such as pdf or html"},
            {"getLocale", "", "Language of the reader"},
            {"getAppContext", "", "Objects given by the application that runs the report"},
        }) out.add(function("reportContext", f[0], f[1], f[2], "reportContext." + f[0]));
        for (String[] f : new String[][] {
            {"I18n", "get", "key", "Axelor translation of a key", "Packages.com.axelor.i18n.I18n.get"},
            {"ImageTool", "getImageBytes", "metaFileId, original", "Axelor image of a file", "Packages.com.axelor.report.tool.ImageTool.getImageBytes"},
        }) {
            Map<String, Object> m = function(f[0], f[1], f[2], f[3], f[4]);
            m.put("axelorOnly", true);
            out.add(m);
        }
        return out;
    }
}
