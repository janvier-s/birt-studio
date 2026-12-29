package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;
import org.eclipse.birt.report.model.core.Module;
import org.eclipse.birt.report.model.util.ContentIterator;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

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
    private static Pattern readsOf(String name) {
        String text = Pattern.quote(name);
        String inQuotes = ExpressionService.quotedName(name);
        return Pattern.compile("(\\bparams\\s*\\[\\s*)([\"'])" + inQuotes + "\\2(?=\\s*\\])"
            + "|\\bparams\\s*\\.\\s*" + text + "(?![\\w$])"
            + "|(\\b(?:[gs]etParameter(?:Value|DisplayText)|findParameter)\\s*\\(\\s*)([\"'])" + inQuotes + "\\4");
    }

    private static String rename(String code, Pattern reads, String name) {
        return reads.matcher(code).replaceAll(m -> {
            if (m.group(1) != null) return Matcher.quoteReplacement(m.group(1) + ExpressionService.quoted(name, m.group(2).charAt(0)));
            if (m.group(3) != null) return Matcher.quoteReplacement(m.group(3) + ExpressionService.quoted(name, m.group(4).charAt(0)));
            return Matcher.quoteReplacement("params[" + ExpressionService.quoted(name, '"') + "]");
        });
    }

    /** The elements that read parameter `old`. With a new name, they are changed too. */
    private static Set<Long> parameterUses(ReportDesignHandle design, String old, String name) throws Exception {
        Pattern reads = readsOf(old);
        Set<Long> users = new LinkedHashSet<>();
        for (DesignElementHandle h : everything(design)) {
            for (ExpressionService.Place place : ExpressionService.places(h)) {
                if (!reads.matcher(place.text()).find()) continue;
                users.add(h.getID());
                if (name != null) ExpressionService.write(place, rename(place.text(), reads, name));
            }
            for (IElementPropertyDefn method : h.getDefn().getMethods()) {
                PropertyHandle script = h.getPropertyHandle(method.getName());
                if (script == null || !script.isLocal() || script.getStringValue() == null) continue;
                if (!reads.matcher(script.getStringValue()).find()) continue;
                users.add(h.getID());
                if (name != null) script.setValue(rename(script.getStringValue(), reads, name));
            }
            if (h instanceof TextItemHandle text && text.getContent() != null && reads.matcher(text.getContent()).find()) {
                users.add(h.getID());
                if (name != null) text.setContent(rename(text.getContent(), reads, name));
            }
            if (h instanceof OdaDataSetHandle dataSet) {
                for (Iterator<?> it = dataSet.parametersIterator(); it.hasNext();) {
                    if (it.next() instanceof OdaDataSetParameterHandle p && old.equals(p.getParamName())) {
                        users.add(h.getID());
                        if (name != null) p.setParamName(name);
                    }
                }
            }
            if (h.getPropertyDefn("filter") != null) {
                for (Iterator<?> it = h.getPropertyHandle("filter").iterator(); it.hasNext();) {
                    if (it.next() instanceof FilterConditionHandle f && old.equals(f.getDynamicFilterParameter())) {
                        users.add(h.getID());
                        if (name != null) f.setDynamicFilterParameter(name);
                    }
                }
            }
        }
        return users;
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
            Set<Long> users = parameterUses(design, old, null);
            throw new Question("PARAM_NAME", "The parameter \"" + old + "\" was not renamed. The program that runs the report sends this name, and "
                + users.size() + " element(s) of the report read it. Only the user can rename it, in BIRT Studio.", detail(old, users));
        }
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Rename parameter");
        try {
            param.setName(name);
            parameterUses(design, old, name);
            if (stillReads(design, readsOf(old))) {
                throw new Question("PARAM_LEFT", "The parameter \"" + old + "\" was not renamed: a chart or another part reads it where it cannot be changed here.", detail(old, Set.of()));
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
    private static boolean stillReads(ReportDesignHandle design, Pattern reads) throws Exception {
        java.io.ByteArrayOutputStream xml = new java.io.ByteArrayOutputStream();
        design.serialize(xml);
        javax.xml.parsers.DocumentBuilderFactory factory = javax.xml.parsers.DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        org.w3c.dom.Document document = factory.newDocumentBuilder().parse(new java.io.ByteArrayInputStream(xml.toByteArray()));
        for (String tag : List.of("expression", "method", "value", "xml-property")) {
            org.w3c.dom.NodeList all = document.getElementsByTagName(tag);
            for (int i = 0; i < all.getLength(); i++) {
                org.w3c.dom.Element e = (org.w3c.dom.Element) all.item(i);
                boolean chart = "xml-property".equals(tag);
                if (chart && !"xmlRepresentation".equals(e.getAttribute("name")) || ExpressionType.CONSTANT.equals(e.getAttribute("type"))) continue;
                // Plain texts use the same tag, such as the resource files. A formula without a type has already followed
                if ("value".equals(tag) && !ExpressionType.JAVASCRIPT.equals(e.getAttribute("type"))) continue;
                if (reads.matcher(chart ? Renames.unescaped(e.getTextContent()) : e.getTextContent()).find()) return true;
            }
        }
        return false;
    }

    // ---- Following a rename -------------------------------------------------

    /**
     * After a page model is renamed, the plain-text references BIRT does not follow on its own. Styles and data sets
     * are in `Renames`.
     */
    static void followRename(ReportDesignHandle design, DesignElementHandle renamed, String old, String name) throws Exception {
        if (old == null || old.isEmpty() || name == null || old.equals(name)) return;
        if (renamed instanceof MasterPageHandle) {
            for (DesignElementHandle e : everything(design)) {
                if (e.getPropertyDefn("masterPage") != null && e.getPropertyHandle("masterPage").isLocal()
                    && old.equals(e.getStringProperty("masterPage"))) e.setProperty("masterPage", name);
            }
        }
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
            if (h.getName() != null) out.addAll(parameterUses(design, h.getName(), null));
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
