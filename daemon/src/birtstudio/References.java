package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;
import org.eclipse.birt.report.model.core.Module;
import org.eclipse.birt.report.model.util.ContentIterator;

import java.util.*;
import java.util.regex.Matcher;

/** Finds what uses a parameter, a data set, a data source, a style or a page model, so that none is lost without a word. */
final class References {
    private References() {}

    /** The page asks the user, then sends the request again. `detail` is what it shows. */
    static final class Question extends IllegalStateException {
        final String code;
        final Object detail;

        Question(String code, String message, Object detail) {
            super(message);
            this.code = code;
            this.detail = detail;
        }
    }

    /** The report and everything in it, also what crosstabs and cubes hold. */
    static List<DesignElementHandle> everything(ReportDesignHandle design) {
        Module module = design.getModule();
        List<DesignElementHandle> out = new ArrayList<>(List.of(design));
        new ContentIterator(module, module).forEachRemaining(e -> out.add(e.getHandle(module)));
        // The filters and sorts of a crosstab are elements that this list leaves out
        Set<Object> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        for (DesignElementHandle h : out) seen.add(h.getElement());
        for (int i = 0; i < out.size(); i++) {
            for (Object o : out.get(i).getDefn().getProperties()) {
                IElementPropertyDefn p = (IElementPropertyDefn) o;
                if (!ElementInspector.holdsElements(p) || !(out.get(i).getProperty(p.getName()) instanceof List<?> held)) continue;
                for (Object one : held) if (one instanceof DesignElementHandle h && seen.add(h.getElement())) out.add(h);
            }
        }
        return out;
    }

    // ---- Parameters ---------------------------------------------------------

    /** params["Name"], params.Name and reportContext.getParameterValue("Name") */
    private static JsRenames.Search readsOf(String old, String name) {
        JsRenames.Key key = new JsRenames.Key(old, name, false);
        return JsRenames.Search.of(key, JsRenames.member(key, "params"),
            JsRenames.argument(key, "getParameterValue", "setParameterValue", "getParameterDisplayText", "setParameterDisplayText", "findParameter"));
    }

    /** What renaming a parameter changes, or the refusal it would get. */
    static void parameter(ReportDesignHandle design, String old, String name, Renames.Tally tally) throws Exception {
        JsRenames.Search reads = readsOf(old, name);
        for (DesignElementHandle h : everything(design)) if (Renames.chartReads(h, reads)) throw unchangeable(old, Set.of(h.getID()));
        parameterUses(design, old, name, tally);
    }

    private static Question unchangeable(String old, Set<Long> users) {
        return new Question("PARAM_LEFT", "The parameter \"" + old + "\" was not renamed: a chart or another part reads it where it cannot be changed here.", detail(old, users));
    }

    /** What cannot be written again stays, and `stillReads` finds it. */
    private static String follow(String source, JsRenames.Search reads, DesignElementHandle h, Renames.Tally tally) {
        JsRenames.Result found = reads.in(source);
        tally.add(h, found.places());
        return tally.rewrite ? found.text() : source;
    }

    /** The elements that read parameter `old`. */
    private static Set<Long> parameterUses(ReportDesignHandle design, String old) throws Exception {
        Renames.Tally tally = new Renames.Tally(false);
        parameterUses(design, old, old, tally);
        return tally.ids;
    }

    private static void parameterUses(ReportDesignHandle design, String old, String name, Renames.Tally tally) throws Exception {
        JsRenames.Search reads = readsOf(old, name);
        for (DesignElementHandle h : everything(design)) {
            for (ExpressionService.Place place : ExpressionService.places(h)) {
                String next = follow(place.text(), reads, h, tally);
                if (!next.equals(place.text())) ExpressionService.write(place, next);
            }
            for (IElementPropertyDefn method : h.getDefn().getMethods()) {
                PropertyHandle script = h.getPropertyHandle(method.getName());
                if (script == null || !script.isLocal() || script.getStringValue() == null) continue;
                String next = follow(script.getStringValue(), reads, h, tally);
                if (!next.equals(script.getStringValue())) script.setValue(next);
            }
            if (h instanceof TextItemHandle text && text.getContent() != null) {
                String next = ExpressionService.VALUE_OF.matcher(text.getContent()).replaceAll(part ->
                    Matcher.quoteReplacement(part.group(1) + follow(part.group(2), reads, h, tally) + part.group(3)));
                if (!next.equals(text.getContent())) text.setContent(next);
            }
            if (h instanceof OdaDataSetHandle dataSet) {
                for (Iterator<?> it = dataSet.parametersIterator(); it.hasNext();) {
                    if (it.next() instanceof OdaDataSetParameterHandle p && old.equals(p.getParamName())) {
                        tally.add(h, 1);
                        if (tally.rewrite) p.setParamName(name);
                    }
                }
            }
            if (h.getPropertyDefn("filter") != null) {
                for (Iterator<?> it = h.getPropertyHandle("filter").iterator(); it.hasNext();) {
                    if (it.next() instanceof FilterConditionHandle f && old.equals(f.getDynamicFilterParameter())) {
                        tally.add(h, 1);
                        if (tally.rewrite) f.setDynamicFilterParameter(name);
                    }
                }
            }
        }
    }

    /**
     * Renames a parameter everywhere the report reads it, in one undo step. The program that runs the report also knows
     * the name, and nothing here can change that: without `agreed` it asks.
     */
    static void renameParameter(ParameterHandle param, String name, boolean agreed) throws Exception {
        String old = param.getName();
        if (old == null || old.equals(name)) return;
        ReportDesignHandle design = (ReportDesignHandle) param.getModuleHandle();
        if (!agreed) {
            Set<Long> users = parameterUses(design, old);
            throw new Question("PARAM_NAME", "The parameter \"" + old + "\" was not renamed. The program that runs the report sends this name, and "
                + users.size() + " element(s) of the report read it. Only the user can rename it, in BIRT Studio.", detail(old, users));
        }
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Rename parameter");
        try {
            param.setName(name);
            parameterUses(design, old, name, new Renames.Tally(true));
            if (stillReads(design, readsOf(old, name))) {
                throw unchangeable(old, Set.of());
            }
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** The code that is left as it was: a chart keeps its own in a text. What a label says is no code. */
    private static boolean stillReads(ReportDesignHandle design, JsRenames.Search reads) throws Exception {
        java.io.ByteArrayOutputStream xml = new java.io.ByteArrayOutputStream();
        design.serialize(xml);
        org.w3c.dom.Document document = JsRenames.safeXml().newDocumentBuilder().parse(new java.io.ByteArrayInputStream(xml.toByteArray()));
        for (String tag : List.of("expression", "method", "value", "xml-property")) {
            org.w3c.dom.NodeList all = document.getElementsByTagName(tag);
            for (int i = 0; i < all.getLength(); i++) {
                org.w3c.dom.Element e = (org.w3c.dom.Element) all.item(i);
                boolean chart = "xml-property".equals(tag);
                if (chart && !"xmlRepresentation".equals(e.getAttribute("name")) || ExpressionType.CONSTANT.equals(e.getAttribute("type"))) continue;
                // Plain texts use the same tag, such as the resource files. A formula without a type has already followed
                if ("value".equals(tag) && !ExpressionType.JAVASCRIPT.equals(e.getAttribute("type"))) continue;
                if (chart ? JsRenames.anyInXml(e.getTextContent(), reads::reads) : reads.reads(e.getTextContent())) return true;
            }
        }
        return false;
    }

    // ---- Deleting -----------------------------------------------------------

    /** Deleting it must not leave anything that points to nothing, unless the user agreed. */
    static void requireUnused(DesignElementHandle h) throws Exception {
        Set<Long> users = users(h);
        if (users.isEmpty()) return;
        String name = h.getName() == null ? "#" + h.getID() : h.getName();
        throw new Question("IN_USE", "\"" + name + "\" was not deleted: it is used by "
            + String.join(", ", users.stream().map(id -> "#" + id).toList()) + ". Change them first.", detail(name, users));
    }

    static Set<Long> users(DesignElementHandle h) throws Exception {
        ReportDesignHandle design = (ReportDesignHandle) h.getModuleHandle();
        Set<Long> out = new LinkedHashSet<>();
        if (h instanceof ParameterHandle) {
            if (h.getName() != null) out.addAll(parameterUses(design, h.getName()));
        } else if (h instanceof ParameterGroupHandle group) {
            for (Object o : group.getParameters().getContents()) out.addAll(users((DesignElementHandle) o));
            for (Object o : group.getParameters().getContents()) out.remove(((DesignElementHandle) o).getID());
        } else if (h instanceof DataSetHandle || h instanceof DataSourceHandle || h instanceof SharedStyleHandle
            || h instanceof MasterPageHandle || h instanceof org.eclipse.birt.report.model.api.olap.CubeHandle) {
            for (Iterator<?> it = h.clientsIterator(); it.hasNext();) {
                if (it.next() instanceof DesignElementHandle user) out.add(user.getID());
            }
            // Lists of choices name their data set in plain text, and page breaks their page model
            for (DesignElementHandle e : h.getName() == null ? List.<DesignElementHandle>of() : everything(design)) {
                if (h instanceof DataSetHandle && e instanceof AbstractScalarParameterHandle param && h.getName().equals(param.getDataSetName())) out.add(e.getID());
                if (h instanceof MasterPageHandle && e.getPropertyDefn("masterPage") != null && e.getPropertyHandle("masterPage").isLocal()
                    && h.getName().equals(e.getStringProperty("masterPage"))) out.add(e.getID());
            }
        }
        out.remove(h.getID());
        return out;
    }

    private static Map<String, Object> detail(String name, Set<Long> users) {
        return Map.of("name", name, "ids", List.copyOf(users));
    }
}
