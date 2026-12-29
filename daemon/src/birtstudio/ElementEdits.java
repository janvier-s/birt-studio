package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.TOC;
import org.eclipse.birt.report.model.api.command.NameException;
import org.eclipse.birt.report.model.api.elements.structures.*;
import org.eclipse.birt.report.model.api.metadata.*;

import java.util.*;

/** Changes to the names, properties and lists of elements. */
final class ElementEdits {
    static int renameElementsBatch(Map<String, Object> body) throws Exception {
        Object itemsObj = body.get("items");
        if (!(itemsObj instanceof List<?> items) || items.isEmpty()) {
            return 0;
        }
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Batch rename (" + items.size() + ")");
        int count = 0;
        try {
            for (Object obj : items) {
                if (!(obj instanceof Map<?, ?> m)) continue;
                Object idVal = m.get("id");
                if (idVal == null) continue;
                long id = idVal instanceof Number n ? n.longValue() : parseId(String.valueOf(idVal));
                String newName = m.get("name") != null ? String.valueOf(m.get("name")).trim() : "";
                DesignElementHandle h = findElement(id);
                if (h instanceof ParameterHandle param && !newName.isEmpty()) References.renameParameter(param, newName, false);
                else renameElement(h, newName);
                count++;
            }
            cs.commit();
            return count;
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** One transaction: a name and a stored label can both change. */
    static void renameElement(DesignElementHandle h, String newName) throws Exception {
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Rename");
        try {
            applyName(h, newName);
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    private static void applyName(DesignElementHandle h, String newName) throws Exception {
        IElementDefn defn = h.getDefn();
        boolean clear = newName == null || newName.isEmpty();
        if (h instanceof GroupHandle group) {
            if (clear) {
                DataBindings.requireUnused(group);
                group.clearProperty("groupName");
            } else {
                DataBindings.renameGroup(group, newName);
            }
            return;
        }
        String old = h.getName();
        if (defn.getNameOption() != MetaDataConstants.NO_NAME) {
            if (Renames.concerns(h) && !clear) {
                Renames.rename(h, newName);
                return;
            }
            try {
                h.setName(clear ? null : newName);
                // Without a name, the label stored below would show again
                if (!clear) {
                    // BIRT does not follow a data set or page model name written in plain text
                    References.followRename(currentDesign, h, old, newName);
                    return;
                }
            } catch (NameException e) {
                // Rows, cells and columns take no name: keep a label instead. A label would not show on a named element.
                if (h.getName() != null && !h.getName().isEmpty()) throw e;
                // Any other reason, such as a name already used, is about the name
                if (!NameException.DESIGN_EXCEPTION_NAME_FORBIDDEN.equals(e.getErrorCode())) throw e;
            }
        }
        if (h.getPropertyDefn("bookmarkDisplayName") != null) {
            if (clear) h.clearProperty("bookmarkDisplayName");
            else h.setProperty("bookmarkDisplayName", newName);
        } else {
            // Fallback for Column or elements with no ROM label property: store in standard BIRT <config-vars>
            String key = "birtStudio_label_" + h.getID();
            PropertyHandle cv = currentDesign.getPropertyHandle(ModuleHandle.CONFIG_VARS_PROP);
            int existingIdx = -1;
            int idx = 0;
            Iterator<?> it = cv.iterator();
            while (it != null && it.hasNext()) {
                if (it.next() instanceof ConfigVariableHandle cvh && key.equals(cvh.getName())) {
                    existingIdx = idx;
                    break;
                }
                idx++;
            }
            if (clear) {
                if (existingIdx >= 0) cv.removeItem(existingIdx);
            } else if (existingIdx >= 0) {
                ConfigVariableHandle cvh = (ConfigVariableHandle) cv.getAt(existingIdx);
                cvh.setValue(newName);
            } else {
                ConfigVariable var = StructureFactory.createConfigVar();
                var.setName(key);
                var.setValue(newName);
                cv.addItem(var);
            }
        }
    }

    static void setSmartProperty(DesignElementHandle h, String propName, Object value) throws Exception {
        ExpressionService.Place expression = ExpressionService.find(h, propName);
        if (expression != null) {
            ExpressionService.write(expression, value);
            return;
        }
        if ((ExpressionService.TOC_ENTRY + "." + TOC.TOC_EXPRESSION).equals(propName)) {
            ExpressionService.addToc(h, value);
            return;
        }
        if (value instanceof Map<?, ?> edit && edit.containsKey("was")) {
            ExpressionService.requireUnchanged(edit, h.getStringProperty(propName));
            value = edit.get("value");
        }
        IElementPropertyDefn pd = h.getPropertyDefn(propName);
        if ("style".equals(propName) && !isBlank(value)) StyleService.requireStyle(h, value);
        if (h instanceof GroupHandle group && "groupName".equals(propName)) {
            // BIRT takes a name made of spaces as no name
            if (value == null || String.valueOf(value).isBlank()) {
                DataBindings.requireUnused(group);
                group.clearProperty(propName);
            } else {
                DataBindings.renameGroup(group, String.valueOf(value));
            }
            return;
        }
        if (value == null || (value instanceof String s && s.isEmpty())) {
            h.clearProperty(propName);
            return;
        }
        if (pd != null) {
            int tc = pd.getTypeCode();
            if (tc == IPropertyType.BOOLEAN_TYPE) {
                if (value instanceof Boolean b) {
                    h.setProperty(propName, b);
                } else {
                    h.setProperty(propName, Boolean.parseBoolean(String.valueOf(value)));
                }
                return;
            }
            if (tc == IPropertyType.INTEGER_TYPE) {
                if (value instanceof Number n) {
                    h.setProperty(propName, n.intValue());
                } else {
                    String text = String.valueOf(value).trim();
                    // Keywords such as "inherit" are left to BIRT
                    h.setProperty(propName, text.matches("-?\\d+") ? Integer.valueOf(text) : (Object) text);
                }
                return;
            }
            // Several names, such as the resource files: shown joined by ";", and written one by one
            if (tc == IPropertyType.LIST_TYPE && value instanceof String s) {
                h.setProperty(propName, java.util.Arrays.stream(s.split(";")).map(String::trim).filter(x -> !x.isEmpty()).toList());
                return;
            }
        }
        h.setProperty(propName, value);
    }

    /** The dimensions of a crosstab and the like are elements, not a value: writing text over them deletes them. */
    static void requireNoContents(DesignElementHandle h, String propName) {
        IElementPropertyDefn pd = h.getPropertyDefn(propName);
        if (pd != null && ElementInspector.holdsElements(pd)) throw new IllegalArgumentException("This property holds other elements and cannot be written: " + propName);
    }

    /**
     * Several properties in one transaction: one undo step, or no change at all if one is refused.
     * A change with an "id" goes to that element instead of the one of the address.
     */
    static void changeProperties(DesignElementHandle h, Object changes) throws Exception {
        if (!(changes instanceof List<?> list) || list.isEmpty()) {
            throw new IllegalArgumentException("No changes given");
        }
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Format");
        try {
            for (Object entry : list) {
                if (!(entry instanceof Map<?, ?> change) || !(change.get("name") instanceof String name)) {
                    throw new IllegalArgumentException("Each change needs a property name");
                }
                DesignElementHandle target = change.get("id") instanceof Number n ? findElement(n.longValue()) : h;
                if (target.getPropertyDefn(name) == null) {
                    throw new IllegalArgumentException("Unknown property: " + name);
                }
                requireNoContents(target, name);
                if (Boolean.TRUE.equals(change.get("clear"))) {
                    if (target instanceof GroupHandle group && "groupName".equals(name)) DataBindings.requireUnused(group);
                    target.clearProperty(name);
                } else if (target instanceof ParameterHandle param && "name".equals(name)) {
                    References.renameParameter(param, String.valueOf(change.get("value")), false);
                } else if ("name".equals(name) && !isBlank(change.get("value")) && Renames.concerns(target)) {
                    Renames.rename(target, String.valueOf(change.get("value")).trim());
                } else {
                    setSmartProperty(target, name, change.get("value"));
                }
            }
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    @SuppressWarnings("unchecked")
    /** One transaction, so that a single undo reverts the entry with all its fields. */
    static void mutateStructureList(long id, Map<String, Object> body) throws Exception {
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Edit " + body.get("name"));
        try {
            applyStructureChange(id, body);
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    private static void applyStructureChange(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle h = findElement(id);
        String propName = String.valueOf(body.get("name"));
        String action = String.valueOf(body.getOrDefault("action", "add"));
        // The pictures are kept by the report: added to an image, this one also shows it
        if (h instanceof ImageHandle image && ModuleHandle.IMAGES_PROP.equals(propName) && "add".equals(action) && body.get("item") instanceof Map<?, ?> item) {
            StructureService.showPicture(image, String.valueOf(item.get("name")), String.valueOf(item.get("data")));
            return;
        }
        // Written on an item that uses the bindings of another, the change would be lost: BIRT reads those of the other
        if ("update".equals(action) && "boundDataColumns".equals(propName) && h instanceof ReportItemHandle item) h = ExpressionService.bindingsOwner(item);
        PropertyHandle ph = h.getPropertyHandle(propName);
        if (ph == null) throw new IllegalArgumentException("Unknown property: " + propName);

        if ("remove".equals(action)) {
            int idx = ((Number) body.get("index")).intValue();
            String removedComputed = "computedColumns".equals(propName) && h instanceof DataSetHandle
                && StructureService.at(ph, idx) instanceof ComputedColumnHandle c ? c.getName() : null;
            StructureService.remove(h, ph, idx);
            if (removedComputed != null) DatasetRules.forget((DataSetHandle) h, removedComputed, null);
            return;
        }
        Map<String, Object> fields = body.get("item") instanceof Map<?, ?> m
            ? (Map<String, Object>) m : Collections.emptyMap();

        if ("add".equals(action)) {
            StructureService.add(h, ph, fields);
        } else if ("update".equals(action)) {
            int idx = ((Number) body.get("index")).intValue();
            StructureHandle sh = StructureService.at(ph, idx);
            if (sh == null) throw new ExpressionService.Conflict("CHANGED", "Invalid structure index: " + idx);
            // Renaming a binding: the data items that read it by resultSetColumn must follow it
            String oldBinding = "boundDataColumns".equals(propName) && fields.containsKey("name") && sh.getMember("name") != null
                ? sh.getMember("name").getStringValue() : null;
            String newBinding = oldBinding == null || fields.get("name") == null ? "" : String.valueOf(fields.get("name")).trim();
            if (oldBinding != null && !newBinding.isEmpty() && h instanceof ReportItemHandle owner) {
                if (Boolean.TRUE.equals(body.get("ask"))) Renames.askBinding(owner, oldBinding, newBinding);
                // While it has its old name: that is how the places that read it are found
                Renames.renameBinding(owner, oldBinding, newBinding);
                fields = new LinkedHashMap<>(fields);
                fields.remove("name");
            }
            // Renaming a data set computed column: dataSetRow[...] and row[...] references must follow it
            String oldComputed = "computedColumns".equals(propName) && h instanceof DataSetHandle
                && fields.containsKey("name") && sh.getMember("name") != null
                ? sh.getMember("name").getStringValue() : null;
            String newComputed = oldComputed == null || fields.get("name") == null ? "" : String.valueOf(fields.get("name")).trim();
            if (oldComputed != null && !newComputed.isEmpty() && !newComputed.equals(oldComputed)) {
                DataSetHandle ds = (DataSetHandle) h;
                DatasetRules.nameOf(ds, newComputed, oldComputed);
                Renames.followColumn(ds, oldComputed, newComputed);
                sh.getMember("name").setValue(newComputed);
                DatasetRules.forget(ds, oldComputed, newComputed);
                fields = new LinkedHashMap<>(fields);
                fields.remove("name");
            }
            if (sh instanceof ComputedColumnHandle column) fields = Calculations.setOptions(column, fields);
            // The last value of a list first: clearing one moves the next ones
            List<Map.Entry<String, Object>> edits = new ArrayList<>(fields.entrySet());
            edits.sort(Comparator.comparingInt(e -> -positionIn(e.getKey())));
            for (Map.Entry<String, Object> e : edits) {
                ExpressionService.Place expression = ExpressionService.find(sh, e.getKey());
                MemberHandle mh = sh.getMember(e.getKey());
                if (expression != null) ExpressionService.write(expression, StructureService.linkValue(sh.getStructure(), e.getKey(), e.getValue()));
                else if (mh != null) mh.setValue(isBlank(e.getValue()) ? null : StructureService.stored(sh.getStructure(), e.getKey(), e.getValue()));
            }
            if (sh instanceof ComputedColumnHandle column) Calculations.settle(column);
        }
    }

    /** 2 for "value1.2" */
    private static int positionIn(String field) {
        String last = field.substring(field.lastIndexOf('.') + 1);
        return last.matches("\\d+") ? Integer.parseInt(last) : -1;
    }

    static boolean isBlank(Object value) {
        return value == null || String.valueOf(value).isEmpty();
    }
}
