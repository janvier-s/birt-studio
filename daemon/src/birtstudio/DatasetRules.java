package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.report.model.api.elements.structures.ComputedColumn;
import org.eclipse.birt.report.model.api.elements.structures.FilterCondition;
import org.eclipse.birt.report.model.api.metadata.IChoiceSet;

import java.util.*;

/** What a data set does with its rows after the query: the columns it computes, and the rows it keeps. */
final class DatasetRules {
    private static final Set<String> TYPES = Set.of("string", "integer", "float", "decimal", "date-time", "date", "time", "boolean");
    private static final Set<String> NO_VALUE = Set.of(
        DesignChoiceConstants.FILTER_OPERATOR_NULL, DesignChoiceConstants.FILTER_OPERATOR_NOT_NULL,
        DesignChoiceConstants.FILTER_OPERATOR_TRUE, DesignChoiceConstants.FILTER_OPERATOR_FALSE);
    private static final Set<String> TWO_VALUES = Set.of(
        DesignChoiceConstants.FILTER_OPERATOR_BETWEEN, DesignChoiceConstants.FILTER_OPERATOR_NOT_BETWEEN);

    private DatasetRules() {}

    static List<Map<String, Object>> computedColumns(DataSetHandle ds) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Iterator<?> it = ds.computedColumnsIterator(); it != null && it.hasNext();) {
            if (!(it.next() instanceof ComputedColumnHandle c)) continue;
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("name", c.getName());
            one.put("dataType", DataService.normalizeDataType(c.getDataType()));
            one.put("expression", formula(c).text());
            one.put("aggregateFunction", c.getAggregateFunction());
            one.put("aggregateOn", c.getAggregateOn());
            one.put("filterExpression", c.getFilterExpression());
            out.add(one);
        }
        return out;
    }

    static List<Map<String, Object>> filters(DataSetHandle ds) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Iterator<?> it = ds.filtersIterator(); it != null && it.hasNext();) {
            if (!(it.next() instanceof FilterConditionHandle f)) continue;
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("expr", f.getExpr());
            one.put("operator", f.getOperator());
            one.put("value1", value1(f));
            one.put("value2", f.getValue2());
            out.add(one);
        }
        return out;
    }

    /** Several values, as the designer of Eclipse stores them for "is one of", are shown as one list */
    private static String value1(FilterConditionHandle f) {
        List<?> all = f.getValue1List();
        if (all == null || all.size() < 2) return f.getValue1();
        StringJoiner out = new StringJoiner(", ", "[", "]");
        for (Object o : all) out.add(o instanceof Expression e ? e.getStringExpression() : String.valueOf(o));
        return out.toString();
    }

    /** With a total, the formula may be an argument of it. */
    private static ExpressionService.Place formula(ComputedColumnHandle c) {
        ExpressionService.Place argument = ExpressionService.find(c, "arguments.Expression");
        return argument != null ? argument : ExpressionService.find(c, "expression");
    }

    /** One undo step. Gives the place of the column in the list. */
    static int changeColumn(DataSetHandle ds, Map<String, Object> body) throws Exception {
        PropertyHandle list = ds.getPropertyHandle(DataSetHandle.COMPUTED_COLUMNS_PROP);
        String op = String.valueOf(body.get("op"));
        return inOneStep(ds, "Computed Column", () -> {
            if ("add".equals(op)) {
                String name = nameOf(ds, body.get("name"), null);
                ComputedColumn column = StructureFactory.createComputedColumn();
                column.setName(name);
                column.setDataType(typeOf(body.get("dataType") == null ? "string" : body.get("dataType")));
                list.addItem(column);
                int index = size(list) - 1;
                fill((ComputedColumnHandle) list.getAt(index), body);
                return index;
            }
            int index = indexOf(list, body);
            ComputedColumnHandle column = (ComputedColumnHandle) list.getAt(index);
            String old = column.getName();
            if ("remove".equals(op)) {
                list.removeItem(index);
                forget(ds, old, null);
                return index;
            }
            requireOp(op, "update");
            if (body.containsKey("name")) {
                String name = nameOf(ds, body.get("name"), old);
                if (!name.equals(old)) {
                    Renames.followColumn(ds, old, name);
                    column.setName(name);
                    forget(ds, old, name);
                }
            }
            if (body.get("dataType") != null) column.setDataType(typeOf(body.get("dataType")));
            fill(column, body);
            return index;
        });
    }

    private static void fill(ComputedColumnHandle column, Map<String, Object> body) throws Exception {
        if (body.containsKey("expression")) write(formula(column), body.get("expression"));
        if (body.containsKey("aggregateFunction")) {
            String function = text(body.get("aggregateFunction"));
            // The usual name of the average, which BIRT does not know
            if ("AVG".equalsIgnoreCase(function)) function = "AVE";
            if (!Objects.equals(function, column.getAggregateFunction())) {
                // The options of a function mean nothing to another one: only the formula stays
                String formula = formula(column).text();
                column.clearArgumentList();
                column.setAggregateFunction(function);
                write(ExpressionService.find(column, "expression"), formula);
            }
        }
        if (body.containsKey("aggregateOn")) column.setAggregateOn(text(body.get("aggregateOn")));
        if (body.containsKey("filterExpression")) write(ExpressionService.find(column, "filterExpr"), body.get("filterExpression"));
        Calculations.settle(column);
        boolean counts = "COUNT".equalsIgnoreCase(column.getAggregateFunction());
        if (!counts && text(formula(column).text()) == null) throw new IllegalArgumentException("expression is required.");
    }

    /** One undo step. Gives the place of the filter in the list. */
    static int changeFilter(DataSetHandle ds, Map<String, Object> body) throws Exception {
        PropertyHandle list = ds.getPropertyHandle(DataSetHandle.FILTER_PROP);
        String op = String.valueOf(body.get("op"));
        return inOneStep(ds, "Data Set Filter", () -> {
            if ("add".equals(op)) {
                FilterCondition filter = StructureFactory.createFilterCond();
                filter.setExpr(required(body.get("expr"), "expr"));
                filter.setOperator(operatorOf(list, body.get("operator") == null ? DesignChoiceConstants.FILTER_OPERATOR_EQ : body.get("operator")));
                list.addItem(filter);
                int index = size(list) - 1;
                fill((FilterConditionHandle) list.getAt(index), body);
                return index;
            }
            int index = indexOf(list, body);
            if ("remove".equals(op)) {
                list.removeItem(index);
                return index;
            }
            requireOp(op, "update");
            FilterConditionHandle filter = (FilterConditionHandle) list.getAt(index);
            if (body.containsKey("expr")) write(ExpressionService.find(filter, "expr"), required(body.get("expr"), "expr"));
            if (body.get("operator") != null) filter.setOperator(operatorOf(list, body.get("operator")));
            fill(filter, body);
            return index;
        });
    }

    private static void fill(FilterConditionHandle filter, Map<String, Object> body) throws Exception {
        String operator = filter.getOperator();
        boolean one = !NO_VALUE.contains(operator);
        boolean two = TWO_VALUES.contains(operator);
        // The same text is left alone: it may be several values, or a constant
        if (!one) filter.setValue1((List<?>) null);
        else if (body.containsKey("value1") && !Objects.equals(text(body.get("value1")), value1(filter))) {
            String value = text(body.get("value1"));
            filter.setValue1(value == null ? null : List.of(new Expression(value, ExpressionType.JAVASCRIPT)));
        }
        if (!two) filter.setValue2((String) null);
        else if (body.containsKey("value2")) write(ExpressionService.find(filter, "value2"), body.get("value2"));
        if (one && text(value1(filter)) == null) throw new IllegalArgumentException("value1 is required for the operator " + operator + ".");
        if (two && text(filter.getValue2()) == null) throw new IllegalArgumentException("value2 is required for the operator " + operator + ".");
    }

    // ---- Shared -------------------------------------------------------------

    private interface Change {
        int make() throws Exception;
    }

    private static int inOneStep(DataSetHandle ds, String label, Change change) throws Exception {
        CommandStack cs = ds.getModuleHandle().getCommandStack();
        cs.startTrans(label);
        try {
            int index = change.make();
            cs.commit();
            return index;
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** A new text is JavaScript, whatever the old one was. */
    private static void write(ExpressionService.Place place, Object value) throws Exception {
        String text = text(value);
        if (Objects.equals(text, text(place.text()))) return;
        place.handle().setValue(text == null ? null : new Expression(text, ExpressionType.JAVASCRIPT));
    }

    /** The columns read from the query may list the computed ones too, when Eclipse saved the report. */
    static void forget(DataSetHandle ds, String old, String name) throws Exception {
        List<SimpleValueHandle> lists = new ArrayList<>();
        CachedMetaDataHandle cached = ds.getCachedMetaDataHandle();
        if (cached != null) lists.add(cached.getResultSet());
        for (String property : List.of(DataSetHandle.RESULT_SET_PROP, DataSetHandle.RESULT_SET_HINTS_PROP, DataSetHandle.COLUMN_HINTS_PROP)) {
            if (ds.getPropertyDefn(property) != null) lists.add(ds.getPropertyHandle(property));
        }
        for (SimpleValueHandle list : lists) {
            if (list == null || list.getListValue() == null) continue;
            for (int i = list.getListValue().size() - 1; i >= 0; i--) {
                StructureHandle entry = list.getAt(i);
                MemberHandle column = entry instanceof ResultSetColumnHandle ? entry.getMember("name")
                    : entry instanceof ColumnHintHandle ? entry.getMember("columnName") : null;
                if (column == null || !old.equals(column.getStringValue())) continue;
                if (name == null) list.removeItem(i);
                else column.setValue(name);
            }
        }
    }

    /** The name asked for, when no other column has it, from the query or computed. */
    static String nameOf(DataSetHandle ds, Object given, String own) {
        String name = required(given, "name").trim();
        for (Map<String, Object> c : DataService.extractDataSetColumns(ds)) {
            if (name.equals(c.get("name")) && !name.equals(own)) {
                throw new ExpressionService.Conflict("NAME_TAKEN", "There is already a column named \"" + name + "\" here.", name);
            }
        }
        return name;
    }

    private static String typeOf(Object given) {
        String type = String.valueOf(given);
        if (!TYPES.contains(type)) throw new IllegalArgumentException("dataType must be one of: " + String.join(", ", new TreeSet<>(TYPES)));
        return type;
    }

    private static String operatorOf(PropertyHandle list, Object given) {
        IChoiceSet known = list.getDefn().getStructDefn().getMember(FilterCondition.OPERATOR_MEMBER).getAllowedChoices();
        if (known == null || !known.contains(String.valueOf(given))) throw new IllegalArgumentException("Unknown operator: " + given);
        return String.valueOf(given);
    }

    private static int size(PropertyHandle list) {
        return list.getListValue() == null ? 0 : list.getListValue().size();
    }

    private static int indexOf(PropertyHandle list, Map<String, Object> body) {
        if (!(body.get("index") instanceof Number n) || n.intValue() < 0 || n.intValue() >= size(list)) {
            throw new IllegalArgumentException("index: no entry " + body.get("index") + ".");
        }
        return n.intValue();
    }

    static void requireOp(String op, String known) {
        if (!known.equals(op)) throw new IllegalArgumentException("op must be add, update or remove.");
    }

    static String required(Object value, String field) {
        String text = text(value);
        if (text == null) throw new IllegalArgumentException(field + " is required.");
        return text;
    }

    static String text(Object value) {
        return value == null || String.valueOf(value).isBlank() ? null : String.valueOf(value);
    }
}
