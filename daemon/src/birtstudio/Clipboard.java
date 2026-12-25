package birtstudio;

import org.eclipse.birt.core.data.ExpressionUtil;
import org.eclipse.birt.core.data.IColumnBinding;
import org.eclipse.birt.core.exception.BirtException;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.core.IDesignElement;
import org.eclipse.birt.report.model.core.Module;
import org.eclipse.birt.report.model.util.ContentIterator;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * An element copied from one report to paste it in another. What it needs from its report is noted while that report is
 * open: when the other one lacks some of it, nothing is pasted, and the page says what is missing.
 */
final class Clipboard {
    private static final Pattern PARAMS = Pattern.compile("\\bparams\\s*\\[\\s*([\"'])(.*?)\\1\\s*\\]");

    /** What the copied items read from one data set. */
    private record Source(String query, Set<String> columns, Set<String> parameters) {}

    private static Clipboard kept;

    final String id = UUID.randomUUID().toString();
    private final IDesignElement copy;
    private final Map<String, Source> dataSets = new LinkedHashMap<>();
    private final Set<String> styles = new LinkedHashSet<>();
    private final Set<String> images = new LinkedHashSet<>();
    private final Set<String> parameters = new LinkedHashSet<>();
    private final Set<String> others = new LinkedHashSet<>();
    /** The columns each element shows, in the order of the elements */
    private final List<Set<String>> rows = new ArrayList<>();

    private Clipboard(DesignElementHandle h) {
        copy = h.copy();
        for (DesignElementHandle e : withContents(h)) {
            note(e);
            Set<String> shown = columnsOf(e);
            shown.retainAll(known(e));
            rows.add(shown);
        }
    }

    static String keep(DesignElementHandle h) {
        kept = new Clipboard(h);
        return kept.id;
    }

    static Clipboard get(Object id) {
        if (kept == null || !kept.id.equals(id)) throw new References.Question("COPY_GONE", "Copy the element again: it is no longer kept.", "");
        return kept;
    }

    IDesignElement fresh(ReportDesignHandle into) {
        return copy.getHandle(into.getModule()).copy();
    }

    private static List<DesignElementHandle> withContents(DesignElementHandle h) {
        Module module = h.getModule();
        List<DesignElementHandle> out = new ArrayList<>(List.of(h));
        new ContentIterator(module, h.getElement()).forEachRemaining(e -> out.add(e.getHandle(module)));
        return out;
    }

    private void note(DesignElementHandle e) {
        if (e.getExtends() != null) others.add(e.getExtends().getQualifiedName());
        if (isLocal(e, "style")) styles.add(e.getStringProperty("style"));
        if (isLocal(e, "cube")) others.add(e.getStringProperty("cube"));
        if (e instanceof ImageHandle image && "embed".equalsIgnoreCase(image.getSource()) && image.getImageName() != null) images.add(image.getImageName());
        for (String text : textsOf(e)) for (Matcher m = PARAMS.matcher(text); m.find();) parameters.add(m.group(2));
        if (!(e instanceof ReportItemHandle item) || !isLocal(e, "dataSet")) {
            // Its columns come from the item around it, seen before it
            if (e instanceof ReportItemHandle item && ExpressionService.scopeOf(e, "").dataSet() instanceof DataSetHandle d && dataSets.containsKey(d.getName())) {
                dataSets.get(d.getName()).columns().addAll(dataSetColumns(item));
            }
            return;
        }
        String name = e.getStringProperty("dataSet");
        Source source = dataSets.computeIfAbsent(name, n -> new Source(queryOf(e.getModuleHandle().findDataSet(n)), new LinkedHashSet<>(), new LinkedHashSet<>()));
        source.columns().addAll(dataSetColumns(item));
        for (Iterator<?> it = item.paramBindingsIterator(); it.hasNext();) {
            if (it.next() instanceof ParamBindingHandle p && p.getParamName() != null) source.parameters().add(p.getParamName());
        }
    }

    /** What the open report lacks for this copy, by kind. */
    void requireAll(ReportDesignHandle report) {
        Map<String, List<String>> missing = new LinkedHashMap<>();
        for (Map.Entry<String, Source> need : dataSets.entrySet()) {
            DataSetHandle found = report.findDataSet(need.getKey());
            if (found == null) add(missing, "dataSet", need.getKey());
            else if (!fits(need.getValue(), found)) add(missing, "otherDataSet", need.getKey());
        }
        for (String s : styles) if (report.findStyle(s) == null) add(missing, "style", s);
        for (String s : images) if (report.findImage(s) == null) add(missing, "image", s);
        for (String s : parameters) if (report.findParameter(s) == null) add(missing, "parameter", s);
        for (String s : others) add(missing, "other", s);
        refuse(missing);
    }

    /** Once pasted: every column shown in the first report must be known here. */
    void requireColumns(DesignElementHandle pasted) {
        Map<String, List<String>> missing = new LinkedHashMap<>();
        List<DesignElementHandle> elements = withContents(pasted);
        for (int i = 0; i < Math.min(rows.size(), elements.size()); i++) {
            Set<String> known = known(elements.get(i));
            for (String name : rows.get(i)) if (!known.contains(name)) add(missing, "column", name);
        }
        refuse(missing);
    }

    private static void add(Map<String, List<String>> missing, String kind, String name) {
        List<String> names = missing.computeIfAbsent(kind, k -> new ArrayList<>());
        if (!names.contains(name)) names.add(name);
    }

    private static void refuse(Map<String, List<String>> missing) {
        if (!missing.isEmpty()) throw new References.Question("PASTE_MISSING", "Not pasted: this report lacks what the copy needs: " + missing, missing);
    }

    /** The same query, or at least the columns and parameters the copy reads. */
    private static boolean fits(Source need, DataSetHandle found) {
        Set<String> parameters = new HashSet<>();
        for (Iterator<?> it = found.parametersIterator(); it.hasNext();) if (it.next() instanceof DataSetParameterHandle p) parameters.add(p.getName());
        if (!parameters.containsAll(need.parameters())) return false;
        if (need.query() != null && need.query().equals(queryOf(found))) return true;
        Set<Object> columns = new HashSet<>();
        for (Map<String, Object> c : DataService.extractDataSetColumns(found)) columns.add(c.get("name"));
        return columns.containsAll(need.columns());
    }

    private static String queryOf(DataSetHandle dataSet) {
        return dataSet instanceof OdaDataSetHandle oda ? oda.getQueryText() : null;
    }

    private static boolean isLocal(DesignElementHandle e, String property) {
        return e.getPropertyDefn(property) != null && e.getPropertyHandle(property).isLocal() && e.getStringProperty(property) != null;
    }

    private static List<String> textsOf(DesignElementHandle e) {
        List<String> out = new ArrayList<>();
        for (ExpressionService.Place place : ExpressionService.places(e)) out.add(place.text());
        for (var method : e.getDefn().getMethods()) {
            PropertyHandle script = e.getPropertyHandle(method.getName());
            if (script != null && script.isLocal() && script.getStringValue() != null) out.add(script.getStringValue());
        }
        if (e instanceof TextItemHandle text && text.getContent() != null) {
            for (Matcher m = ExpressionService.VALUE_OF.matcher(text.getContent()); m.find();) out.add(m.group(2));
        }
        return out;
    }

    private static Set<String> dataSetColumns(ReportItemHandle item) {
        Set<String> out = new LinkedHashSet<>();
        for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
            if (it.next() instanceof ComputedColumnHandle c && c.getExpression() != null) out.addAll(names(c.getExpression(), ExpressionUtil.DATASET_ROW_INDICATOR));
        }
        return out;
    }

    private static Set<String> columnsOf(DesignElementHandle e) {
        Set<String> out = new LinkedHashSet<>();
        if (e instanceof DataItemHandle data && data.getResultSetColumn() != null) out.add(data.getResultSetColumn());
        for (String text : textsOf(e)) out.addAll(names(text, ExpressionUtil.ROW_INDICATOR));
        return out;
    }

    private static Set<String> known(DesignElementHandle e) {
        ReportItemHandle item = ExpressionService.scopeOf(e, "").item();
        return item == null ? Set.of() : ExpressionService.bindingsOf(item).keySet();
    }

    private static Set<String> names(String code, String object) {
        Set<String> out = new LinkedHashSet<>();
        try {
            for (Object o : ExpressionUtil.extractColumnExpressions(code, object)) {
                if (o instanceof IColumnBinding c && c.getOuterLevel() == 0) out.add(c.getResultSetColumnName());
            }
        } catch (BirtException ignored) {
            // Not valid code: nothing to find
        }
        return out;
    }
}
