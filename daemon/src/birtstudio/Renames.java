package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.DimensionJoinCondition;
import org.eclipse.birt.report.model.api.elements.structures.HighlightRule;
import org.eclipse.birt.report.model.api.elements.structures.JoinCondition;
import org.eclipse.birt.report.model.api.elements.structures.LevelAttribute;
import org.eclipse.birt.report.model.api.elements.structures.ParamBinding;
import org.eclipse.birt.report.model.api.elements.structures.TOC;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;
import org.eclipse.birt.report.model.api.metadata.IPropertyType;
import org.eclipse.birt.report.model.api.olap.*;
import org.eclipse.birt.report.model.api.olap.DimensionHandle;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Renames a style, a data set, a part of a cube or a column binding everywhere it is used, and tells first how many places change. */
final class Renames {
    private Renames() {}

    /** The places that name the old one. With `rewrite`, they are changed on the way. */
    private static final class Tally {
        final boolean rewrite;
        final Set<Long> ids = new LinkedHashSet<>();
        int count;

        Tally(boolean rewrite) {
            this.rewrite = rewrite;
        }

        void add(DesignElementHandle h, int places) {
            if (places == 0) return;
            ids.add(h.getID());
            count += places;
        }
    }

    private interface Walk {
        void on(Tally tally) throws Exception;
    }

    static boolean concerns(DesignElementHandle h) {
        return h instanceof SharedStyleHandle || h instanceof DataSetHandle || isCubePart(h);
    }

    /** What would change, without changing it. */
    static Map<String, Object> preview(DesignElementHandle h, String name) throws Exception {
        return detail(h.getName(), name, count(walkOf(h, h.getName(), name)), predefined(h));
    }

    static Map<String, Object> previewBinding(ReportItemHandle item, String old, String name) throws Exception {
        ReportItemHandle owner = ExpressionService.bindingsOwner(item);
        requireBinding(owner, old, name);
        return detail(old, name, count(t -> binding(owner, old, name, t)), false);
    }

    /** `ask`: the page wants to show the number of changes first, when there is any. */
    static void ask(DesignElementHandle h, String name) throws Exception {
        if (h.getName() == null || h.getName().equals(name)) return;
        question(preview(h, name));
    }

    static void askBinding(ReportItemHandle owner, String old, String name) throws Exception {
        if (old.equals(name)) return;
        question(previewBinding(owner, old, name));
    }

    private static void question(Map<String, Object> detail) {
        int count = (Integer) detail.get("count");
        if (count == 0 && !Boolean.TRUE.equals(detail.get("byName"))) return;
        throw new References.Question("RENAME_USES", "\"" + detail.get("name") + "\" is used in " + count + " place(s). Nothing was renamed yet.", detail);
    }

    private static Map<String, Object> detail(String old, String name, Tally tally, boolean byName) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("name", old);
        out.put("newName", name);
        out.put("count", tally.count);
        out.put("ids", List.copyOf(tally.ids));
        // A style such as "table-header" works by its name alone: with another one, it no longer applies by itself
        if (byName) out.put("byName", true);
        return out;
    }

    private static boolean predefined(DesignElementHandle h) {
        return h instanceof SharedStyleHandle && StyleService.isPredefined(h.getName());
    }

    /** In one undo step. Gives the number of places that followed. */
    static int rename(DesignElementHandle h, String name) throws Exception {
        String old = h.getName();
        if (old == null || old.equals(name)) return 0;
        ReportDesignHandle design = (ReportDesignHandle) h.getModuleHandle();
        Walk walk = walkOf(h, old, name);
        int count = count(walk).count;
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Rename everywhere");
        try {
            h.setName(name);
            // BIRT follows some of them by itself: this finds the ones that still have the old name
            walk.on(new Tally(true));
            cs.commit();
            return count;
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** Through an item that uses the bindings of another, it is the binding of the other that is renamed, for both. */
    static int renameBinding(ReportItemHandle item, String old, String name) throws Exception {
        ReportItemHandle owner = ExpressionService.bindingsOwner(item);
        ComputedColumnHandle column = requireBinding(owner, old, name);
        if (old.equals(name)) return 0;
        CommandStack cs = owner.getModuleHandle().getCommandStack();
        cs.startTrans("Rename everywhere");
        try {
            int count = follow(owner, old, name);
            column.setName(name);
            cs.commit();
            return count;
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** While the binding still has its old name: what `row` means is read from it. */
    static int follow(ReportItemHandle owner, String old, String name) throws Exception {
        Tally tally = new Tally(true);
        binding(owner, old, name, tally);
        return tally.count;
    }

    private static ComputedColumnHandle requireBinding(ReportItemHandle owner, String old, String name) {
        ComputedColumnHandle column = null;
        for (Iterator<?> it = owner.columnBindingsIterator(); it.hasNext();) {
            if (!(it.next() instanceof ComputedColumnHandle c)) continue;
            if (old.equals(c.getName())) column = c;
            else if (name.equals(c.getName())) throw new ExpressionService.Conflict("NAME_TAKEN", "There is already a column named \"" + name + "\" here.", name);
        }
        if (column == null) throw new IllegalArgumentException("No column binding named \"" + old + "\" on #" + owner.getID() + ".");
        if (name.isBlank()) throw new IllegalArgumentException("A name is required.");
        return column;
    }

    private static Tally count(Walk walk) throws Exception {
        Tally tally = new Tally(false);
        walk.on(tally);
        return tally;
    }

    private static Walk walkOf(DesignElementHandle h, String old, String name) {
        ReportDesignHandle design = (ReportDesignHandle) h.getModuleHandle();
        if (h instanceof SharedStyleHandle) return t -> style(design, old, name, t);
        if (h instanceof DataSetHandle) return t -> dataSet(design, h, old, name, t);
        if (isCubePart(h)) return t -> cubePart(design, h, old, name, t);
        throw new IllegalArgumentException("Only a style, a data set or a part of a cube is renamed everywhere: #" + h.getID());
    }

    // ---- Styles -------------------------------------------------------------

    private static void style(ReportDesignHandle design, String old, String name, Tally tally) throws Exception {
        Pattern inScript = Pattern.compile("(\\bsetStyleName\\s*\\(\\s*|\\bstyleName\\s*=(?!=)\\s*)([\"'])" + ExpressionService.quotedName(old) + "\\2");
        for (DesignElementHandle h : References.everything(design)) {
            reference(h, "style", old, name, tally);
            entries(h, "highlightRules", List.of(HighlightRule.STYLE_MEMBER), old, name, tally);
            if (h.getPropertyDefn(ExpressionService.TOC_ENTRY) != null
                && StructureService.at(h.getPropertyHandle(ExpressionService.TOC_ENTRY), 0) instanceof StructureHandle toc) {
                member(h, toc, TOC.TOC_STYLE, old, name, tally);
            }
            scripts(h, inScript, m -> m.group(1) + ExpressionService.quoted(name, m.group(2).charAt(0)), tally);
        }
    }

    // ---- Data sets ----------------------------------------------------------

    private static void dataSet(ReportDesignHandle design, DesignElementHandle renamed, String old, String name, Tally tally) throws Exception {
        String text = ExpressionService.quotedName(old);
        Pattern inCode = Pattern.compile("(\\b(?:openDataSet|findDataSet|getDataSet)\\s*\\(\\s*|\\bdataSets\\s*\\[\\s*)([\"'])" + text + "\\2");
        // The columns of a joined data set carry the name of the one they come from: "Orders::ID"
        // What reads one from the rows is followed below, where it is known which rows they are. On the page, `row` and
        // `getColumnValue` read a column binding, which keeps its own name
        String elsewhere = "(?<!\\b(?:row|dataSetRow|_outer)\\s{0,9}\\[\\s{0,9})";
        Pattern joined = Pattern.compile(elsewhere + "([\"'])" + text + "(?=::)");
        Pattern joinedOnPage = Pattern.compile("(?<!\\bgetColumnValue\\s{0,9}\\(\\s{0,9})" + joined.pattern());
        boolean isJoined = false;
        for (DesignElementHandle h : References.everything(design)) {
            if (h instanceof JointDataSetHandle joint && (joint.getDataSetNames().contains(old)
                || tally.rewrite && joint.getDataSetNames().contains(name))) isJoined = true;
        }
        for (DesignElementHandle h : References.everything(design)) {
            reference(h, "dataSet", old, name, tally);
            if (h instanceof AbstractScalarParameterHandle param && old.equals(param.getDataSetName())) {
                tally.add(h, 1);
                if (tally.rewrite) param.setDataSetName(name);
            }
            if (h instanceof JointDataSetHandle joint) {
                if (joint.getDataSetNames().contains(old)) {
                    tally.add(h, 1);
                    if (tally.rewrite) {
                        joint.removeDataSet(old);
                        joint.addDataSet(name);
                    }
                }
                if (tally.rewrite) bothSides(joint, old, name);
                entries(h, "joinConditions", List.of(JoinCondition.LEFT_DATASET_MEMBER, JoinCondition.RIGHT_DATASET_MEMBER), old, name, tally);
            }
            code(h, inCode, m -> m.group(1) + ExpressionService.quoted(name, m.group(2).charAt(0)), tally);
            if (isJoined) code(h, h instanceof DataSetHandle ? joined : joinedOnPage, m -> {
                String q = ExpressionService.quoted(name, m.group(1).charAt(0));
                return q.substring(0, q.length() - 1);
            }, tally);
        }
        for (DesignElementHandle h : References.everything(design)) {
            if (!(h instanceof JointDataSetHandle joint)) continue;
            for (String side : sides(joint, (DataSetHandle) renamed)) {
                joinedColumns(joint, new Columns(old + side + "::", name + side + "::", old, true), tally, Set.of(renamed.getID()));
            }
            for (String side : parameterSides(joint, (DataSetHandle) renamed)) {
                joinedParameters(joint, new Columns(old + side + "::", name + side + "::", old, true), tally, Set.of(renamed.getID()));
            }
        }
        tally.ids.remove(renamed.getID());
    }

    /** The values given to the parameters of the data sets of a join, which are named "Orders::from" where the join is used. */
    private static void joinedParameters(JointDataSetHandle joint, Columns names, Tally tally, Set<Long> path) throws Exception {
        Set<Long> through = new HashSet<>(path);
        if (!through.add(joint.getID())) return;
        for (DesignElementHandle h : References.everything((ReportDesignHandle) joint.getModuleHandle())) {
            if (h instanceof ReportItemHandle item && same(item.getDataSet(), joint) && item.getPropertyHandle(ReportItemHandle.PARAM_BINDINGS_PROP).isLocal()) {
                for (StructureHandle entry : StructureService.entries(item.getPropertyHandle(ReportItemHandle.PARAM_BINDINGS_PROP))) {
                    column(h, entry, ParamBinding.PARAM_NAME_MEMBER, names, tally);
                }
            }
            if (!(h instanceof JointDataSetHandle outer)) continue;
            for (String side : parameterSides(outer, joint)) joinedParameters(outer, names.joined(joint.getName() + side + "::"), tally, through);
        }
    }

    /** Joined with itself, BIRT takes "Orders::from" for both sides, next to "Orders1::from" and "Orders2::from". */
    private static List<String> parameterSides(JointDataSetHandle joint, DataSetHandle owner) {
        List<String> sides = sides(joint, owner);
        return sides.size() > 1 ? List.of("", "1", "2") : sides;
    }

    /** Joined with itself, one side at a time would leave a condition on a data set that is not joined: BIRT refuses it. */
    private static void bothSides(JointDataSetHandle joint, String old, String name) throws Exception {
        PropertyHandle list = joint.getPropertyHandle(JointDataSetHandle.JOIN_CONDITONS_PROP);
        for (StructureHandle entry : StructureService.entries(list)) {
            if (!(entry instanceof JoinConditionHandle c) || !old.equals(c.getLeftDataSet()) || !old.equals(c.getRightDataSet())) continue;
            JoinCondition next = (JoinCondition) c.getStructure().copy();
            next.setLeftDataSet(name);
            next.setRightDataSet(name);
            list.replaceItem(c.getStructure(), next);
        }
    }

    // ---- Column bindings ----------------------------------------------------

    /** Only where `row` really means this binding: a table inside may have a column of the same name. */
    private static void binding(ReportItemHandle owner, String old, String name, Tally tally) throws Exception {
        ReportDesignHandle design = (ReportDesignHandle) owner.getModuleHandle();
        for (DesignElementHandle h : References.everything(design)) {
            if (h instanceof DataItemHandle item && old.equals(item.getResultSetColumn()) && shows(item, owner, old)) {
                tally.add(h, 1);
                if (tally.rewrite) item.setResultSetColumn(name);
            }
            for (ExpressionService.Found found : ExpressionService.found(h)) {
                String source = found.place().text();
                if (!mentions(source, old)) continue;
                String next = inRow(source, ExpressionService.scopeOf(h, found.property()).item(), owner, old, name, h, tally);
                if (tally.rewrite && !next.equals(source)) ExpressionService.write(found.place(), next);
            }
            ReportItemHandle rows = ExpressionService.scopeOf(h, "").item();
            for (IElementPropertyDefn method : h.getDefn().getMethods()) {
                PropertyHandle script = h.getPropertyHandle(method.getName());
                if (script == null || !script.isLocal() || script.getStringValue() == null || !mentions(script.getStringValue(), old)) continue;
                String next = inExpressionValue(script.getStringValue(), rows, owner, old, name, h, tally);
                next = inRowData(inRow(next, rows, owner, old, name, h, tally), rows, owner, old, name, h, tally);
                if (tally.rewrite && !next.equals(script.getStringValue())) script.setValue(next);
            }
            if (h instanceof TextItemHandle text && text.getContent() != null && mentions(text.getContent(), old)) {
                StringBuilder next = new StringBuilder();
                Matcher part = ExpressionService.VALUE_OF.matcher(text.getContent());
                while (part.find()) {
                    part.appendReplacement(next, Matcher.quoteReplacement(part.group(1) + inRow(part.group(2), rows, owner, old, name, h, tally) + part.group(3)));
                }
                part.appendTail(next);
                if (tally.rewrite && !next.toString().equals(text.getContent())) text.setContent(next.toString());
            }
            if (h instanceof ExtendedItemHandle chart && chart.getPropertyDefn("xmlRepresentation") != null) requireNoChart(chart, owner, old);
        }
    }

    /** Quick answer before the real search. Code writes a quote or a backslash of the name in several ways. */
    private static boolean mentions(String source, String old) {
        return source.contains(old) || old.matches("(?s).*[\"'\\\\\n\r].*");
    }

    private static boolean shows(DataItemHandle item, ReportItemHandle owner, String old) {
        for (ReportItemHandle up = ExpressionService.rowsOwner(item); up != null; up = ExpressionService.rowsOwner(up.getContainer())) {
            if (up.getID() == owner.getID()) return true;
            // Before its bindings, which BIRT gives as if they were its own
            if (up.getDataBindingReference() != null) return means(up, owner, old);
            for (Iterator<?> it = up.columnBindingsIterator(); it.hasNext();) {
                if (it.next() instanceof ComputedColumnHandle c && old.equals(c.getName())) return false;
            }
            if (ExpressionService.hasOwnData(up)) return false;
        }
        return false;
    }

    private static boolean means(ReportItemHandle rows, ReportItemHandle owner, String old) {
        ComputedColumnHandle c = ExpressionService.bindingsOf(rows).get(old);
        return c != null && c.getElementHandle().getID() == owner.getID();
    }

    private static String inRow(String source, ReportItemHandle rows, ReportItemHandle owner, String old, String name, DesignElementHandle h, Tally tally) {
        String outer = "";
        for (ReportItemHandle up = rows; up != null; up = ExpressionService.rowsOwner(up.getContainer())) {
            if (means(up, owner, old)) source = replace(source, rowPattern(outer, old, owner), m -> m.group(1) + "[" + ExpressionService.quoted(name, m.group(2) == null ? '"' : m.group(2).charAt(0)) + "]", h, tally);
            outer += OUTER;
        }
        return source;
    }

    private static final String OUTER = "\\s*\\.\\s*_outer";

    private static Pattern rowPattern(String outer, String old, ReportItemHandle owner) {
        String text = Pattern.quote(old);
        String start = outer.isEmpty() && owner instanceof ExtendedItemHandle ? "(?:row|data)" : "row";
        return Pattern.compile("((?<![\\w$.])" + start + outer + ")\\s*(?:\\[\\s*([\"'])" + ExpressionService.quotedName(old) + "\\2\\s*\\]|\\.\\s*" + text + "(?![\\w$]))");
    }

    private static final String ROW_DATA = "this\\s*\\.\\s*getRowData\\s*\\(\\s*\\)";

    /** In a script, `this.getRowData().getColumnValue("x")` reads the same binding as `row["x"]`, also by a variable. */
    private static String inRowData(String source, ReportItemHandle rows, ReportItemHandle owner, String old, String name, DesignElementHandle h, Tally tally) {
        if (!source.contains("getColumnValue")) return source;
        String known = knownRows(source);
        String reads = "\\s*\\.\\s*getColumnValue\\s*\\(\\s*)([\"'])" + ExpressionService.quotedName(old) + "\\2(?=\\s*\\))";
        Pattern own = Pattern.compile("(" + known + reads);
        if (Pattern.compile("(" + reads).matcher(own.matcher(source).replaceAll("")).find()) {
            for (ReportItemHandle up = rows; up != null; up = ExpressionService.rowsOwner(up.getContainer())) {
                if (means(up, owner, old)) throw left(h, old, "a script of #" + h.getID() + " reads it from a row that is not known here.");
            }
        }
        if (rows == null || !means(rows, owner, old)) return source;
        return replace(source, own, m -> m.group(1) + ExpressionService.quoted(name, m.group(2).charAt(0)), h, tally);
    }

    /** What gives the data of the row in a script: `this.getRowData()` and the variables that hold it. */
    private static String knownRows(String source) {
        StringJoiner known = new StringJoiner("|", "(?<![\\w$.])(?:", ")");
        known.add(ROW_DATA);
        Matcher variable = Pattern.compile("(?<![\\w$.])([\\w$]+)\\s*=\\s*" + ROW_DATA + "(?!\\s*\\.)").matcher(source);
        while (variable.find()) {
            String given = Pattern.quote(variable.group(1));
            // Given something else too, it is not known what it reads
            if (!Pattern.compile("(?<![\\w$.])" + given + "\\s*=(?!=)(?!\\s*" + ROW_DATA + "(?!\\s*\\.))").matcher(source).find()) known.add(given);
        }
        return known.toString();
    }

    /**
     * The older `this.getRowData().getExpressionValue("row[x]")` takes a formula as text, where BIRT also reads a name
     * without quotes. The text given back has the new name even when only counting: the other searches must not find it again.
     */
    private static String inExpressionValue(String source, ReportItemHandle rows, ReportItemHandle owner, String old, String name, DesignElementHandle h, Tally tally) {
        if (!source.contains("getExpressionValue")) return source;
        Matcher call = Pattern.compile("(" + knownRows(source) + ")?(\\s*\\.\\s*getExpressionValue\\s*\\(\\s*)([\"'])((?:\\\\.|(?!\\3)[^\\\\])*)\\3").matcher(source);
        StringBuilder out = new StringBuilder();
        while (call.find()) {
            String formula = call.group(4).replaceAll("\\\\([\"'\\\\])", "$1");
            // Another sign written with a backslash would not come back as it was
            boolean plain = call.group(4).replaceAll("\\\\[\"'\\\\]", "").indexOf('\\') < 0;
            // A number there is a position, not a name
            if (old.matches("\\w*[A-Za-z_]\\w*")) formula = formula.replace("row[" + old + "]", "row[\"" + old + "\"]");
            Tally inside = new Tally(true);
            formula = inRow(formula, rows, owner, old, name, h, inside);
            if (inside.count == 0) continue;
            if (call.group(1) == null) throw left(h, old, "a script of #" + h.getID() + " reads it from a row that is not known here.");
            if (!plain) throw left(h, old, "a script of #" + h.getID() + " reads it in a text that cannot be changed here.");
            tally.add(h, inside.count);
            call.appendReplacement(out, Matcher.quoteReplacement(call.group(1) + call.group(2) + ExpressionService.quoted(formula, call.group(3).charAt(0))));
        }
        return call.appendTail(out).toString();
    }

    /** A chart keeps its formulas in a text of its own, which is not changed here. */
    private static void requireNoChart(ExtendedItemHandle chart, ReportItemHandle owner, String old) {
        String outer = "";
        for (ReportItemHandle up = ExpressionService.rowsOwner(chart); up != null; up = ExpressionService.rowsOwner(up.getContainer())) {
            if (means(up, owner, old)) requireNoChart(chart, rowPattern(outer, old, owner), old);
            outer += OUTER;
        }
    }

    private static void requireNoChart(ExtendedItemHandle chart, Pattern reads, String old) {
        if (chartReads(chart, reads)) throw left(chart, old, "the chart #" + chart.getID() + " reads it, and a chart cannot be changed here.");
    }

    private static boolean chartReads(ExtendedItemHandle chart, Pattern reads) {
        Object xml = chart.getProperty("xmlRepresentation");
        return xml != null && reads.matcher(unescaped(String.valueOf(xml))).find();
    }

    /** The formulas of a chart as they are written. */
    static String unescaped(String xml) {
        return xml.replace("&quot;", "\"").replace("&apos;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
    }

    private static References.Question left(DesignElementHandle h, String old, String why) {
        return new References.Question("RENAME_LEFT", "\"" + old + "\" was not renamed: " + why, Map.of("name", old, "ids", List.of(h.getID())));
    }

    // ---- Page variables -----------------------------------------------------

    /** vars["Name"], vars.Name, reportContext.getPageVariable("Name") and the automatic text that shows it. */
    private static void variable(ReportDesignHandle design, String old, String name, Tally tally) throws Exception {
        String text = Pattern.quote(old);
        Pattern quoted = Pattern.compile("(\\bvars\\s*\\[\\s*|\\b[gs]etPageVariable\\s*\\(\\s*)([\"'])" + ExpressionService.quotedName(old) + "\\2");
        Pattern dotted = Pattern.compile("(\\bvars)\\s*\\.\\s*" + text + "(?![\\w$])");
        List<DesignElementHandle> all = new ArrayList<>(References.everything(design));
        Set<Object> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        for (DesignElementHandle h : all) seen.add(h.getElement());
        for (VariableElementHandle v : ExpressionService.pageVariables(design)) if (seen.add(v.getElement())) all.add(v);
        for (DesignElementHandle h : all) {
            if (h instanceof ExtendedItemHandle chart && chart.getPropertyDefn("xmlRepresentation") != null) {
                // Only counted, it is one more place that uses the variable
                if (tally.rewrite) {
                    requireNoChart(chart, quoted, old);
                    requireNoChart(chart, dotted, old);
                } else if (chartReads(chart, quoted) || chartReads(chart, dotted)) tally.add(h, 1);
            }
            reference(h, "pageVariable", old, name, tally);
            code(h, quoted, m -> m.group(1) + ExpressionService.quoted(name, m.group(2).charAt(0)), tally);
            code(h, dotted, m -> m.group(1) + "[" + ExpressionService.quoted(name, '"') + "]", tally);
        }
    }

    /** Inside the transaction of the caller. */
    static void followVariable(ReportDesignHandle design, String old, String name) throws Exception {
        variable(design, old, name, new Tally(true));
    }

    static List<Long> usersOfVariable(ReportDesignHandle design, String name) throws Exception {
        return List.copyOf(count(t -> variable(design, name, name, t)).ids);
    }

    // ---- Computed columns of a data set --------------------------------------

    /**
     * A column by its whole name. With `start`, every column whose name starts so, such as "Orders::" for all that a
     * renamed data set brings to a join. `shown` is the name the user knows.
     */
    private record Columns(String old, String name, String shown, boolean start) {
        /** Where a script or a formula reads one from `rows`. */
        Pattern in(String rows) {
            String quoted = "\\s*\\[\\s*([\"'])" + ExpressionService.quotedName(old);
            return Pattern.compile("((?<![\\w$.])" + rows + ")" + (start ? quoted
                : "(?:" + quoted + "\\2\\s*\\]|\\s*\\.\\s*" + Pattern.quote(old) + "(?![\\w$]))"));
        }

        String next(Matcher m) {
            String text = ExpressionService.quoted(name, m.group(2) == null ? '"' : m.group(2).charAt(0));
            return m.group(1) + "[" + (start ? text.substring(0, text.length() - 1) : text + "]");
        }

        boolean has(String column) {
            return column != null && (start ? column.startsWith(old) : column.equals(old));
        }

        String renamed(String column) {
            return has(column) ? name + column.substring(old.length()) : column;
        }

        /** The same ones in a data set that joins theirs: "Sales::Orders::ID". */
        Columns joined(String prefix) {
            return new Columns(prefix + old, prefix + name, start ? shown : prefix + old, start);
        }
    }

    /** Inside the transaction of the caller: `row` or `dataSetRow` in the data set itself, `dataSetRow` in what shows it. */
    static void followColumn(DataSetHandle owner, String old, String name) throws Exception {
        followColumns(owner, new Columns(old, name, old, false), new Tally(true), Set.of());
    }

    /** `path`: the data sets it came through. A broken report may join one with itself without end. */
    private static void followColumns(DataSetHandle owner, Columns columns, Tally tally, Set<Long> path) throws Exception {
        Pattern inside = columns.in("(?:row|dataSetRow)");
        // On the page, `row` reads a column binding, which keeps its own name. In a cube, it reads a level or a measure
        Pattern outside = columns.in("dataSetRow");
        java.util.function.Function<Matcher, String> next = columns::next;
        List<DesignElementHandle> all = References.everything((ReportDesignHandle) owner.getModuleHandle());
        // Before the names in the cubes change: they tell which attributes are read
        for (DesignElementHandle h : all) attributeReads(h, owner, columns, tally);
        for (DesignElementHandle h : all) {
            Pattern reads = h.getElement() == owner.getElement() ? inside : outside;
            for (ExpressionService.Found found : ExpressionService.found(h)) {
                if (!readsRows(h, found.property(), owner)) continue;
                String changed = replace(found.place().text(), reads, next, h, tally);
                if (!changed.equals(found.place().text())) ExpressionService.write(found.place(), changed);
            }
            if (ofCube(h)) namesInCube(h, owner, columns, tally);
            if (!readsRows(h, "", owner)) continue;
            // BIRT makes a binding of its own for a chart that reads `dataSetRow` without one
            if (h instanceof ExtendedItemHandle chart && chart.getPropertyDefn("xmlRepresentation") != null) requireNoChart(chart, outside, columns.shown());
            scripts(h, reads, next, tally);
            valuesOf(h, reads, next, tally);
        }
        Set<Long> through = new HashSet<>(path);
        through.add(owner.getID());
        for (DesignElementHandle h : all) {
            if (h instanceof JointDataSetHandle joint && !through.contains(joint.getID())) followJoined(joint, owner, columns, inside, tally, through);
        }
    }

    /** What joins the data set compares its column, and has it as "Orders::ID". */
    private static void followJoined(JointDataSetHandle joint, DataSetHandle owner, Columns columns, Pattern reads, Tally tally, Set<Long> path) throws Exception {
        for (Iterator<?> it = joint.joinConditionsIterator(); it.hasNext();) {
            if (!(it.next() instanceof JoinConditionHandle c)) continue;
            if (owner.getName().equals(c.getLeftDataSet())) condition(joint, ExpressionService.find(c, JoinCondition.LEFT_EXPRESSION_MEMBER), reads, columns::next, tally);
            if (owner.getName().equals(c.getRightDataSet())) condition(joint, ExpressionService.find(c, JoinCondition.RIGHT_EXPRESSION_MEMBER), reads, columns::next, tally);
        }
        for (String side : sides(joint, owner)) joinedColumns(joint, columns.joined(owner.getName() + side + "::"), tally, path);
    }

    /** What BIRT adds to the name of the data set in those of the columns: "Orders1::ID" and "Orders2::ID" when joined with itself. */
    private static List<String> sides(JointDataSetHandle joint, DataSetHandle owner) {
        boolean left = false;
        boolean right = false;
        for (Iterator<?> it = joint.joinConditionsIterator(); it.hasNext();) {
            if (!(it.next() instanceof JoinConditionHandle c)) continue;
            left = owner.getName().equals(c.getLeftDataSet());
            right = owner.getName().equals(c.getRightDataSet());
        }
        return left && right ? List.of("1", "2") : left || right ? List.of("") : List.of();
    }

    private static void joinedColumns(JointDataSetHandle joint, Columns columns, Tally tally, Set<Long> path) throws Exception {
        // It may be joined again: "Sales::Orders::ID"
        followColumns(joint, columns, tally, path);
        if (!tally.rewrite) return;
        for (Map<String, Object> c : DataService.extractDataSetColumns(joint)) {
            String column = (String) c.get("name");
            if (columns.has(column)) DatasetRules.forget(joint, column, columns.renamed(column));
        }
    }

    private static void condition(JointDataSetHandle joint, ExpressionService.Place place, Pattern reads,
                                  java.util.function.Function<Matcher, String> next, Tally tally) throws Exception {
        if (place == null || place.text() == null || ExpressionType.CONSTANT.equals(place.type())) return;
        String changed = replace(place.text(), reads, next, joint, tally);
        if (!changed.equals(place.text())) ExpressionService.write(place, changed);
    }

    private static boolean readsRows(DesignElementHandle h, String property, DataSetHandle owner) {
        // The conditions of a join read the data sets it joins, not its own rows
        if (h instanceof JointDataSetHandle && JointDataSetHandle.JOIN_CONDITONS_PROP.equals(property)) return false;
        return same(ofCube(h) ? rowsOfCube(h) : ExpressionService.scopeOf(h, property).dataSet(), owner);
    }

    private static boolean same(DataSetHandle one, DataSetHandle other) {
        return one != null && one.getElement() == other.getElement();
    }

    // ---- Cubes ---------------------------------------------------------------

    private static boolean ofCube(DesignElementHandle h) {
        return h instanceof CubeHandle || h instanceof DimensionHandle || h instanceof HierarchyHandle || h instanceof LevelHandle
            || h instanceof MeasureGroupHandle || h instanceof MeasureHandle || h != null && ofCube(h.getContainer());
    }

    /** A dimension may have a data set of its own. The rest reads the one of the cube. */
    private static DataSetHandle rowsOfCube(DesignElementHandle h) {
        for (DesignElementHandle up = h; up != null; up = up.getContainer()) {
            if (up instanceof TabularHierarchyHandle hierarchy && hierarchy.getDataSet() != null) return hierarchy.getDataSet();
            if (up instanceof TabularCubeHandle cube) return cube.getDataSet();
        }
        return null;
    }

    /** The names of columns that a cube keeps as plain text. */
    private static void namesInCube(DesignElementHandle h, DataSetHandle owner, Columns columns, Tally tally) throws Exception {
        if (h instanceof TabularLevelHandle level && readsRows(h, "", owner)) {
            if (columns.has(level.getColumnName())) reference(h, "columnName", level.getColumnName(), columns.renamed(level.getColumnName()), tally);
            for (StructureHandle entry : attributes(level)) column(h, entry, LevelAttribute.NAME_MEMBER, columns, tally);
        }
        if (h instanceof TabularHierarchyHandle hierarchy && readsRows(h, "", owner) && hierarchy.getPrimaryKeys() != null) {
            List<Object> keys = new ArrayList<>();
            int places = 0;
            for (Object key : hierarchy.getPrimaryKeys()) {
                if (columns.has(String.valueOf(key))) places++;
                keys.add(columns.renamed(String.valueOf(key)));
            }
            tally.add(h, places);
            if (tally.rewrite && places > 0) h.setProperty(TabularHierarchyHandle.PRIMARY_KEYS_PROP, keys);
        }
        if (h instanceof TabularCubeHandle cube) {
            for (Iterator<?> it = cube.joinConditionsIterator(); it.hasNext();) {
                if (!(it.next() instanceof DimensionConditionHandle c)) continue;
                for (Iterator<?> keys = c.getJoinConditions().iterator(); keys.hasNext();) {
                    if (!(keys.next() instanceof DimensionJoinConditionHandle key)) continue;
                    if (same(cube.getDataSet(), owner)) column(h, key, DimensionJoinCondition.CUBE_KEY_MEMBER, columns, tally);
                    if (same(rowsOfCube(c.getHierarchy()), owner)) column(h, key, DimensionJoinCondition.HIERARCHY_KEY_MEMBER, columns, tally);
                }
            }
        }
    }

    private static void column(DesignElementHandle h, StructureHandle entry, String member, Columns columns, Tally tally) throws Exception {
        String old = entry.getMember(member).getStringValue();
        if (columns.has(old)) member(h, entry, member, old, columns.renamed(old), tally);
    }

    /** The attributes of a level that are columns: on a date, "DateTime" is the date itself. */
    private static List<StructureHandle> attributes(TabularLevelHandle level) {
        List<StructureHandle> out = new ArrayList<>(StructureService.entries(level.getPropertyHandle(TabularLevelHandle.ATTRIBUTES_PROP)));
        if (level.getDateTimeLevelType() != null) out.removeIf(a -> "DateTime".equals(a.getMember(LevelAttribute.NAME_MEMBER).getStringValue()));
        return out;
    }

    /** An attribute of a level has the name of its column, and is read by it: dimension["Place"]["City"]["Mayor"]. */
    private static void attributeReads(DesignElementHandle h, DataSetHandle owner, Columns columns, Tally tally) throws Exception {
        if (!(cubeOf(h) instanceof TabularCubeHandle cube)) return;
        for (Object d : cube.getContents(CubeHandle.DIMENSIONS_PROP)) {
            for (Object one : ((DimensionHandle) d).getContents(DimensionHandle.HIERARCHIES_PROP)) {
                for (Object l : ((HierarchyHandle) one).getContents(HierarchyHandle.LEVELS_PROP)) {
                    if (!(l instanceof TabularLevelHandle level) || !same(rowsOfCube(level), owner)
                        || attributes(level).stream().noneMatch(a -> columns.has(a.getMember(LevelAttribute.NAME_MEMBER).getStringValue()))) continue;
                    Pattern reads = columns.in("dimension" + part(((DimensionHandle) d).getName()) + part(level.getName()));
                    if (h instanceof ExtendedItemHandle chart && chart.getPropertyDefn("xmlRepresentation") != null) requireNoChart(chart, reads, columns.shown());
                    codeOnly(h, reads, columns::next, tally);
                }
            }
        }
    }

    private static String part(String name) {
        return "\\s*(?:\\[\\s*[\"']" + ExpressionService.quotedName(name) + "[\"']\\s*\\]|\\.\\s*" + Pattern.quote(name) + "(?![\\w$]))";
    }

    /** The cube that `dimension` and `measure` read at a place. */
    private static CubeHandle cubeOf(DesignElementHandle h) {
        for (DesignElementHandle up = h; up != null; up = up.getContainer()) {
            if (up instanceof CubeHandle cube) return cube;
            if (!(up instanceof ReportItemHandle item)) continue;
            if (ExpressionService.hasOwnData(item)) return item.getCube();
            if (item.getDataBindingReference() != null) return cubeOf(item.getDataBindingReference());
        }
        return null;
    }

    private static boolean isCubePart(DesignElementHandle h) {
        return h instanceof DimensionHandle || h instanceof LevelHandle || h instanceof MeasureHandle;
    }

    /** What names a level as "Dimension/Level". BIRT follows these by itself: they are counted, and changed only if left behind. */
    private static final List<String> LEVEL_NAMES =
        List.of("level", "aggregationOnRow", "aggregationOnColumn", "spanOverOnRow", "spanOverOnColumn", "mirrorStartingLevel");

    /** dimension["D"]["L"] and measure["M"] in what shows the cube and in the cube itself, and the levels its totals name. */
    private static void cubePart(ReportDesignHandle design, DesignElementHandle renamed, String old, String name, Tally tally) throws Exception {
        for (DesignElementHandle h : References.everything(design)) {
            if (!(cubeOf(h) instanceof CubeHandle cube)) continue;
            if (renamed instanceof MeasureHandle) {
                if (!inside(renamed, cube)) continue;
                reference(h, "measure", old, name, tally);
                cubeCode(h, new Columns(old, name, old, false), "measure", tally);
                continue;
            }
            for (Object o : cube.getContents(CubeHandle.DIMENSIONS_PROP)) {
                DimensionHandle d = (DimensionHandle) o;
                if (renamed instanceof DimensionHandle) {
                    if (d.getElement() != renamed.getElement()) continue;
                    reference(h, "dimension", old, name, tally);
                    levelNames(h, new Columns(old + "/", name + "/", old, true), tally);
                    cubeCode(h, new Columns(old, name, old, false), "dimension", tally);
                } else {
                    if (!inside(renamed, d)) continue;
                    levelNames(h, new Columns(d.getName() + "/" + old, d.getName() + "/" + name, old, false), tally);
                    cubeCode(h, new Columns(old, name, old, false), "dimension" + part(d.getName()), tally);
                }
            }
        }
    }

    private static boolean inside(DesignElementHandle h, DesignElementHandle holder) {
        for (DesignElementHandle up = h; up != null; up = up.getContainer()) if (up.getElement() == holder.getElement()) return true;
        return false;
    }

    private static void cubeCode(DesignElementHandle h, Columns names, String from, Tally tally) throws Exception {
        Pattern reads = names.in(from);
        if (h instanceof ExtendedItemHandle chart && chart.getPropertyDefn("xmlRepresentation") != null) requireNoChart(chart, reads, names.shown());
        codeOnly(h, reads, names::next, tally);
    }

    private static void levelNames(DesignElementHandle h, Columns levels, Tally tally) throws Exception {
        for (String property : LEVEL_NAMES) {
            if (h.getPropertyDefn(property) == null) continue;
            String level = h.getStringProperty(property);
            if (levels.has(level)) reference(h, property, level, levels.renamed(level), tally);
        }
        if (h.getPropertyDefn(ReportItemHandle.BOUND_DATA_COLUMNS_PROP) == null || !h.getPropertyHandle(ReportItemHandle.BOUND_DATA_COLUMNS_PROP).isLocal()) return;
        for (StructureHandle entry : StructureService.entries(h.getPropertyHandle(ReportItemHandle.BOUND_DATA_COLUMNS_PROP))) {
            if (!(entry instanceof ComputedColumnHandle c)) continue;
            List<String> all = new ArrayList<>();
            int places = 0;
            for (Object on : c.getAggregateOnList()) {
                if (levels.has(String.valueOf(on))) places++;
                all.add(levels.renamed(String.valueOf(on)));
            }
            tally.add(h, places);
            if (!tally.rewrite || places == 0) continue;
            c.clearAggregateOnList();
            for (String on : all) c.addAggregateOn(on);
        }
    }

    // ---- Shared -------------------------------------------------------------

    /** The name in a property of the element itself, such as its style. */
    private static void reference(DesignElementHandle h, String property, String old, String name, Tally tally) throws Exception {
        if (h.getPropertyDefn(property) == null) return;
        PropertyHandle p = h.getPropertyHandle(property);
        if (p == null || !p.isLocal() || !old.equals(h.getStringProperty(property))) return;
        tally.add(h, 1);
        if (tally.rewrite) h.setProperty(property, name);
    }

    private static void entries(DesignElementHandle h, String property, List<String> members, String old, String name, Tally tally) throws Exception {
        IElementPropertyDefn defn = h.getPropertyDefn(property);
        if (defn == null || defn.getTypeCode() != IPropertyType.STRUCT_TYPE || !h.getPropertyHandle(property).isLocal()) return;
        for (StructureHandle entry : StructureService.entries(h.getPropertyHandle(property))) {
            for (String member : members) member(h, entry, member, old, name, tally);
        }
    }

    private static void member(DesignElementHandle h, StructureHandle entry, String member, String old, String name, Tally tally) throws Exception {
        MemberHandle m = entry.getMember(member);
        if (m == null || !old.equals(m.getStringValue())) return;
        tally.add(h, 1);
        if (tally.rewrite) m.setValue(name);
    }

    private static void code(DesignElementHandle h, Pattern pattern, java.util.function.Function<Matcher, String> next, Tally tally) throws Exception {
        for (ExpressionService.Place place : ExpressionService.places(h)) {
            String changed = replace(place.text(), pattern, next, h, tally);
            if (tally.rewrite && !changed.equals(place.text())) ExpressionService.write(place, changed);
        }
        scripts(h, pattern, next, tally);
        if (h instanceof TextItemHandle text && text.getContent() != null) {
            String changed = replace(text.getContent(), pattern, next, h, tally);
            if (tally.rewrite && !changed.equals(text.getContent())) text.setContent(changed);
        }
    }

    /** As `code`, but in a text only what is computed: what it says stays. */
    private static void codeOnly(DesignElementHandle h, Pattern pattern, java.util.function.Function<Matcher, String> next, Tally tally) throws Exception {
        for (ExpressionService.Place place : ExpressionService.places(h)) {
            String changed = replace(place.text(), pattern, next, h, tally);
            if (!changed.equals(place.text())) ExpressionService.write(place, changed);
        }
        scripts(h, pattern, next, tally);
        valuesOf(h, pattern, next, tally);
    }

    private static void valuesOf(DesignElementHandle h, Pattern pattern, java.util.function.Function<Matcher, String> next, Tally tally) throws Exception {
        if (!(h instanceof TextItemHandle text) || text.getContent() == null) return;
        String changed = ExpressionService.VALUE_OF.matcher(text.getContent()).replaceAll(part ->
            Matcher.quoteReplacement(part.group(1) + replace(part.group(2), pattern, next, h, tally) + part.group(3)));
        if (!changed.equals(text.getContent())) text.setContent(changed);
    }

    private static void scripts(DesignElementHandle h, Pattern pattern, java.util.function.Function<Matcher, String> next, Tally tally) throws Exception {
        for (IElementPropertyDefn method : h.getDefn().getMethods()) {
            PropertyHandle script = h.getPropertyHandle(method.getName());
            if (script == null || !script.isLocal() || script.getStringValue() == null) continue;
            String changed = replace(script.getStringValue(), pattern, next, h, tally);
            if (tally.rewrite && !changed.equals(script.getStringValue())) script.setValue(changed);
        }
    }

    private static String replace(String source, Pattern pattern, java.util.function.Function<Matcher, String> next, DesignElementHandle h, Tally tally) {
        Matcher m = pattern.matcher(source);
        StringBuilder out = new StringBuilder();
        int places = 0;
        while (m.find()) {
            places++;
            m.appendReplacement(out, Matcher.quoteReplacement(next.apply(m)));
        }
        m.appendTail(out);
        tally.add(h, places);
        return tally.rewrite ? out.toString() : source;
    }
}
