package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.AggregationArgument;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** What a calculation of a table needs besides its column: the text between joined values, the order of a rank. */
final class Calculations {
    private static final String SEPARATOR = "Separator";
    private static final String ASCENDING = "ascending";
    private static final String MAX_LENGTH = "Maxlength";
    /** Without it BIRT stops at 1024 characters, and says nothing */
    private static final String LONGEST = "100000";
    private static final Set<String> WITH_ARGUMENTS = Set.of("COUNTDISTINCT", "FIRST", "LAST", "CONCATENATE", "RANK");

    private Calculations() {}

    /** These give another value on each row: they are shown in the repeated rows, not under the table */
    static boolean onEachRow(String function) {
        return Set.of("RUNNINGSUM", "RANK").contains(function.toUpperCase(java.util.Locale.ROOT));
    }

    /** Null when it is not a plain text: a formula written in Eclipse is left as it is */
    static String separator(ComputedColumnHandle column) {
        AggregationArgumentHandle arg = argument(column, SEPARATOR);
        if (arg == null || arg.getValue() == null) return null;
        try {
            return Json.parse(arg.getValue()) instanceof String text ? text : null;
        } catch (RuntimeException formula) {
            return null;
        }
    }

    /** Null when nothing says it: BIRT then gives the first rank to the smallest value */
    static Boolean ascending(ComputedColumnHandle column) {
        AggregationArgumentHandle arg = argument(column, ASCENDING);
        return arg == null || arg.getValue() == null ? null : Boolean.valueOf(arg.getValue().trim());
    }

    /** Writes `separator` and `ascending`, when they are given, and returns the other fields. */
    static Map<String, Object> setOptions(ComputedColumnHandle column, Map<String, Object> fields) throws Exception {
        if (column == null || !fields.containsKey("separator") && !fields.containsKey(ASCENDING)) return fields;
        if (fields.get("separator") != null) set(column, SEPARATOR, Json.stringify(String.valueOf(fields.get("separator"))));
        if (fields.get(ASCENDING) != null) set(column, ASCENDING, String.valueOf(Boolean.parseBoolean(String.valueOf(fields.get(ASCENDING)))));
        Map<String, Object> rest = new LinkedHashMap<>(fields);
        rest.remove("separator");
        rest.remove(ASCENDING);
        return rest;
    }

    /**
     * As Eclipse writes them: in the older way, BIRT turns the column itself into the type of the result, and refuses
     * to count texts because they are not numbers.
     */
    static void settle(ComputedColumnHandle column) throws Exception {
        if (column == null || column.getAggregateFunction() == null) return;
        String function = column.getAggregateFunction().toUpperCase(java.util.Locale.ROOT);
        if (!WITH_ARGUMENTS.contains(function)) return;
        if (column.getExpression() != null && argument(column, "Expression") == null) nameArguments(column);
        if ("CONCATENATE".equals(function) && argument(column, "Expression") != null && argument(column, MAX_LENGTH) == null) {
            // BIRT reads them by their place: the separator goes before
            if (argument(column, SEPARATOR) == null) set(column, SEPARATOR, "\"\"");
            set(column, MAX_LENGTH, LONGEST);
        }
    }

    private static void nameArguments(ComputedColumnHandle column) throws Exception {
        String formula = column.getExpression();
        // BIRT reads them by their place: the column goes first
        Map<String, String> others = new LinkedHashMap<>();
        for (Iterator<?> it = column.argumentsIterator(); it.hasNext();) {
            if (it.next() instanceof AggregationArgumentHandle arg) others.put(arg.getName(), arg.getValue());
        }
        column.clearArgumentList();
        column.setExpression(null);
        set(column, "Expression", formula);
        for (Map.Entry<String, String> arg : others.entrySet()) set(column, arg.getKey(), arg.getValue());
    }

    private static void set(ComputedColumnHandle column, String name, String formula) throws Exception {
        AggregationArgumentHandle known = argument(column, name);
        if (known != null) {
            known.setValue(formula);
            return;
        }
        AggregationArgument added = new AggregationArgument();
        added.setName(name);
        added.setValue(formula);
        column.addArgument(added);
    }

    private static AggregationArgumentHandle argument(ComputedColumnHandle column, String name) {
        for (Iterator<?> it = column.argumentsIterator(); it.hasNext();) {
            if (it.next() instanceof AggregationArgumentHandle arg && name.equalsIgnoreCase(arg.getName())) return arg;
        }
        return null;
    }
}
