package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.OdaDataSetParameter;
import org.eclipse.birt.report.model.api.elements.structures.ParamBinding;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The questions a report asks (its parameters), and the values its queries wait for (their "?"). */
final class ParameterService {
    private static final Set<String> TYPES = Set.of("string", "integer", "decimal", "float", "boolean", "date", "dateTime", "time");
    /** What BIRT refuses in a name */
    private static final Pattern BAD_NAME = Pattern.compile("[/\\\\.!;,]");
    private static final Pattern ROW_COLUMN = Pattern.compile("\\s*row\\s*\\[\\s*([\"'])((?:\\\\.|(?!\\1).)*)\\1\\s*\\]\\s*");

    private ParameterService() {}

    private static ExpressionService.Conflict refuse(String code, String message) {
        return new ExpressionService.Conflict(code, message);
    }

    // ---- Create -------------------------------------------------------------

    static long create(ReportDesignHandle design, Map<String, Object> body) throws Exception {
        String name = text(body, "name");
        String type = body.get("dataType") == null ? "string" : text(body, "dataType");
        String value = body.get("defaultValue") == null ? "" : String.valueOf(body.get("defaultValue"));
        if (name.isEmpty()) throw refuse("NAME_EMPTY", "A parameter needs a name.");
        if (BAD_NAME.matcher(name).find()) throw refuse("NAME_BAD", "A parameter name cannot contain / \\ . ! ; or ,");
        for (Object o : design.getAllParameters()) {
            if (o instanceof DesignElementHandle p && name.equalsIgnoreCase(p.getName())) {
                throw refuse("NAME_TAKEN", "A parameter is already called \"" + p.getName() + "\".");
            }
        }
        if (!TYPES.contains(type)) throw refuse("TYPE_BAD", "Unknown type: " + type + ". Known: " + String.join(", ", new TreeSet<>(TYPES)));
        if (!value.isEmpty()) checkValue(type, value.strip());

        CommandStack cs = design.getCommandStack();
        cs.startTrans("Create Parameter");
        try {
            ScalarParameterHandle p = design.getElementFactory().newScalarParameter(name);
            design.getParameters().add(p);
            p.setDataType(type);
            p.setValueType("static");
            p.setParamType("simple");
            p.setControlType("boolean".equals(type) ? "check-box" : "text-box");
            p.setIsRequired(Boolean.TRUE.equals(body.get("required")));
            if (Boolean.TRUE.equals(body.get("hidden"))) p.setHidden(true);
            String question = text(body, "promptText");
            if (!question.isEmpty()) p.setPromptText(question);
            if (!value.isEmpty()) p.setDefaultValue("string".equals(type) ? value : value.strip());
            cs.commit();
            return p.getID();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    /** A default value is written the same way in every language, as BIRT reads it. */
    private static void checkValue(String type, String value) {
        try {
            switch (type) {
                case "integer" -> new BigInteger(value);
                case "decimal", "float" -> new BigDecimal(value);
                case "boolean" -> {
                    if (!Set.of("true", "false").contains(value.toLowerCase(Locale.ROOT))) throw new IllegalArgumentException();
                }
                case "date" -> LocalDate.parse(value);
                case "dateTime" -> LocalDateTime.parse(value, DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss").withResolverStyle(ResolverStyle.STRICT));
                case "time" -> LocalTime.parse(value, DateTimeFormatter.ofPattern("HH:mm:ss").withResolverStyle(ResolverStyle.STRICT));
                default -> { }
            }
        } catch (RuntimeException e) {
            throw refuse("VALUE_BAD", "\"" + value + "\" is not a value of type " + type
                + ". Dates are written 2026-12-31, times 23:59:59, decimals 12.5.");
        }
    }

    // ---- The "?" of a query -------------------------------------------------

    /** How many values the query waits for. A "?" in a quoted text or a comment is only text, and "??" is an operator. */
    static int marks(String sql) {
        if (sql == null) return 0;
        int count = 0;
        for (int i = 0; i < sql.length(); i++) {
            char c = sql.charAt(i);
            if (c == '\'' || c == '"' || c == '`') {
                int end = sql.indexOf(c, i + 1);
                if (end < 0) return count;
                i = end;
            } else if (sql.startsWith("--", i)) {
                int end = sql.indexOf('\n', i);
                if (end < 0) return count;
                i = end;
            } else if (sql.startsWith("/*", i)) {
                int end = sql.indexOf("*/", i + 2);
                if (end < 0) return count;
                i = end + 1;
            } else if (sql.startsWith("??", i)) {
                i++;
            } else if (c == '?') {
                count++;
            }
        }
        return count;
    }

    private static List<OdaDataSetParameterHandle> given(OdaDataSetHandle ds) {
        List<OdaDataSetParameterHandle> out = new ArrayList<>();
        for (Iterator<?> it = ds.parametersIterator(); it.hasNext();) {
            if (it.next() instanceof OdaDataSetParameterHandle p && p.isInput()) out.add(p);
        }
        return out;
    }

    /** By place in the query. An old report may not say the place: then the order of the list is the place. */
    private static Map<Integer, OdaDataSetParameterHandle> byPlace(OdaDataSetHandle ds) {
        Map<Integer, OdaDataSetParameterHandle> out = new TreeMap<>();
        int order = 0;
        for (OdaDataSetParameterHandle p : given(ds)) {
            order++;
            Integer place = p.getPosition();
            out.putIfAbsent(place == null || place < 1 ? order : place, p);
        }
        return out;
    }

    /** The "?" of the query that nothing fills yet */
    static int missing(DataSetHandle h) {
        if (!(h instanceof OdaDataSetHandle ds)) return 0;
        int marks = marks(ds.getQueryText());
        if (marks == 0) return 0;
        Set<Integer> places = byPlace(ds).keySet();
        int missing = 0;
        for (int i = 1; i <= marks; i++) if (!places.contains(i)) missing++;
        return missing;
    }

    static int count(DataSetHandle h) {
        return h instanceof OdaDataSetHandle ds ? Math.max(marks(ds.getQueryText()), given(ds).size()) : 0;
    }

    static OdaDataSetHandle queryOf(DesignElementHandle h, long id) {
        if (h instanceof OdaDataSetHandle ds) return ds;
        throw new IllegalArgumentException("Element #" + id + " is not a data set with a query.");
    }

    /** What shows this query inside the row of something else, with what surrounds it */
    private record Inner(ReportItemHandle item, ReportItemHandle around) {}

    private static List<Inner> inner(OdaDataSetHandle ds) {
        List<Inner> out = new ArrayList<>();
        for (DesignElementHandle h : References.everything((ReportDesignHandle) ds.getModuleHandle())) {
            if (!(h instanceof ReportItemHandle item) || item.getDataSet() == null || !ds.getName().equals(item.getDataSet().getName())) continue;
            for (DesignElementHandle up = item.getContainer(); up != null; up = up.getContainer()) {
                if (up instanceof ReportItemHandle around && around.getDataSet() != null) {
                    out.add(new Inner(item, around));
                    break;
                }
            }
        }
        return out;
    }

    private static Map<String, String> columns(ReportItemHandle item) {
        Map<String, String> out = new LinkedHashMap<>();
        for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
            // A total has no value for one row
            if (it.next() instanceof ComputedColumnHandle c && c.getName() != null && c.getAggregateFunction() == null) {
                out.put(c.getName(), c.getDataType() == null ? "any" : c.getDataType());
            }
        }
        return out;
    }

    /** The columns that every place showing this query can give */
    private static Map<String, String> rowColumns(List<Inner> inner) {
        Map<String, String> out = null;
        for (Inner one : inner) {
            Map<String, String> here = columns(one.around());
            if (out == null) out = here;
            else out.keySet().retainAll(here.keySet());
        }
        return out == null ? Map.of() : out;
    }

    private static List<ParamBindingHandle> bindings(ReportItemHandle item, String name) {
        List<ParamBindingHandle> out = new ArrayList<>();
        for (Iterator<?> it = item.paramBindingsIterator(); it.hasNext();) {
            if (it.next() instanceof ParamBindingHandle b && name.equals(b.getParamName())) out.add(b);
        }
        return out;
    }

    static Map<String, Object> inputs(OdaDataSetHandle ds) {
        Map<Integer, OdaDataSetParameterHandle> given = byPlace(ds);
        List<Inner> inner = inner(ds);
        int last = Math.max(marks(ds.getQueryText()), given.keySet().stream().mapToInt(Integer::intValue).max().orElse(0));
        List<Map<String, Object>> list = new ArrayList<>();
        for (int place = 1; place <= last; place++) {
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("position", place);
            OdaDataSetParameterHandle p = given.get(place);
            if (p != null) {
                one.put("name", p.getName());
                Set<String> formulas = new LinkedHashSet<>();
                for (Inner i : inner) for (ParamBindingHandle b : bindings(i.item(), p.getName())) if (b.getExpression() != null) formulas.add(b.getExpression());
                String formula = formulas.isEmpty() ? null : String.join(" | ", formulas);
                Matcher column = formula == null || formulas.size() > 1 ? null : ROW_COLUMN.matcher(formula);
                if (column != null && column.matches()) one.put("column", column.group(2).replaceAll("\\\\(.)", "$1"));
                else if (formula != null) one.put("formula", formula);
                else if (p.getParamName() != null && !p.getParamName().isEmpty()) one.put("parameter", p.getParamName());
                else if (p.getDefaultValue() != null) one.put("formula", p.getDefaultValue());
            }
            list.add(one);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("inputs", list);
        List<Map<String, Object>> columns = new ArrayList<>();
        rowColumns(inner).forEach((name, type) -> columns.add(Map.of("name", name, "dataType", type)));
        out.put("columns", columns);
        return out;
    }

    /** Each entry: {position, parameter} or {position, column}. The places that are not named stay as they are. */
    static void setInputs(OdaDataSetHandle ds, Object asked) throws Exception {
        if (!(asked instanceof List<?> entries) || entries.isEmpty()) throw new IllegalArgumentException("inputs: a list of {position, parameter} or {position, column}.");
        ReportDesignHandle design = (ReportDesignHandle) ds.getModuleHandle();
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Connect Query");
        try {
            for (Object o : entries) {
                if (!(o instanceof Map<?, ?> entry) || !(entry.get("position") instanceof Number place)) throw new IllegalArgumentException("position is required.");
                connect(design, ds, place.intValue(), entry.get("parameter"), entry.get("column"));
            }
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static void connect(ReportDesignHandle design, OdaDataSetHandle ds, int place, Object parameter, Object column) throws Exception {
        OdaDataSetParameterHandle p = byPlace(ds).get(place);
        if (p == null && (place < 1 || place > marks(ds.getQueryText()))) throw refuse("NO_INPUT", "The query has no \"?\" number " + place + ".");
        if ((parameter == null) == (column == null)) throw new IllegalArgumentException("Give a parameter or a column.");
        List<Inner> inner = inner(ds);
        String type;
        if (parameter != null) {
            if (!(design.findParameter(String.valueOf(parameter)) instanceof ScalarParameterHandle asked)) {
                throw refuse("NO_PARAMETER", "The report has no parameter called \"" + parameter + "\".");
            }
            type = asked.getDataType();
        } else {
            if (inner.isEmpty()) throw refuse("NO_ROW", "No table shows this query inside the row of another table yet.");
            type = rowColumns(inner).get(String.valueOf(column));
            if (type == null) throw refuse("NO_COLUMN", "The surrounding table has no column called \"" + column + "\".");
        }
        if (p == null) p = add(ds, place);
        p.setDataType(DataService.normalizeDataType(type));
        p.setParamName(parameter == null ? null : String.valueOf(parameter));
        // A value given by a table wins over the parameter: it must go, or be the only one
        for (Inner one : inner) {
            for (ParamBindingHandle old : bindings(one.item(), p.getName())) old.drop();
            if (column == null) continue;
            ParamBinding b = StructureFactory.createParamBinding();
            b.setParamName(p.getName());
            b.setExpression("row[" + ExpressionService.quoted(String.valueOf(column), '"') + "]");
            one.item().getPropertyHandle(ReportItemHandle.PARAM_BINDINGS_PROP).addItem(b);
        }
    }

    private static OdaDataSetParameterHandle add(OdaDataSetHandle ds, int place) throws Exception {
        Set<String> names = new HashSet<>();
        for (Iterator<?> it = ds.parametersIterator(); it.hasNext();) if (it.next() instanceof DataSetParameterHandle one) names.add(one.getName());
        String name = "param_" + place;
        for (int n = 2; names.contains(name); n++) name = "param_" + place + "_" + n;
        OdaDataSetParameter p = StructureFactory.createOdaDataSetParameter();
        p.setName(name);
        p.setPosition(place);
        p.setIsInput(true);
        p.setIsOutput(false);
        PropertyHandle list = ds.getPropertyHandle(DataSetHandle.PARAMETERS_PROP);
        // In the order of the query
        int at = 0;
        for (Map.Entry<Integer, OdaDataSetParameterHandle> e : byPlace(ds).entrySet()) if (e.getKey() < place) at++;
        list.insertItem(p, at);
        return byPlace(ds).get(place);
    }

    private static String text(Map<String, Object> body, String key) {
        return body.get(key) == null ? "" : String.valueOf(body.get(key)).strip();
    }
}
