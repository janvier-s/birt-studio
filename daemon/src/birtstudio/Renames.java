package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.HighlightRule;
import org.eclipse.birt.report.model.api.elements.structures.JoinCondition;
import org.eclipse.birt.report.model.api.elements.structures.TOC;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;
import org.eclipse.birt.report.model.api.metadata.IPropertyType;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Renames a style, a data set or a column binding everywhere it is used, and tells first how many places change. */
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
        return h instanceof SharedStyleHandle || h instanceof DataSetHandle;
    }

    /** What would change, without changing it. */
    static Map<String, Object> preview(DesignElementHandle h, String name) throws Exception {
        return detail(h.getName(), name, count(walkOf(h, h.getName(), name)), predefined(h));
    }

    static Map<String, Object> previewBinding(ReportItemHandle owner, String old, String name) throws Exception {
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

    static int renameBinding(ReportItemHandle owner, String old, String name) throws Exception {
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
        throw new IllegalArgumentException("Only a style or a data set is renamed everywhere: #" + h.getID());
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
        Pattern joined = Pattern.compile("([\"'])" + text + "(?=::)");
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
                entries(h, "joinConditions", List.of(JoinCondition.LEFT_DATASET_MEMBER, JoinCondition.RIGHT_DATASET_MEMBER), old, name, tally);
            }
            code(h, inCode, m -> m.group(1) + ExpressionService.quoted(name, m.group(2).charAt(0)), tally);
            if (isJoined) code(h, joined, m -> {
                String q = ExpressionService.quoted(name, m.group(1).charAt(0));
                return q.substring(0, q.length() - 1);
            }, tally);
        }
        tally.ids.remove(renamed.getID());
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
                if (!source.contains(old)) continue;
                String next = inRow(source, ExpressionService.scopeOf(h, found.property()).item(), owner, old, name, h, tally);
                if (tally.rewrite && !next.equals(source)) ExpressionService.write(found.place(), next);
            }
            ReportItemHandle rows = ExpressionService.scopeOf(h, "").item();
            for (IElementPropertyDefn method : h.getDefn().getMethods()) {
                PropertyHandle script = h.getPropertyHandle(method.getName());
                if (script == null || !script.isLocal() || script.getStringValue() == null || !script.getStringValue().contains(old)) continue;
                String next = inRowData(inRow(script.getStringValue(), rows, owner, old, name, h, tally), rows, owner, old, name, h, tally);
                if (tally.rewrite && !next.equals(script.getStringValue())) script.setValue(next);
            }
            if (h instanceof TextItemHandle text && text.getContent() != null && text.getContent().contains(old)) {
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

    private static boolean shows(DataItemHandle item, ReportItemHandle owner, String old) {
        for (ReportItemHandle up = ExpressionService.rowsOwner(item); up != null; up = ExpressionService.rowsOwner(up.getContainer())) {
            if (up.getID() == owner.getID()) return true;
            for (Iterator<?> it = up.columnBindingsIterator(); it.hasNext();) {
                if (it.next() instanceof ComputedColumnHandle c && old.equals(c.getName())) return false;
            }
            if (up.getDataBindingReference() != null) return means(up, owner, old);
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
            outer += "\\s*\\.\\s*_outer";
        }
        return source;
    }

    private static Pattern rowPattern(String outer, String old, ReportItemHandle owner) {
        String text = Pattern.quote(old);
        String start = outer.isEmpty() && owner instanceof ExtendedItemHandle ? "(?:row|data)" : "row";
        return Pattern.compile("((?<![\\w$.])" + start + outer + ")\\s*(?:\\[\\s*([\"'])" + ExpressionService.quotedName(old) + "\\2\\s*\\]|\\.\\s*" + text + "(?![\\w$]))");
    }

    private static final String ROW_DATA = "this\\s*\\.\\s*getRowData\\s*\\(\\s*\\)";

    /** In a script, `this.getRowData().getColumnValue("x")` reads the same binding as `row["x"]`, also by a variable. */
    private static String inRowData(String source, ReportItemHandle rows, ReportItemHandle owner, String old, String name, DesignElementHandle h, Tally tally) {
        if (!source.contains("getColumnValue")) return source;
        StringJoiner known = new StringJoiner("|", "(?<![\\w$.])(?:", ")");
        known.add(ROW_DATA);
        Matcher variable = Pattern.compile("(?<![\\w$.])([\\w$]+)\\s*=\\s*" + ROW_DATA + "(?!\\s*\\.)").matcher(source);
        while (variable.find()) {
            String given = Pattern.quote(variable.group(1));
            // Given something else too, it is not known what it reads
            if (!Pattern.compile("(?<![\\w$.])" + given + "\\s*=(?!=)(?!\\s*" + ROW_DATA + "(?!\\s*\\.))").matcher(source).find()) known.add(given);
        }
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

    /** A chart keeps its formulas in a text of its own, which is not changed here. */
    private static void requireNoChart(ExtendedItemHandle chart, ReportItemHandle owner, String old) {
        if (means(chart, owner, old)) requireNoChart(chart, rowPattern("", old, owner), old);
    }

    private static void requireNoChart(ExtendedItemHandle chart, Pattern reads, String old) {
        Object xml = chart.getProperty("xmlRepresentation");
        if (xml == null) return;
        String text = String.valueOf(xml).replace("&quot;", "\"").replace("&apos;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
        if (reads.matcher(text).find()) throw left(chart, old, "the chart #" + chart.getID() + " reads it, and a chart cannot be changed here.");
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

    /** Inside the transaction of the caller: `row` or `dataSetRow` in the data set itself, `dataSetRow` in what shows it. */
    static void followColumn(DataSetHandle owner, String old, String name) throws Exception {
        followColumn(owner, old, name, Set.of());
    }

    /** `path`: the data sets it came through. A broken report may join one with itself without end. */
    private static void followColumn(DataSetHandle owner, String old, String name, Set<Long> path) throws Exception {
        String column = "\\s*(?:\\[\\s*([\"'])" + ExpressionService.quotedName(old) + "\\2\\s*\\]|\\.\\s*" + Pattern.quote(old) + "(?![\\w$]))";
        Pattern inside = Pattern.compile("((?<![\\w$.])(?:row|dataSetRow))" + column);
        // On the page, `row` reads a column binding, which keeps its own name
        Pattern outside = Pattern.compile("((?<![\\w$.])dataSetRow)" + column);
        java.util.function.Function<Matcher, String> next =
            m -> m.group(1) + "[" + ExpressionService.quoted(name, m.group(2) == null ? '"' : m.group(2).charAt(0)) + "]";
        Tally tally = new Tally(true);
        for (DesignElementHandle h : References.everything((ReportDesignHandle) owner.getModuleHandle())) {
            Pattern reads = h.getElement() == owner.getElement() ? inside : outside;
            for (ExpressionService.Found found : ExpressionService.found(h)) {
                if (!readsRows(h, found.property(), owner)) continue;
                String changed = replace(found.place().text(), reads, next, h, tally);
                if (!changed.equals(found.place().text())) ExpressionService.write(found.place(), changed);
            }
            if (!readsRows(h, "", owner)) continue;
            // BIRT makes a binding of its own for a chart that reads `dataSetRow` without one
            if (h instanceof ExtendedItemHandle chart && chart.getPropertyDefn("xmlRepresentation") != null) requireNoChart(chart, outside, old);
            scripts(h, reads, next, tally);
            if (h instanceof TextItemHandle text && text.getContent() != null) {
                String changed = ExpressionService.VALUE_OF.matcher(text.getContent()).replaceAll(part ->
                    Matcher.quoteReplacement(part.group(1) + replace(part.group(2), reads, next, h, tally) + part.group(3)));
                if (!changed.equals(text.getContent())) text.setContent(changed);
            }
        }
        Set<Long> through = new HashSet<>(path);
        through.add(owner.getID());
        for (DesignElementHandle h : References.everything((ReportDesignHandle) owner.getModuleHandle())) {
            if (h instanceof JointDataSetHandle joint && !through.contains(joint.getID())) followJoined(joint, owner, old, name, inside, next, tally, through);
        }
    }

    /** What joins the data set compares its column, and has it as "Orders::ID": as "Orders1::ID" and "Orders2::ID" when joined with itself. */
    private static void followJoined(JointDataSetHandle joint, DataSetHandle owner, String old, String name,
                                     Pattern reads, java.util.function.Function<Matcher, String> next, Tally tally, Set<Long> path) throws Exception {
        boolean left = false;
        boolean right = false;
        for (Iterator<?> it = joint.joinConditionsIterator(); it.hasNext();) {
            if (!(it.next() instanceof JoinConditionHandle c)) continue;
            left = owner.getName().equals(c.getLeftDataSet());
            right = owner.getName().equals(c.getRightDataSet());
            if (left) condition(joint, ExpressionService.find(c, JoinCondition.LEFT_EXPRESSION_MEMBER), reads, next, tally);
            if (right) condition(joint, ExpressionService.find(c, JoinCondition.RIGHT_EXPRESSION_MEMBER), reads, next, tally);
        }
        List<String> prefixes = left && right ? List.of(owner.getName() + "1::", owner.getName() + "2::")
            : left || right ? List.of(owner.getName() + "::") : List.of();
        for (String prefix : prefixes) {
            // It may be joined again: "Sales::Orders::ID"
            followColumn(joint, prefix + old, prefix + name, path);
            DatasetRules.forget(joint, prefix + old, prefix + name);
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
        DataSetHandle read = ExpressionService.scopeOf(h, property).dataSet();
        return read != null && read.getElement() == owner.getElement();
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
