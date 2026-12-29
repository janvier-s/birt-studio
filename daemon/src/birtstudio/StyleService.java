package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.activity.SemanticException;
import org.eclipse.birt.report.model.api.core.IStructure;
import org.eclipse.birt.report.model.api.css.CssStyleSheetHandle;
import org.eclipse.birt.report.model.api.css.StyleSheetException;
import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.report.model.api.elements.structures.HighlightRule;
import org.eclipse.birt.report.model.api.elements.structures.StyleRule;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;
import org.eclipse.birt.report.model.api.metadata.IPredefinedStyle;
import org.eclipse.birt.report.model.api.metadata.IPropertyType;
import org.eclipse.birt.report.model.metadata.MetaDataDictionary;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;

/** Named styles: made, changed, and copied from a CSS file. */
final class StyleService {
    private StyleService() {}

    /** The rule of a style that colours one row out of two */
    private static final Pattern EVERY_OTHER = Pattern.compile("\\s*row\\s*(?:\\.\\s*__rownum|\\[\\s*[\"']__rownum[\"']\\s*\\])\\s*%\\s*2\\s*;?\\s*");
    private static final String ROW_TEST = "row[\"__rownum\"] % 2";
    private static final int MAX_CSS = 2_000_000;

    /** The names BIRT applies by itself: "table-header", "label"... */
    static List<String> predefined() {
        List<String> out = new ArrayList<>();
        for (IPredefinedStyle s : MetaDataDictionary.getInstance().getPredefinedStyles()) out.add(s.getName());
        out.sort(null);
        return out;
    }

    static boolean isPredefined(String name) {
        return name != null && MetaDataDictionary.getInstance().getPredefinedStyle(name) != null;
    }

    /** The styles read from linked CSS files: they can be applied, not changed. */
    static List<Map<String, Object>> linked(ReportDesignHandle design) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : design.getAllCssStyleSheets()) {
            if (!(o instanceof CssStyleSheetHandle sheet)) continue;
            for (Iterator<?> it = sheet.getStyleIterator(); it.hasNext();) {
                if (it.next() instanceof StyleHandle style && style.getName() != null) {
                    Map<String, Object> one = new LinkedHashMap<>();
                    one.put("name", style.getName());
                    one.put("file", sheet.getFileName());
                    out.add(one);
                }
            }
        }
        return out;
    }

    /** A name that leads to no style would be written without a word, and change nothing in the PDF. */
    static void requireStyle(DesignElementHandle h, Object name) {
        if (h.getModuleHandle() instanceof ReportDesignHandle design && design.findStyle(String.valueOf(name)) == null) {
            throw new ExpressionService.Conflict("NO_STYLE", "There is no style named \"" + name + "\" in this report.", String.valueOf(name));
        }
    }

    /**
     * {name, properties: {color: "#000000", fontWeight: null}, stripes: {color, textColor, start: "first"|"second"}}.
     * A null value takes the setting away. Without `stripes`, the coloured rows stay as they are; null removes them.
     * `applyTo`: the elements that take the style, in the same undo step.
     */
    static long save(ReportDesignHandle design, SharedStyleHandle style, Map<String, Object> body) throws Exception {
        String name = body.get("name") == null ? "" : String.valueOf(body.get("name")).trim();
        if (style == null && name.isEmpty()) throw new IllegalArgumentException("A style needs a name.");
        if (!name.isEmpty() && (style == null || !name.equals(style.getName())) && ownStyle(design, name) != null) {
            throw new ExpressionService.Conflict("NAME_TAKEN", "There is already a style named \"" + name + "\".", name);
        }
        CommandStack cs = design.getCommandStack();
        cs.startTrans(style == null ? "Create style" : "Edit style");
        try {
            SharedStyleHandle target = style;
            if (target == null) {
                target = design.getElementFactory().newStyle(name);
                design.getStyles().add(target);
            } else if (!name.isEmpty() && !name.equals(target.getName())) {
                Renames.rename(target, name);
            }
            if (body.get("properties") instanceof Map<?, ?> properties) {
                for (Map.Entry<?, ?> e : properties.entrySet()) set(target, String.valueOf(e.getKey()), e.getValue());
            }
            if (body.containsKey("stripes")) stripes(target, body.get("stripes"));
            if (body.get("applyTo") instanceof List<?> ids) {
                for (Object id : ids) {
                    if (!(design.getElementByID(((Number) id).longValue()) instanceof ReportElementHandle item) || !item.getDefn().hasStyle()) throw new IllegalArgumentException("Element #" + id + " takes no style.");
                    if (body.get("stripes") instanceof Map<?, ?>) keepLook(item, target);
                    item.setStyle(target);
                }
            }
            cs.commit();
            return target.getID();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** An element has one style: what its present style gives and coloured rows do not is written on the element itself. */
    private static void keepLook(ReportElementHandle item, SharedStyleHandle next) throws Exception {
        SharedStyleHandle old = item.getStyle();
        if (old == null || next.getName().equals(old.getName())) return;
        Set<String> given = localsOf(next).keySet();
        for (String property : localsOf(old).keySet()) {
            if (!given.contains(property) && !item.getPropertyHandle(property).isLocal()) item.setProperty(property, old.getProperty(property));
        }
        PropertyHandle own = item.getPropertyHandle(StyleHandle.HIGHLIGHT_RULES_PROP);
        List<StructureHandle> had = StructureService.entries(old.getPropertyHandle(StyleHandle.HIGHLIGHT_RULES_PROP));
        if (own.isLocal() || had.stream().allMatch(StyleService::isStripe)) return;
        // The last rule wins: a colour that warns stays above the coloured rows
        List<IStructure> rules = new ArrayList<>();
        for (StructureHandle rule : StructureService.entries(next.getPropertyHandle(StyleHandle.HIGHLIGHT_RULES_PROP))) rules.add(rule.getStructure().copy());
        for (StructureHandle rule : had) if (!isStripe(rule)) rules.add(rule.getStructure().copy());
        for (IStructure rule : rules) own.addItem(rule);
    }

    private static boolean isStripe(StructureHandle entry) {
        return entry instanceof HighlightRuleHandle rule && rule.getTestExpression() != null && EVERY_OTHER.matcher(rule.getTestExpression()).matches();
    }

    private static SharedStyleHandle ownStyle(ReportDesignHandle design, String name) {
        for (DesignElementHandle h : design.getStyles().getContents()) if (h instanceof SharedStyleHandle s && name.equals(s.getName())) return s;
        return null;
    }

    private static void set(SharedStyleHandle style, String property, Object value) throws SemanticException {
        IElementPropertyDefn defn = style.getPropertyDefn(property);
        if (defn == null || !defn.isStyleProperty() || defn.getTypeCode() == IPropertyType.STRUCT_TYPE) {
            throw new IllegalArgumentException("Not a setting of a style: " + property);
        }
        if (value == null || String.valueOf(value).isBlank()) style.clearProperty(property);
        else style.setProperty(property, value);
    }

    /** The name of the setting in what BIRT says about it: The value "1" for CSS2 property "flex" is not supported. */
    private static final Pattern REFUSED = Pattern.compile("property \"([^\"]+)\"");

    private static void stripes(SharedStyleHandle style, Object wanted) throws Exception {
        PropertyHandle rules = style.getPropertyHandle(StyleHandle.HIGHLIGHT_RULES_PROP);
        int at = -1;
        List<StructureHandle> entries = StructureService.entries(rules);
        for (int i = 0; i < entries.size() && at < 0; i++) if (isStripe(entries.get(i))) at = i;
        if (!(wanted instanceof Map<?, ?> stripes)) {
            if (at >= 0) rules.removeItem(at);
            return;
        }
        if (stripes.get("color") == null && stripes.get("textColor") == null) throw new IllegalArgumentException("Coloured rows need a colour.");
        HighlightRuleHandle rule;
        if (at < 0) {
            HighlightRule made = StructureFactory.createHighlightRule();
            made.setTestExpression(ROW_TEST);
            made.setProperty(StyleRule.OPERATOR_MEMBER, DesignChoiceConstants.MAP_OPERATOR_EQ);
            made.setProperty(StyleRule.VALUE1_MEMBER, new ArrayList<>(List.of("1")));
            rules.addItem(made);
            rule = (HighlightRuleHandle) StructureService.entries(rules).getLast();
        } else {
            rule = (HighlightRuleHandle) entries.get(at);
        }
        // BIRT counts the rows from 0
        rule.getMember(StyleRule.OPERATOR_MEMBER).setValue(DesignChoiceConstants.MAP_OPERATOR_EQ);
        rule.getMember(StyleRule.VALUE1_MEMBER).setValue(new ArrayList<>(List.of("first".equals(stripes.get("start")) ? "0" : "1")));
        rule.getMember(HighlightRule.BACKGROUND_COLOR_MEMBER).setValue(stripes.get("color"));
        rule.getMember(HighlightRule.COLOR_MEMBER).setValue(stripes.get("textColor"));
    }

    // ---- CSS files ----------------------------------------------------------

    /**
     * {css, names, replace, preview}. A preview lists what BIRT understands in the file. Without it, the styles of
     * `names`, or all of them, are copied into the report. A name that is taken gets a number, unless `replace`.
     */
    static Map<String, Object> css(ReportDesignHandle design, Map<String, Object> body) throws Exception {
        String css = body.get("css") == null ? "" : String.valueOf(body.get("css"));
        if (css.isBlank()) throw new ExpressionService.Conflict("CSS_EMPTY", "The CSS file is empty.");
        if (css.length() > MAX_CSS) throw new ExpressionService.Conflict("CSS_TOO_BIG", "The CSS file is too long.");
        CssStyleSheetHandle sheet;
        try {
            sheet = design.openCssStyleSheet(new ByteArrayInputStream(css.getBytes(StandardCharsets.UTF_8)));
        } catch (StyleSheetException e) {
            throw new ExpressionService.Conflict("CSS_UNREAD", "BIRT cannot read this CSS file: " + e.getMessage());
        }
        Map<String, SharedStyleHandle> found = new LinkedHashMap<>();
        for (Iterator<?> it = sheet.getStyleIterator(); it.hasNext();) {
            if (it.next() instanceof SharedStyleHandle style && style.getName() != null) found.put(style.getName(), style);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        if (Boolean.TRUE.equals(body.get("preview"))) {
            List<Map<String, Object>> styles = new ArrayList<>();
            for (SharedStyleHandle style : found.values()) {
                Map<String, Object> one = new LinkedHashMap<>();
                one.put("name", style.getName());
                one.put("style", localsOf(style));
                one.put("exists", ownStyle(design, style.getName()) != null);
                // The settings of this style that BIRT does not have
                List<String> ignored = new ArrayList<>();
                for (Object w : orEmpty(sheet.getWarnings(style.getName()))) {
                    String said = String.valueOf(w);
                    var named = REFUSED.matcher(said);
                    ignored.add(named.find() ? named.group(1) : said);
                }
                one.put("ignored", ignored);
                styles.add(one);
            }
            out.put("styles", styles);
            List<String> left = new ArrayList<>();
            for (Object o : orEmpty(sheet.getUnsupportedStyles())) left.add(String.valueOf(o));
            out.put("unsupported", left);
            return out;
        }
        List<String> names = new ArrayList<>(found.keySet());
        if (body.get("names") instanceof List<?> wanted) {
            for (Object name : wanted) if (!found.containsKey(String.valueOf(name))) throw new IllegalArgumentException("No style named \"" + name + "\" in this CSS file.");
            names = wanted.stream().map(String::valueOf).distinct().toList();
        }
        if (names.isEmpty()) throw new ExpressionService.Conflict("CSS_NOTHING", "BIRT finds no style it can use in this CSS file.");
        List<Map<String, Object>> made = new ArrayList<>();
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Import styles");
        try {
            for (String name : names) {
                SharedStyleHandle target = ownStyle(design, name);
                if (target != null && Boolean.TRUE.equals(body.get("replace"))) {
                    for (String property : localsOf(target).keySet()) target.clearProperty(property);
                } else {
                    // The factory adds a number to a name that is taken
                    target = design.getElementFactory().newStyle(name);
                    design.getStyles().add(target);
                }
                SharedStyleHandle from = found.get(name);
                for (String property : localsOf(from).keySet()) target.setProperty(property, from.getProperty(property));
                made.add(Map.of("id", target.getID(), "name", target.getName()));
            }
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
        out.put("styles", made);
        return out;
    }

    private static List<?> orEmpty(List<?> list) {
        return list == null ? List.of() : list;
    }

    /** The settings written in the style itself */
    private static Map<String, String> localsOf(SharedStyleHandle style) {
        Map<String, String> out = new LinkedHashMap<>();
        for (Iterator<?> it = style.getPropertyIterator(); it.hasNext();) {
            PropertyHandle p = (PropertyHandle) it.next();
            if (p.isLocal() && p.getPropertyDefn().isStyleProperty() && p.getPropertyDefn().getTypeCode() != IPropertyType.STRUCT_TYPE && p.getStringValue() != null) {
                out.put(p.getPropertyDefn().getName(), p.getStringValue());
            }
        }
        return out;
    }
}
