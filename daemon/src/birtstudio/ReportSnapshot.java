package birtstudio;

import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.metadata.*;
import org.eclipse.birt.report.model.core.DesignElement;
import org.eclipse.birt.report.model.core.Module;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** The whole report, as the page shows it: its tree, its styles and its XML. */
final class ReportSnapshot {
    /** Defaults that change nothing on screen: left out to keep large reports light. */
    private static final Set<String> NEUTRAL_STYLES = Set.of(
        "textOverline=none", "textTransform=none", "letterSpacing=normal", "wordSpacing=normal",
        "lineHeight=normal", "whiteSpace=normal", "fontVariant=normal", "bidiTextDirection=ltr", "textIndent=0pt"
    );
    private static final List<String> VISUAL_STYLE_PROPS = List.of(
        "backgroundColor", "color", "fontFamily", "fontSize", "fontWeight", "fontStyle",
        "textAlign", "verticalAlign", "textUnderline", "textLineThrough",
        "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
        "marginTop", "marginRight", "marginBottom", "marginLeft",
        "borderTopStyle", "borderTopWidth", "borderTopColor",
        "borderRightStyle", "borderRightWidth", "borderRightColor",
        "borderBottomStyle", "borderBottomWidth", "borderBottomColor",
        "borderLeftStyle", "borderLeftWidth", "borderLeftColor",
        "width", "height", "display",
        "textOverline", "textTransform", "letterSpacing", "wordSpacing", "lineHeight",
        "whiteSpace", "fontVariant", "bidiTextDirection", "textIndent"
    );

    static Map<String, Object> buildReportSnapshot() throws IOException {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", currentPath);
        out.put("fileName", Path.of(currentPath).getFileName().toString());
        out.put("id", currentDesign.getID());
        out.put("title", safeStr(currentDesign.getStringProperty("title")));
        out.put("units", safeStr(currentDesign.getStringProperty("units")));
        CommandStack cs = currentDesign.getCommandStack();
        byte[] xml = serializeDesignBytes();
        out.put("revision", ReportTrust.hash(xml));
        out.put("needsSave", !Arrays.equals(xml, savedXml));
        out.put("trusted", trusted);
        out.put("hadXmlComments", hasComments(new String(OpenReport.fileAtOpen, StandardCharsets.UTF_8)));
        out.put("canUndo", cs.canUndo() || !XML_UNDO.isEmpty());
        out.put("canRedo", cs.canRedo() || canRedoXml());
        out.put("undoLabel", cs.canUndo() ? cs.getUndoLabel() : (!XML_UNDO.isEmpty() ? "Apply XML" : null));
        out.put("redoLabel", cs.canRedo() ? cs.getRedoLabel() : (canRedoXml() ? "Apply XML" : null));
        out.put("masterPages", serializeSlot(currentDesign.getMasterPages()));
        out.put("body", serializeSlot(currentDesign.getBody()));
        out.put("dataSources", serializeSlot(currentDesign.getDataSources()));
        out.put("dataSets", serializeSlot(currentDesign.getDataSets()));
        out.put("cubes", serializeSlot(currentDesign.getCubes()));
        out.put("parameters", serializeParameters(currentDesign.getParameters()));
        out.put("pageVariables", PageVariableService.list(currentDesign));
        out.put("styles", serializeSlot(currentDesign.getStyles()));
        out.put("cssStyles", StyleService.linked(currentDesign));
        String text = new String(xml, StandardCharsets.UTF_8);
        out.put("isAxelor", AxelorRender.isAxelor(text));
        out.put("axelorLogins", AxelorCredentials.find(currentDesign, text));
        out.put("xml", text);
        return out;
    }

    private static final java.util.regex.Pattern COMMENT = java.util.regex.Pattern.compile("<!\\[CDATA\\[.*?\\]\\]>|(<!--)", java.util.regex.Pattern.DOTALL);

    /** BIRT does not keep the comments of a file: the next save loses them. The same text in a script is not one. */
    static boolean hasComments(String xml) {
        for (var found = COMMENT.matcher(xml); found.find();) if (found.group(1) != null) return true;
        return false;
    }

    private static List<Map<String, Object>> serializeSlot(SlotHandle slot) {
        List<Map<String, Object>> list = new ArrayList<>();
        if (slot == null) return list;
        for (DesignElementHandle child : slot.getContents()) {
            list.add(serializeElementNode(child));
        }
        return list;
    }

    /**
     * The parameters, with each group opened: a form cannot fill in a group as if it were one field. Every
     * parameter is listed in order, and a parameter inside a group carries a `group` of {id, name, label, cascading}.
     */
    private static List<Map<String, Object>> serializeParameters(SlotHandle slot) {
        List<Map<String, Object>> list = new ArrayList<>();
        if (slot == null) return list;
        for (DesignElementHandle child : slot.getContents()) {
            if (child instanceof ParameterGroupHandle grp) {
                String label = grp.getDisplayName();
                if (label == null || label.isEmpty()) label = grp.getPromptText();
                if (label == null || label.isEmpty()) label = grp.getName();
                Map<String, Object> group = new LinkedHashMap<>();
                group.put("id", grp.getID());
                group.put("name", grp.getName());
                group.put("label", label);
                group.put("cascading", grp instanceof CascadingParameterGroupHandle);
                for (DesignElementHandle p : grp.getParameters().getContents()) {
                    Map<String, Object> node = serializeElementNode(p);
                    node.put("group", group);
                    list.add(node);
                }
            } else {
                list.add(serializeElementNode(child));
            }
        }
        return list;
    }

    private static Map<String, Object> serializeElementNode(DesignElementHandle h) {
        Map<String, Object> node = new LinkedHashMap<>();
        IElementDefn defn = h.getDefn();
        node.put("id", h.getID());
        node.put("type", defn.getName());
        node.put("displayType", defn.getDisplayName());
        node.put("name", h.getName());
        String displayLabel = readElementLabel(h);
        if (displayLabel != null) node.put("displayLabel", displayLabel);
        node.put("supportsRomName", defn.getNameOption() != MetaDataConstants.NO_NAME);

        // Common display fields for visual canvas & outline
        if (h instanceof LabelHandle lh) {
            node.put("text", lh.getText());
        } else if (h instanceof TextItemHandle th) {
            node.put("text", th.getContent());
            node.put("contentType", th.getContentType());
        } else if (h instanceof TextDataHandle tdh) {
            node.put("text", tdh.getValueExpr());
            node.put("contentType", tdh.getContentType());
        } else if (h instanceof DataItemHandle dh) {
            node.put("resultSetColumn", dh.getResultSetColumn());
        } else if (h instanceof ImageHandle ih) {
            node.put("imageName", ih.getImageName());
            node.put("uri", ih.getURI());
            node.put("source", ih.getSource());
            String src = ih.getSource();
            boolean hasPreview = "embed".equalsIgnoreCase(src)
                || "file".equalsIgnoreCase(src)
                || ("url".equalsIgnoreCase(src) && ih.getURI() != null && ih.getURI().startsWith("http"));
            node.put("hasPreviewImage", hasPreview);
            node.put("width", safeStr(ih.getStringProperty("width")));
            node.put("height", safeStr(ih.getStringProperty("height")));
        } else if (h instanceof AutoTextHandle ath) {
            node.put("autoTextType", ath.getAutoTextType());
        } else if (h instanceof CellHandle ch) {
            node.put("colSpan", ch.getColumnSpan());
            node.put("rowSpan", ch.getRowSpan());
            node.put("column", ch.getColumn());
        } else if (h instanceof ColumnHandle colh) {
            node.put("width", safeStr(colh.getStringProperty("width")));
            node.put("repeat", colh.getRepeatCount());
        } else if (h instanceof RowHandle rh) {
            node.put("height", safeStr(rh.getStringProperty("height")));
        } else if (h instanceof ScalarParameterHandle sph) {
            node.put("dataType", sph.getDataType());
            node.put("promptText", sph.getPromptText());
            node.put("defaultValue", sph.getDefaultValue());
            node.put("isRequired", sph.isRequired());
            node.put("choices", DataService.choicesOf(sph));
            node.putAll(ParameterList.describe(sph));
            if (sph.isConcealValue()) node.put("concealed", true);
        } else if (h instanceof OdaDataSourceHandle odsrc) {
            String extId = odsrc.getExtensionID();
            node.put("extensionId", extId != null ? extId : "");
            node.put("odaDriverClass", DataService.safePropStr(odsrc, "odaDriverClass"));
            node.put("odaURL", DataService.redactAddress(DataService.safePropStr(odsrc, "odaURL")));
            node.put("odaUser", DataService.safePropStr(odsrc, "odaUser"));
            node.put("hasPropertyBindings", DataService.hasPropertyBindings(odsrc));
        } else if (h instanceof ScriptDataSourceHandle sdsrc) {
            node.put("extensionId", "script");
            node.put("hasPropertyBindings", DataService.hasPropertyBindings(sdsrc));
        } else if (h instanceof DataSetHandle dsh) {
            node.put("dataSource", dsh.getDataSourceName());
            if (dsh instanceof OdaDataSetHandle odsh) {
                node.put("queryText", odsh.getQueryText());
                String extId = odsh.getExtensionID();
                node.put("extensionId", extId != null ? extId : "");
            } else if (dsh instanceof ScriptDataSetHandle) {
                node.put("extensionId", "script");
            }
            node.put("columns", DataService.extractDataSetColumns(dsh));
            node.put("computedColumns", DatasetRules.computedColumns(dsh));
            node.put("filters", DatasetRules.filters(dsh));
            node.put("inputCount", ParameterService.count(dsh));
            node.put("missingInputs", ParameterService.missing(dsh));
            node.put("inputParameters", ParameterService.parametersOf(dsh));
            String beforeOpen = dsh.getBeforeOpen();
            node.put("hasBeforeOpenScript", beforeOpen != null && !beforeOpen.isBlank());
            boolean hasScript = false;
            for (IElementPropertyDefn event : dsh.getDefn().getMethods()) {
                String code = dsh.getStringProperty(event.getName());
                hasScript |= code != null && !code.isBlank();
            }
            node.put("hasScript", hasScript);
            node.put("hasDdlStatements", DataSqlGuard.hasDdlStatements(dsh));
        } else if (h instanceof ListingHandle tbl) {
            DataService.serializeTableMetadata(tbl, node);
        } else if (h instanceof SimpleMasterPageHandle mph) {
            node.put("pageType", mph.getPageType());
            node.put("orientation", mph.getOrientation());
            node.put("topMargin", safeStr(mph.getStringProperty("topMargin")));
            node.put("bottomMargin", safeStr(mph.getStringProperty("bottomMargin")));
            node.put("leftMargin", safeStr(mph.getStringProperty("leftMargin")));
            node.put("rightMargin", safeStr(mph.getStringProperty("rightMargin")));
        } else if (h instanceof ExtendedItemHandle eih) {
            node.put("extensionName", eih.getExtensionName());
        }

        String dataSet = safeStr(h.getStringProperty("dataSet"));
        if (dataSet != null && !dataSet.isEmpty()) node.put("dataSet", dataSet);
        String styleName = safeStr(h.getStringProperty("style"));
        if (styleName != null && !styleName.isEmpty()) node.put("styleName", styleName);

        String visibility = summarizeVisibility(h);
        if (visibility != null) {
            node.put("hasVisibility", true);
            node.put("visibilitySummary", visibility);
        }
        if ("none".equals(h.getStringProperty("display"))
            || (visibility != null && visibility.lines().anyMatch(ALWAYS_HIDDEN_RULE))) {
            node.put("hidden", true);
        }
        String bindingHint = readLiteralParamBinding(h);
        if (bindingHint != null) node.put("bindingHint", bindingHint);

        // Computed visual styles for WYSIWYG rendering
        Map<String, String> css = new LinkedHashMap<>();
        for (String p : VISUAL_STYLE_PROPS) {
            try {
                PropertyHandle ph = h.getPropertyHandle(p);
                if (ph != null) {
                    String val = ph.getStringValue();
                    if (val != null && !val.isEmpty() && !NEUTRAL_STYLES.contains(p + "=" + val)) {
                        css.put(p, val);
                    }
                }
            } catch (Exception ignored) {}
        }
        if (!css.isEmpty()) node.put("style", css);

        // Slots (Header, Detail, Footer, Groups, Columns, Rows, Content, PageHeader, PageFooter...)
        List<Map<String, Object>> slots = new ArrayList<>();
        int slotCount = defn.getSlotCount();
        for (int i = 0; i < slotCount; i++) {
            SlotHandle sh = h.getSlot(i);
            if (sh == null) continue;
            ISlotDefn sd = sh.getDefn();
            Map<String, Object> sMap = new LinkedHashMap<>();
            sMap.put("slotId", i);
            sMap.put("name", sd.getName());
            sMap.put("displayName", sd.getDisplayName());
            sMap.put("children", serializeSlot(sh));
            slots.add(sMap);
        }
        if (h instanceof ExtendedItemHandle) {
            List<Map<String, Object>> inside = new ArrayList<>();
            addContents(h.getElement(), inside);
            if (!inside.isEmpty()) slots.add(Map.of("slotId", -1, "name", "crosstab", "displayName", "Crosstab", "children", inside));
        }
        if (!slots.isEmpty()) node.put("slots", slots);

        return node;
    }

    /** The texts and values of a crosstab, without its own parts: views, levels, cells. */
    private static void addContents(DesignElement owner, List<Map<String, Object>> out) {
        Module module = currentDesign.getModule();
        for (Iterator<DesignElement> it = new org.eclipse.birt.report.model.util.LevelContentIterator(module, owner, 1); it.hasNext();) {
            DesignElement child = it.next();
            if (child instanceof org.eclipse.birt.report.model.elements.ExtendedItem) {
                addContents(child, out);
            } else {
                Map<String, Object> node = serializeElementNode(child.getHandle(module));
                node.put("fixed", true);
                out.add(node);
            }
        }
    }

    private static final java.util.function.Predicate<String> ALWAYS_HIDDEN_RULE =
        java.util.regex.Pattern.compile("all: true\\s*;?").asMatchPredicate();

    /** One "format: hide expression" line per visibility rule, or null when the element is always shown. */
    private static String summarizeVisibility(DesignElementHandle h) {
        PropertyHandle ph = h.getPropertyHandle("visibility");
        if (ph == null) return null;
        List<String> rules = new ArrayList<>();
        for (Iterator<?> it = ph.iterator(); it.hasNext();) {
            if (it.next() instanceof HideRuleHandle rule) {
                String expr = rule.getExpression();
                // BIRT ignores a rule that has no expression
                if (expr != null && !expr.isBlank()) rules.add(rule.getFormat() + ": " + expr.strip());
            }
        }
        return rules.isEmpty() ? null : String.join("\n", rules);
    }

    private static final java.util.regex.Pattern STRING_LITERAL =
        java.util.regex.Pattern.compile("^\\s*(['\"])([^'\"]+)\\1\\s*;?\\s*$");

    /** The value of a parameter binding that is a plain string, e.g. the Axelor key 'Invoice.productCode'. */
    private static String readLiteralParamBinding(DesignElementHandle h) {
        if (!(h instanceof ReportItemHandle item)) return null;
        for (Iterator<?> it = item.paramBindingsIterator(); it.hasNext();) {
            if (it.next() instanceof ParamBindingHandle pb && pb.getExpression() != null) {
                java.util.regex.Matcher m = STRING_LITERAL.matcher(pb.getExpression());
                if (m.matches()) return m.group(2);
            }
        }
        return null;
    }

    static String readElementLabel(DesignElementHandle h) {
        if (h.getName() != null && !h.getName().isEmpty()) return h.getName();
        if (h.getPropertyDefn("groupName") != null) {
            String gn = safeStr(h.getStringProperty("groupName"));
            if (gn != null && !gn.isEmpty()) return gn;
        }
        if (h.getPropertyDefn("bookmarkDisplayName") != null) {
            String bd = safeStr(h.getStringProperty("bookmarkDisplayName"));
            if (bd != null && !bd.isEmpty()) return bd;
        }
        if (currentDesign != null) {
            String key = "birtStudio_label_" + h.getID();
            PropertyHandle cv = currentDesign.getPropertyHandle(ModuleHandle.CONFIG_VARS_PROP);
            if (cv != null) {
                Iterator<?> it = cv.iterator();
                while (it != null && it.hasNext()) {
                    if (it.next() instanceof ConfigVariableHandle cvh && key.equals(cvh.getName())) {
                        return cvh.getValue();
                    }
                }
            }
        }
        return null;
    }

    private static String safeStr(String s) {
        return s;
    }
}
