package birtstudio;

import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.core.*;
import org.eclipse.birt.report.model.core.DesignElement;
import org.eclipse.birt.report.model.core.Module;
import org.eclipse.birt.report.model.elements.GroupElement;
import org.eclipse.birt.report.model.util.ContentIterator;

import java.util.*;

/** Adds, moves, copies and deletes elements. */
final class ElementPlaces {
    static long addElement(Map<String, Object> body) throws Exception {
        long parentId = ((Number) body.getOrDefault("parentId", currentDesign.getID())).longValue();
        boolean hasExplicitSlot = body.containsKey("slotId") && body.get("slotId") != null;
        int slotId = hasExplicitSlot ? ((Number) body.get("slotId")).intValue() : 0;
        String slotName = body.get("slotName") != null ? String.valueOf(body.get("slotName")).toLowerCase(Locale.ROOT) : null;
        String elemType = String.valueOf(body.getOrDefault("type", "Label"));
        String text = body.get("text") != null ? String.valueOf(body.get("text")) : null;

        DesignElementHandle parent = findElement(parentId);
        ElementFactory factory = currentDesign.getElementFactory();

        SlotHandle targetSlot;
        int defaultRowCols = 2;
        if ("Row".equals(elemType)) {
            if (parent instanceof GridHandle gh) {
                targetSlot = gh.getRows();
                defaultRowCols = Math.max(1, gh.getColumnCount());
            } else if (parent instanceof TableHandle th) {
                defaultRowCols = Math.max(1, th.getColumnCount());
                if ("header".equals(slotName)) targetSlot = th.getHeader();
                else if ("footer".equals(slotName)) targetSlot = th.getFooter();
                else if (hasExplicitSlot) targetSlot = th.getSlot(slotId);
                else targetSlot = th.getDetail();
            } else if (parent instanceof RowHandle rh) {
                targetSlot = rh.getContainerSlotHandle();
                defaultRowCols = Math.max(1, rh.getCells().getCount());
            } else {
                throw new IllegalArgumentException("Select a Grid, Table, or Row to insert a Row.");
            }
        } else if (parent instanceof ReportDesignHandle rdh) {
            targetSlot = rdh.getBody();
        } else if (parent instanceof CellHandle ch) {
            targetSlot = ch.getContent();
        } else if (parent instanceof SimpleMasterPageHandle mph) {
            if ("pagefooter".equals(slotName)) targetSlot = mph.getPageFooter();
            else if ("pageheader".equals(slotName)) targetSlot = mph.getPageHeader();
            else targetSlot = hasExplicitSlot ? mph.getSlot(slotId) : mph.getPageHeader();
        } else if (parent instanceof GridHandle || parent instanceof TableHandle || parent instanceof RowHandle) {
            // Grids/Tables/Rows cannot directly host report items; add into Report Body
            targetSlot = currentDesign.getBody();
        } else if (parent instanceof ListHandle || parent instanceof ListGroupHandle) {
            targetSlot = hasExplicitSlot ? parent.getSlot(slotId) : DataBindings.bandOf(parent, slotName);
        } else {
            targetSlot = parent.getSlot(slotId);
        }

        // One undo for the whole insert: creating the element and setting its first properties (e.g. the
        // type of a page number) must be in the same transaction as the add, or each would be a separate step.
        CommandStack cs = currentDesign.getCommandStack();
        // These two names are the ones the page translates in its undo button
        cs.startTrans(parent instanceof SimpleMasterPageHandle ? "Add to master page" : "Add Element");
        try {
            DesignElementHandle created = newElement(factory, elemType, text, body, defaultRowCols);
            if (parent instanceof SimpleMasterPageHandle && targetSlot.getCount() >= 1) {
                appendToMaster(factory, targetSlot, created);
            } else if (body.get("position") instanceof Number n) {
                targetSlot.add(created, Math.max(0, Math.min(targetSlot.getCount(), n.intValue())));
            } else {
                targetSlot.add(created);
            }
            // Pasted or dropped: a picture that is refused leaves no empty image behind
            if (created instanceof ImageHandle image && body.get("picture") instanceof Map<?, ?> picture) {
                StructureService.showPicture(image, String.valueOf(picture.get("name")), String.valueOf(picture.get("data")));
            }
            cs.commit();
            return created.getID();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    private static DesignElementHandle newElement(ElementFactory factory, String elemType, String text,
            Map<String, Object> body, int defaultRowCols) throws Exception {
        return switch (elemType) {
            case "Label" -> {
                LabelHandle lh = factory.newLabel(null);
                lh.setText(text != null ? text : "New Label");
                yield lh;
            }
            case "Text" -> {
                TextItemHandle th = factory.newTextItem(null);
                th.setContentType("html");
                th.setContent(text != null ? text : "<p>Dynamic text</p>");
                yield th;
            }
            case "Data" -> {
                DataItemHandle dh = factory.newDataItem(null);
                if (text != null) dh.setResultSetColumn(text);
                yield dh;
            }
            case "Image" -> factory.newImage(null);
            case "AutoText" -> {
                AutoTextHandle ath = factory.newAutoText(null);
                ath.setAutoTextType(text != null && !text.isBlank() ? text : "page-number");
                yield ath;
            }
            case "Grid" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : 2;
                int rows = body.get("rows") instanceof Number n ? n.intValue() : 2;
                yield factory.newGridItem(null, cols, rows);
            }
            case "Table" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : 3;
                yield factory.newTableItem(null, cols, 1, 1, 1);
            }
            case "List" -> factory.newList(null);
            case "TextData" -> {
                TextDataHandle td = factory.newTextData(null);
                // As in Eclipse
                td.setContentType(DesignChoiceConstants.TEXT_DATA_CONTENT_TYPE_HTML);
                if (text != null && !text.isBlank()) td.setValueExpr(text);
                yield td;
            }
            case "Row" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : defaultRowCols;
                yield factory.newTableRow(cols);
            }
            default -> throw new IllegalArgumentException("Unsupported element type: " + elemType);
        };
    }

    private static void appendToMaster(ElementFactory factory, SlotHandle targetSlot, DesignElementHandle created) throws Exception {
        // SimpleMasterPage header/footer slots have cardinality 1 in BIRT ROM.
        // If already occupied, append inside an existing Grid's cell or auto-wrap into a 1x2 Grid.
        DesignElementHandle existing = targetSlot.get(0);
        if (existing instanceof GridHandle gh && gh.getRows().getCount() > 0) {
            RowHandle r = (RowHandle) gh.getRows().get(0);
            SlotHandle cells = r.getCells();
            CellHandle targetCell = cells.getCount() > 0
                ? (CellHandle) cells.get(cells.getCount() - 1)
                : null;
            if (targetCell == null) {
                targetCell = factory.newCell();
                cells.add(targetCell);
            }
            sideBySide(targetCell.getContent(), created);
            targetCell.getContent().add(created);
        } else {
            GridHandle wrapper = factory.newGridItem(null, 2, 1);
            RowHandle r = (RowHandle) wrapper.getRows().get(0);
            CellHandle c0 = (CellHandle) r.getCells().get(0);
            CellHandle c1 = (CellHandle) r.getCells().get(1);
            existing.moveTo(c0, CellHandle.CONTENT_SLOT);
            c1.getContent().add(created);
            targetSlot.add(wrapper);
        }
    }

    /** "Page 1" then "3": two page numbers that share a cell stay on one line, as on the canvas. BIRT puts them one below the other. */
    private static void sideBySide(SlotHandle cell, DesignElementHandle created) throws Exception {
        if (!(created instanceof AutoTextHandle) || cell.getCount() == 0 || !(cell.get(cell.getCount() - 1) instanceof AutoTextHandle before)) return;
        for (DesignElementHandle number : List.of(before, created)) {
            if (!number.getPropertyHandle(StyleHandle.DISPLAY_PROP).isLocal()) number.setProperty(StyleHandle.DISPLAY_PROP, DesignChoiceConstants.DISPLAY_INLINE);
        }
        if (!before.getPropertyHandle(StyleHandle.PADDING_RIGHT_PROP).isLocal()) before.setProperty(StyleHandle.PADDING_RIGHT_PROP, "6pt");
    }

    private static SlotHandle resolveTargetSlot(DesignElementHandle targetParent, String slotName, Integer slotId) {
        String sn = slotName != null ? slotName.toLowerCase(Locale.ROOT) : null;
        if (targetParent instanceof ReportDesignHandle rdh) {
            return rdh.getBody();
        }
        if (targetParent instanceof CellHandle ch) {
            return ch.getContent();
        }
        if (targetParent instanceof SimpleMasterPageHandle mph) {
            if ("pagefooter".equals(sn) || (slotId != null && slotId == SimpleMasterPageHandle.PAGE_FOOTER_SLOT)) {
                return mph.getPageFooter();
            }
            return mph.getPageHeader();
        }
        if (targetParent instanceof TableHandle th) {
            if ("header".equals(sn)) return th.getHeader();
            if ("footer".equals(sn)) return th.getFooter();
            if ("detail".equals(sn)) return th.getDetail();
            if (slotId != null) return th.getSlot(slotId);
            return th.getDetail();
        }
        if (targetParent instanceof GridHandle gh) {
            return gh.getRows();
        }
        if (targetParent instanceof ListHandle || targetParent instanceof ListGroupHandle) {
            return slotName == null && slotId != null ? targetParent.getSlot(slotId) : DataBindings.bandOf(targetParent, slotName);
        }
        return targetParent.getSlot(slotId != null ? slotId : 0);
    }

    private static boolean isSameOrDescendant(DesignElementHandle candidate, DesignElementHandle ancestor) {
        DesignElementHandle cur = candidate;
        while (cur != null) {
            if (cur.getID() == ancestor.getID()) return true;
            cur = cur.getContainer();
        }
        return false;
    }

    static void moveElement(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle el = findElement(id);
        SlotHandle sourceSlot = el.getContainerSlotHandle();
        if (sourceSlot == null) throw new IllegalArgumentException("Element cannot be moved: #" + id);
        requireMovable(el);

        long targetParentId = body.get("targetParentId") instanceof Number n
            ? n.longValue() : el.getContainer().getID();
        String slotName = body.get("targetSlotName") != null ? String.valueOf(body.get("targetSlotName")) : null;
        Integer slotId = body.get("targetSlotId") instanceof Number n ? n.intValue() : null;
        DesignElementHandle targetParent = findElement(targetParentId);

        if (isSameOrDescendant(targetParent, el)) {
            throw new IllegalArgumentException("Cannot move an element inside itself or its descendant.");
        }

        SlotHandle targetSlot = resolveTargetSlot(targetParent, slotName, slotId);
        if (targetSlot == null) throw new IllegalArgumentException("Invalid target slot on #" + targetParentId);

        boolean sameSlot = targetParent.getID() == el.getContainer().getID()
            && targetSlot.getSlotID() == sourceSlot.getSlotID();
        int count = targetSlot.getCount();
        int requested = body.get("position") instanceof Number n ? n.intValue() : count;

        if (sameSlot) {
            int curPos = sourceSlot.findPosn(el);
            int dest = requested;
            if (dest > curPos) dest = Math.min(count - 1, dest - 1);
            dest = Math.max(0, Math.min(count - 1, dest));
            if (dest != curPos) {
                if (el instanceof RowHandle) requireNoMerge(targetSlot, Math.max(0, Math.min(count, requested)));
                sourceSlot.shift(el, dest);
            }
        } else {
            int dest = Math.max(0, Math.min(count, requested));
            if (el instanceof RowHandle) requireNoMerge(targetSlot, dest);
            if (el instanceof GroupHandle group) DataBindings.requireUnused(group);
            sourceSlot.move(el, targetParent, targetSlot.getSlotID(), dest);
        }
    }

    static long duplicateElement(long id) throws Exception {
        DesignElementHandle h = findElement(id);
        SlotHandle slot = h.getContainerSlotHandle();
        if (slot == null) throw new IllegalArgumentException("Cannot duplicate root element.");
        requireMovable(h);
        int insertPos = slot.findPosn(h) + 1;
        IDesignElement copy = h.copy();
        giveFreeNames(copy);
        slot.paste(copy, insertPos);
        DesignElementHandle pasted = slot.get(insertPos);
        return pasted != null ? pasted.getID() : id;
    }

    static long pasteElement(long sourceId, Map<String, Object> body) throws Exception {
        DesignElementHandle src = findElement(sourceId);
        requireMovable(src);
        return paste(src.copy(), src instanceof RowHandle, body);
    }

    static long pasteFromOtherReport(Map<String, Object> body) throws Exception {
        Clipboard kept = Clipboard.get(body.get("copyId"));
        kept.requireAll(currentDesign);
        IDesignElement copy = kept.fresh(currentDesign);
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Paste");
        try {
            long id = paste(copy, copy instanceof org.eclipse.birt.report.model.elements.TableRow, body);
            kept.requireColumns(findElement(id));
            cs.commit();
            return id;
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    private static long paste(IDesignElement copy, boolean isRow, Map<String, Object> body) throws Exception {
        long targetParentId = body.get("targetParentId") instanceof Number n
            ? n.longValue() : currentDesign.getID();
        String slotName = body.get("targetSlotName") != null ? String.valueOf(body.get("targetSlotName")) : null;
        Integer slotId = body.get("targetSlotId") instanceof Number n ? n.intValue() : null;
        DesignElementHandle targetParent = findElement(targetParentId);

        // If pasting onto a non-container sibling, paste right after it in its container slot
        SlotHandle targetSlot;
        int insertPos;
        if (targetParent instanceof ReportDesignHandle || targetParent instanceof CellHandle
            || targetParent instanceof SimpleMasterPageHandle) {
            targetSlot = resolveTargetSlot(targetParent, slotName, slotId);
            insertPos = body.get("position") instanceof Number n
                ? Math.max(0, Math.min(targetSlot.getCount(), n.intValue()))
                : targetSlot.getCount();
        } else if (slotName != null && (targetParent instanceof ListHandle || targetParent instanceof ListGroupHandle)) {
            targetSlot = DataBindings.bandOf(targetParent, slotName);
            insertPos = targetSlot.getCount();
        } else if (targetParent.getContainerSlotHandle() != null) {
            targetSlot = targetParent.getContainerSlotHandle();
            insertPos = targetSlot.findPosn(targetParent) + 1;
        } else {
            requireOutsideCrosstab(targetParent);
            targetSlot = currentDesign.getBody();
            insertPos = targetSlot.getCount();
        }

        if (isRow) requireNoMerge(targetSlot, insertPos);
        giveFreeNames(copy);
        targetSlot.paste(copy, insertPos);
        DesignElementHandle pasted = targetSlot.get(insertPos);
        return pasted != null ? pasted.getID() : targetParentId;
    }

    /**
     * BIRT refuses to paste a name that is taken: rename the copy and what it holds, "Logo" to "Logo_1".
     * Group names only need to be free within their table, where bindings refer to them: only a
     * group copied by itself gets a new one.
     */
    private static void giveFreeNames(IDesignElement copy) {
        DesignElement root = (DesignElement) copy;
        Module module = currentDesign.getModule();
        Set<String> taken = new HashSet<>();
        new ContentIterator(module, module).forEachRemaining(element -> {
            String name = element instanceof GroupElement
                ? element.getStringProperty(module, "groupName") : element.getName();
            if (name != null) taken.add(name);
        });
        if (root instanceof GroupElement group) {
            String name = group.getStringProperty(module, "groupName");
            if (name != null && taken.contains(name)) group.setName(freeName(name, taken));
            return;
        }
        List<DesignElement> elements = new ArrayList<>(List.of(root));
        new ContentIterator(module, root).forEachRemaining(elements::add);
        for (DesignElement element : elements) {
            String name = element.getName();
            // getName() is null for groups: a copied table keeps its group names
            if (name == null || name.isEmpty() || taken.add(name)) continue;
            element.setName(freeName(name, taken));
        }
    }

    private static String freeName(String name, Set<String> taken) {
        String base = name.replaceFirst("_\\d+$", "");
        int n = 1;
        while (!taken.add(base + "_" + n)) n++;
        return base + "_" + n;
    }

    /** Cells, rows and columns hold the shape of their table: removing one alone would shift the others. */
    static void deleteElement(DesignElementHandle h) throws Exception {
        if (h instanceof RowHandle row) {
            TableOps.deleteRow(row);
        } else if (h instanceof ColumnHandle) {
            TableOps.executeTableOp(h.getID(), Map.of("op", "deleteColumn"));
        } else if (h instanceof CellHandle cell) {
            CommandStack cs = currentDesign.getCommandStack();
            cs.startTrans("Empty cell");
            try {
                for (DesignElementHandle child : new ArrayList<>(cell.getContent().getContents())) child.drop();
                cs.commit();
            } catch (Throwable t) {
                cs.rollback();
                if (t instanceof Error err) throw err;
                if (t instanceof Exception ex) throw ex;
                throw new RuntimeException(t);
            }
        } else {
            if (h instanceof GroupHandle group) DataBindings.requireUnused(group);
            h.drop();
        }
    }

    /** What a crosstab holds has its place in it: it is not in a slot like the rest. */
    private static void requireOutsideCrosstab(DesignElementHandle h) {
        if (h.getContainerPropertyHandle() != null) {
            throw new IllegalArgumentException("The contents of a crosstab cannot be copied or moved, and nothing can be pasted there.");
        }
    }

    /** Copying or moving a row is fine as long as no merged cell is cut. */
    static void requireMovable(DesignElementHandle h) {
        requireOutsideCrosstab(h);
        if (h instanceof CellHandle || h instanceof ColumnHandle) {
            throw new IllegalArgumentException("A cell or a column cannot be copied or moved alone. Use the table operations.");
        }
        if (h instanceof RowHandle row) {
            TableGrid grid = new TableGrid(row.getContainerSlotHandle());
            int index = grid.indexOf(row);
            if (grid.mergedAcross(index) || grid.mergedAcross(index + 1)) {
                throw new IllegalArgumentException("This row holds a cell merged with another row. Split it first.");
            }
        }
    }

    /** A row put between two others must not cut a cell merged across them. */
    private static void requireNoMerge(SlotHandle slot, int position) {
        if (slot.getElementHandle() instanceof GridHandle || slot.getElementHandle() instanceof TableHandle
            || slot.getElementHandle() instanceof TableGroupHandle) {
            if (new TableGrid(slot).mergedAcross(position)) {
                throw new IllegalArgumentException("A merged cell goes through this place. Split it first.");
            }
        }
    }
}
