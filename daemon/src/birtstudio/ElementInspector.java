package birtstudio;

import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.TOC;
import org.eclipse.birt.report.model.api.metadata.*;

import java.util.*;

/** Everything about one element, for the panel of its properties. */
final class ElementInspector {
    static Map<String, Object> buildElementInspector(long id) {
        DesignElementHandle h = findElement(id);
        IElementDefn defn = h.getDefn();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", h.getID());
        out.put("type", defn.getName());
        out.put("displayType", defn.getDisplayName());
        out.put("name", h.getName());
        String displayLabel = ReportSnapshot.readElementLabel(h);
        if (displayLabel != null) out.put("displayLabel", displayLabel);
        out.put("supportsRomName", defn.getNameOption() != MetaDataConstants.NO_NAME);

        List<Map<String, Object>> properties = new ArrayList<>();
        List<Map<String, Object>> scripts = new ArrayList<>();
        Set<String> seen = new HashSet<>();

        List<IElementPropertyDefn> allDefs = new ArrayList<>(defn.getProperties());
        for (IElementPropertyDefn m : defn.getMethods()) {
            if (!allDefs.contains(m)) allDefs.add(m);
        }

        for (IElementPropertyDefn pd : allDefs) {
            if (!seen.add(pd.getName())) continue;
            if (!pd.isVisible()) continue;

            PropertyHandle ph = h.getPropertyHandle(pd.getName());
            if (ph == null) continue;

            Map<String, Object> pMap = new LinkedHashMap<>();
            pMap.put("name", pd.getName());
            pMap.put("displayName", pd.getDisplayName() != null ? pd.getDisplayName() : pd.getName());
            String typeName = ExpressionService.isExpression(pd) ? "expression" : typeCodeName(pd.getTypeCode());
            pMap.put("type", typeName);
            pMap.put("typeCode", pd.getTypeCode());
            pMap.put("isStyle", pd.isStyleProperty());
            pMap.put("isList", pd.isList());
            pMap.put("isReadOnly", pd.isReadOnly());
            pMap.put("allowExpression", pd.allowExpression());
            pMap.put("isLocal", ph.isLocal());
            pMap.put("isSet", ph.isSet());
            pMap.put("group", classifyGroup(pd));
            if (pd.isStyleProperty()) pMap.put("origin", StyleOrigin.describe(h, pd));

            Object defVal = pd.getDefault();
            if (defVal != null) pMap.put("defaultValue", defVal.toString());

            // Choices / enum values
            IChoiceSet cs = pd.getAllowedChoices();
            if (cs == null) cs = pd.getChoices();
            if (cs != null && cs.getChoices() != null && cs.getChoices().length > 0) {
                List<Map<String, String>> choices = new ArrayList<>();
                for (IChoice c : cs.getChoices()) {
                    Map<String, String> cm = new LinkedHashMap<>();
                    cm.put("name", c.getName());
                    cm.put("label", c.getDisplayName() != null ? c.getDisplayName() : c.getName());
                    choices.add(cm);
                }
                pMap.put("choices", choices);
            }

            // Allowed units for dimension properties
            IChoiceSet units = pd.getAllowedUnits();
            if (units != null && units.getChoices() != null && units.getChoices().length > 0) {
                List<String> uList = new ArrayList<>();
                for (IChoice c : units.getChoices()) uList.add(c.getName());
                pMap.put("units", uList);
            }

            if (ExpressionService.TOC_ENTRY.equals(pd.getName())) {
                // One entry with one expression: shown as a plain field
                ExpressionService.Place toc = ExpressionService.find(h, pd.getName() + "." + TOC.TOC_EXPRESSION);
                properties.add(expressionField(pMap, TOC.TOC_EXPRESSION, null, toc));
                continue;
            }
            if (ExpressionService.PAGE_VARIABLES.equals(pd.getName())) {
                for (VariableElementHandle v : ExpressionService.pageVariables(h)) {
                    properties.add(expressionField(pMap, v.getName(), v.getName(), ExpressionService.find(h, pd.getName() + "." + v.getName())));
                }
                continue;
            }

            if (holdsElements(pd)) continue;

            // Structure list vs scalar value
            if (pd.getTypeCode() == IPropertyType.STRUCT_TYPE) {
                IStructureDefn sd = pd.getStructDefn();
                if (sd != null) {
                    List<Map<String, Object>> members = new ArrayList<>();
                    Iterator<IPropertyDefn> mit = sd.propertiesIterator();
                    while (mit != null && mit.hasNext()) {
                        IPropertyDefn mpd = mit.next();
                        Map<String, Object> mm = new LinkedHashMap<>();
                        mm.put("name", mpd.getName());
                        mm.put("displayName", mpd.getDisplayName() != null ? mpd.getDisplayName() : mpd.getName());
                        mm.put("type", ExpressionService.isExpression(mpd) ? "expression" : typeCodeName(mpd.getTypeCode()));
                        IChoiceSet mcs = mpd.getAllowedChoices() != null ? mpd.getAllowedChoices() : mpd.getChoices();
                        if (mcs != null && mcs.getChoices() != null) {
                            List<String> ch = new ArrayList<>();
                            for (IChoice c : mcs.getChoices()) ch.add(c.getName());
                            mm.put("choices", ch);
                        }
                        members.add(mm);
                    }
                    pMap.put("structName", sd.getName());
                    pMap.put("canAdd", StructureService.canCreate(sd.getName()));
                    pMap.put("structMembers", members);
                }
                List<Map<String, Object>> items = new ArrayList<>();
                for (StructureHandle entry : StructureService.entries(ph)) items.add(ExpressionService.describeEntry(entry));
                pMap.put("value", items);
            } else if (pd.isList()) {
                List<?> lv = ph.getListValue();
                List<String> items = new ArrayList<>();
                if (lv != null) {
                    for (Object o : lv) if (o != null) items.add(o.toString());
                }
                pMap.put("value", items);
            } else {
                // BIRT fails on its own value here when the element comes from a library
                String strVal = pd.getTypeCode() == IPropertyType.EXTENDS_TYPE
                    ? (h.getExtends() == null ? null : h.getExtends().getQualifiedName()) : ph.getStringValue();
                pMap.put("value", strVal);
                if (ph.isLocal()) {
                    pMap.put("localValue", strVal);
                } else {
                    pMap.put("localValue", null);
                }
            }

            if (pd.getTypeCode() == IPropertyType.SCRIPT_TYPE || pd.getMethodInfo() != null) {
                scripts.add(pMap);
            } else if (ExpressionService.isExpressionList(pd) && ph.getListValue() != null && ph.getListValue().size() > 1) {
                // One field per value, so that editing one keeps the others
                List<?> values = ph.getListValue();
                for (int i = 0; i < values.size(); i++) {
                    Map<String, Object> one = new LinkedHashMap<>(pMap);
                    one.put("name", pd.getName() + "." + i);
                    one.put("displayName", pMap.get("displayName") + " " + (i + 1));
                    one.put("value", String.valueOf(values.get(i)));
                    if (ph.isLocal()) one.put("localValue", one.get("value"));
                    properties.add(one);
                }
            } else {
                properties.add(pMap);
            }
        }

        // Available slots where child elements can be added
        List<Map<String, Object>> slots = new ArrayList<>();
        for (int i = 0; i < defn.getSlotCount(); i++) {
            ISlotDefn sd = defn.getSlot(i);
            Map<String, Object> sm = new LinkedHashMap<>();
            sm.put("slotId", i);
            sm.put("name", sd.getName());
            sm.put("displayName", sd.getDisplayName());
            slots.add(sm);
        }

        out.put("properties", properties);
        out.put("scripts", scripts);
        out.put("slots", slots);
        return out;
    }

    private static Map<String, Object> expressionField(
        Map<String, Object> property, String part, String label, ExpressionService.Place place
    ) {
        Map<String, Object> one = new LinkedHashMap<>(property);
        String text = place == null ? null : place.text();
        one.put("name", property.get("name") + "." + part);
        if (label != null) one.put("displayName", property.get("displayName") + " · " + label);
        one.put("type", "expression");
        one.put("isLocal", text != null);
        one.put("value", text);
        one.put("localValue", text);
        return one;
    }

    private static String classifyGroup(IElementPropertyDefn pd) {
        String n = pd.getName();
        String g = pd.getGroupName();
        if (pd.getTypeCode() == IPropertyType.SCRIPT_TYPE || pd.getMethodInfo() != null) return "Scripts";
        if (n.startsWith("font") || n.equals("color") || n.startsWith("text") || n.equals("letterSpacing")
            || n.equals("wordSpacing") || n.equals("lineHeight") || n.equals("whiteSpace")) return "Font & Text";
        if (n.startsWith("border")) return "Border";
        if (n.startsWith("padding") || n.startsWith("margin")) return "Spacing";
        if (n.startsWith("background")) return "Background";
        if (n.startsWith("pageBreak") || n.equals("masterPage") || n.equals("repeatHeader")
            || n.equals("widows") || n.equals("orphans")) return "Page Break";
        if (n.equals("visibility") || n.equals("display") || n.equals("showIfBlank")
            || n.equals("suppressDuplicates")) return "Visibility";
        if (n.equals("highlightRules") || n.equals("mapRules")) return "Highlights & Map";
        if (n.equals("boundDataColumns") || n.equals("dataSet") || n.equals("resultSetColumn")
            || n.equals("paramBindings") || n.equals("filter") || n.equals("sort")) return "Data & Binding";
        if (n.startsWith("numberFormat") || n.startsWith("dateTimeFormat") || n.startsWith("stringFormat")
            || n.equals("numberAlign")) return "Format";
        if (n.equals("name") || n.equals("text") || n.equals("content") || n.equals("contentType")
            || n.equals("width") || n.equals("height") || n.equals("style") || n.equals("verticalAlign")
            || n.equals("colSpan") || n.equals("rowSpan") || n.equals("bookmark") || n.equals("toc")
            || n.equals("comments") || n.equals("queryText") || n.equals("dataSource")
            || n.equals("type") || n.equals("orientation")) return "General";
        if (g != null && !g.isEmpty()) return g;
        return "Advanced";
    }

    static boolean holdsElements(IElementPropertyDefn pd) {
        return pd.getTypeCode() == IPropertyType.ELEMENT_TYPE || pd.getTypeCode() == IPropertyType.CONTENT_ELEMENT_TYPE;
    }

    private static String typeCodeName(int tc) {
        return switch (tc) {
            case IPropertyType.STRING_TYPE -> "string";
            case IPropertyType.LITERAL_STRING_TYPE -> "literalString";
            case IPropertyType.NUMBER_TYPE -> "number";
            case IPropertyType.INTEGER_TYPE -> "integer";
            case IPropertyType.FLOAT_TYPE -> "float";
            case IPropertyType.DIMENSION_TYPE -> "dimension";
            case IPropertyType.COLOR_TYPE -> "color";
            case IPropertyType.CHOICE_TYPE -> "choice";
            case IPropertyType.BOOLEAN_TYPE -> "boolean";
            case IPropertyType.EXPRESSION_TYPE -> "expression";
            case IPropertyType.HTML_TYPE -> "html";
            case IPropertyType.RESOURCE_KEY_TYPE -> "resourceKey";
            case IPropertyType.URI_TYPE -> "uri";
            case IPropertyType.DATE_TIME_TYPE -> "dateTime";
            case IPropertyType.XML_TYPE -> "xml";
            case IPropertyType.NAME_TYPE -> "name";
            case IPropertyType.ELEMENT_REF_TYPE -> "elementRef";
            case IPropertyType.STRUCT_TYPE -> "struct";
            case IPropertyType.EXTENDS_TYPE -> "extends";
            case IPropertyType.SCRIPT_TYPE -> "script";
            case IPropertyType.STRUCT_REF_TYPE -> "structRef";
            case IPropertyType.LIST_TYPE -> "list";
            case IPropertyType.MEMBER_KEY_TYPE -> "memberKey";
            case IPropertyType.LOCALE_TYPE -> "locale";
            default -> "string";
        };
    }
}
