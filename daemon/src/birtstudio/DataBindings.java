package birtstudio;

import static birtstudio.DataService.*;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.*;

import java.util.*;

final class DataBindings {
    record BindResult(String bindingName, Long dataItemId, Long headerLabelId) {}

    static BindResult bindTableColumn(ReportDesignHandle design, long id, Map<String, Object> body) throws Exception {
        Long targetCellId = parseOptionalLong(body.get("targetCellId"));
        Long targetParentId = parseOptionalLong(body.get("targetParentId"));
        ListingHandle table = findEnclosingTable(design, id, targetCellId);

        String columnName = str(body.get("columnName"), "").trim();
        String bindingName = str(body.get("bindingName"), "").trim();
        if (bindingName.isBlank()) bindingName = columnName;
        if (bindingName.isBlank()) {
            throw new IllegalArgumentException("columnName or bindingName is required.");
        }

        String displayName = str(body.get("displayName"), null);
        if (displayName != null && displayName.isBlank()) displayName = null;
        String dataType = str(body.get("dataType"), null);
        if (dataType != null && !dataType.isBlank()) {
            dataType = normalizeDataType(dataType);
        } else {
            dataType = null;
        }
        String expression = str(body.get("expression"), null);
        boolean dropped = expression == null || expression.isBlank();
        if (dropped) {
            String refCol = !columnName.isBlank() ? columnName : bindingName;
            expression = "dataSetRow[\"" + escapeJsString(refCol) + "\"]";
        }
        String aggregateFunction = str(body.get("aggregateFunction"), null);
        if (aggregateFunction != null && aggregateFunction.isBlank()) aggregateFunction = null;
        // The usual name of the average, which BIRT does not know
        if ("AVG".equalsIgnoreCase(aggregateFunction)) aggregateFunction = "AVE";
        String aggregateOn = str(body.get("aggregateOn"), null);
        if (aggregateOn != null && aggregateOn.isBlank()) aggregateOn = null;
        String filterExpr = str(body.get("filterExpr"), null);
        if (filterExpr != null && filterExpr.isBlank()) filterExpr = null;
        String dataSetName = str(body.get("dataSetName"), null);
        if (dataSetName != null && dataSetName.isBlank()) dataSetName = null;

        boolean createHeaderLabel = body.containsKey("createHeaderLabel") && body.get("createHeaderLabel") != null
            ? Boolean.TRUE.equals(body.get("createHeaderLabel"))
            : (targetCellId != null);

        ElementFactory factory = design.getElementFactory();
        CommandStack cs = design.getCommandStack();
        cs.startTrans("Bind column " + bindingName);
        try {
            if (dataSetName != null && table.getDataSet() == null) {
                DataSetHandle dsh = design.findDataSet(dataSetName);
                if (dsh != null) {
                    table.setDataSet(dsh);
                } else {
                    table.setProperty("dataSet", dataSetName);
                }
            }

            ComputedColumnHandle existing = table.findColumnBinding(bindingName);
            // A column dropped on the table must not change a binding of the same name that computes something else
            if (dropped && aggregateFunction == null) {
                String base = bindingName;
                for (int n = 1; existing != null && !isPlain(existing, expression); n++) {
                    bindingName = base + "_" + n;
                    existing = table.findColumnBinding(bindingName);
                }
            }
            if (dropped && existing != null && aggregateFunction == null) {
                // Already there: use it as it is
            } else if (existing != null) {
                ExpressionService.Place aggregated = ExpressionService.find(existing, "arguments.Expression");
                ExpressionService.write(aggregated != null ? aggregated : ExpressionService.find(existing, "expression"), expression);
                if (dataType != null) existing.setDataType(dataType);
                if (displayName != null) existing.setDisplayName(displayName);
                if (aggregateFunction != null) existing.setAggregateFunction(aggregateFunction);
                if (aggregateOn != null) existing.setAggregateOn(aggregateOn);
                if (filterExpr != null) ExpressionService.write(ExpressionService.find(existing, "filterExpr"), filterExpr);
            } else {
                ComputedColumn cc = StructureFactory.createComputedColumn();
                cc.setName(bindingName);
                cc.setExpression(expression);
                if (dataType != null) cc.setDataType(dataType);
                if (displayName != null) cc.setDisplayName(displayName);
                if (aggregateFunction != null) cc.setAggregateFunction(aggregateFunction);
                if (aggregateOn != null) cc.setAggregateOn(aggregateOn);
                if (filterExpr != null) cc.setFilterExpression(filterExpr);
                // Forced: BIRT would otherwise keep only a binding of another name that computes the same, and the cell would stay empty
                table.addColumnBinding(cc, true);
            }
            Calculations.setOptions(table.findColumnBinding(bindingName), body);
            Calculations.settle(table.findColumnBinding(bindingName));

            Long dataItemId = null;
            Long headerLabelId = null;

            // Asked to show the column without saying where: the first empty cell of the repeated rows
            // A running total changes on each row: it goes there too
            boolean onEachRow = aggregateFunction == null || Calculations.onEachRow(aggregateFunction);
            if (targetCellId == null && !onEachRow && Boolean.TRUE.equals(body.get("showTotal"))) {
                Long[] placed = placeTotal(table, bindingName, columnName, aggregateOn, str(body.get("totalLabel"), ""));
                dataItemId = placed[0];
                headerLabelId = placed[1];
            }
            if (targetCellId == null && targetParentId == null && createHeaderLabel && onEachRow && table instanceof ListHandle) {
                targetParentId = table.getID();
            }
            if (targetParentId != null) {
                SlotHandle band = bandOf(design.getElementByID(targetParentId), str(body.get("targetSlotName"), "detail"));
                DataItemHandle dataItem = factory.newDataItem(null);
                dataItem.setResultSetColumn(bindingName);
                band.add(dataItem);
                dataItemId = dataItem.getID();
            } else if (targetCellId == null && createHeaderLabel && onEachRow) {
                targetCellId = new TableGrid(table.getDetail()).spots.stream()
                    .filter(s -> s.cell().getContent().getCount() == 0)
                    .min(Comparator.comparingInt(TableGrid.Spot::row).thenComparingInt(TableGrid.Spot::col))
                    .map(s -> s.cell().getID()).orElse(null);
            }

            if (targetCellId != null) {
                DesignElementHandle cellObj = design.getElementByID(targetCellId);
                if (!(cellObj instanceof CellHandle targetCell)) {
                    throw new IllegalArgumentException("targetCellId #" + targetCellId + " is not a Cell.");
                }
                DataItemHandle dataItem = factory.newDataItem(null);
                dataItem.setResultSetColumn(bindingName);
                targetCell.getContent().add(dataItem);
                dataItemId = dataItem.getID();

                if (createHeaderLabel
                    && targetCell.getContainer() instanceof RowHandle detailRow
                    && detailRow.getContainer() != null
                    && detailRow.getContainer().getID() == table.getID()
                    && detailRow.getContainerSlotHandle() != null
                    && detailRow.getContainerSlotHandle().getSlotID() == TableHandle.DETAIL_SLOT
                    && table.getHeader() != null
                    && table.getHeader().getCount() > 0) {
                    TableGrid.Spot header = new TableGrid(table.getHeader()).at(0, TableGrid.around(targetCell).of(targetCell).col());
                    if (header != null) {
                        CellHandle headerCell = header.cell();
                        if (headerCell.getContent().getCount() == 0) {
                            LabelHandle lbl = factory.newLabel(null);
                            String labelText = displayName != null
                                ? displayName
                                : (!columnName.isBlank() ? columnName : bindingName);
                            lbl.setText(labelText);
                            headerCell.getContent().add(lbl);
                            headerLabelId = lbl.getID();
                        }
                    }
                }
            }

            cs.commit();
            return new BindResult(bindingName, dataItemId, headerLabelId);
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    /**
     * Shows a total in the last row of the table, or of its group, under the column it adds up, with its text on the
     * left. A row is added when the last one has no room. Gives the new item, then the label if any.
     */
    private static Long[] placeTotal(ListingHandle table, String binding, String column, String group, String text) throws Exception {
        SlotHandle section = table.getFooter();
        if (group != null) {
            section = null;
            for (DesignElementHandle h : table.getGroups().getContents()) {
                if (h instanceof GroupHandle g && group.equals(g.getName())) section = g.getFooter();
            }
            if (section == null) throw new IllegalArgumentException("This table has no group named " + group + ".");
        }
        ElementFactory factory = table.getModuleHandle().getElementFactory();
        if (table instanceof ListHandle) return placeInBand(section, binding, text);
        int width = Math.max(1, ((TableHandle) table).getColumnCount());
        int col = column.isBlank() ? 0 : Math.min(shownAt(table, column, width - 1), width - 1);
        boolean labelled = !text.isBlank();

        TableGrid grid = new TableGrid(section);
        int row = grid.rows.size() - 1;
        if (row < 0 || !isFree(grid, row, col) || (labelled && col > 0 && !isFree(grid, row, col - 1))) {
            section.add(factory.newTableRow(width));
            grid = new TableGrid(section);
            row = grid.rows.size() - 1;
        }
        CellHandle cell = grid.at(row, col).cell();
        LabelHandle label = null;
        if (labelled) {
            label = factory.newLabel(null);
            label.setText(text.strip());
            (col > 0 ? grid.at(row, col - 1).cell() : cell).getContent().add(label);
        }
        DataItemHandle item = factory.newDataItem(null);
        item.setResultSetColumn(binding);
        cell.getContent().add(item);
        return new Long[] {item.getID(), label == null ? null : label.getID()};
    }

    /** A list has no cells: the text and the total follow each other on one line. */
    private static Long[] placeInBand(SlotHandle band, String binding, String text) throws Exception {
        ElementFactory factory = band.getElementHandle().getModuleHandle().getElementFactory();
        LabelHandle label = null;
        if (!text.isBlank()) {
            label = factory.newLabel(null);
            label.setText(text.strip() + " ");
            label.setProperty("display", "inline");
            band.add(label);
        }
        DataItemHandle item = factory.newDataItem(null);
        item.setResultSetColumn(binding);
        if (label != null) item.setProperty("display", "inline");
        band.add(item);
        return new Long[] {item.getID(), label == null ? null : label.getID()};
    }

    /** The header, the repeated part or the footer of a list or of one of its groups. */
    static SlotHandle bandOf(DesignElementHandle owner, String name) {
        String band = name == null || name.isBlank() ? "detail" : name.toLowerCase(Locale.ROOT);
        if (owner instanceof ListHandle list) {
            switch (band) {
                case "header": return list.getHeader();
                case "footer": return list.getFooter();
                case "detail": return list.getDetail();
                default: break;
            }
        } else if (owner instanceof ListGroupHandle group) {
            if ("footer".equals(band)) return group.getFooter();
            if ("header".equals(band) || "detail".equals(band)) return group.getHeader();
        }
        throw new IllegalArgumentException("Not a part of a list: " + name);
    }

    private static boolean isFree(TableGrid grid, int row, int col) {
        TableGrid.Spot spot = grid.at(row, col);
        return spot != null && spot.row() == row && spot.cell().getContent().getCount() == 0;
    }

    /** The place, from 0, where the repeated rows show a column of the data set. */
    private static int shownAt(ListingHandle table, String column, int otherwise) {
        String formula = "dataSetRow[\"" + escapeJsString(column) + "\"]";
        for (TableGrid.Spot spot : new TableGrid(table.getDetail()).spots) {
            for (DesignElementHandle h : spot.cell().getContent().getContents()) {
                if (!(h instanceof DataItemHandle item) || item.getResultSetColumn() == null) continue;
                ComputedColumnHandle shown = table.findColumnBinding(item.getResultSetColumn());
                if (shown != null && isPlain(shown, formula)) return spot.col();
            }
        }
        return otherwise;
    }

    private static boolean isPlain(ComputedColumnHandle binding, String expression) {
        return binding.getAggregateFunction() == null && expression.equals(binding.getExpression());
    }

    /** Totals name the group they are computed on: BIRT refuses the whole table when that group is gone. */
    static void renameGroup(GroupHandle group, String name) throws Exception {
        String old = group.getName();
        CommandStack cs = group.getModuleHandle().getCommandStack();
        cs.startTrans("Rename group");
        try {
            group.setName(name);
            if (old != null && !old.equals(name)) {
                for (DesignElementHandle h : inScope(group.getContainer(), old)) renameInTotals(h, old, name);
            }
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static void renameInTotals(DesignElementHandle h, String old, String name) throws Exception {
        if (h instanceof ReportItemHandle item) {
            for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
                if (it.next() instanceof ComputedColumnHandle c && c.getAggregateOnList().contains(old)) {
                    List<Object> groups = new ArrayList<>(c.getAggregateOnList());
                    groups.replaceAll(g -> old.equals(g) ? name : g);
                    c.clearAggregateOnList();
                    for (Object g : groups) c.addAggregateOn(String.valueOf(g));
                }
            }
        }
        ExpressionService.renameGroup(h, old, name);
    }

    /** The element and all it holds, where `group` means the same group. */
    private static List<DesignElementHandle> inScope(DesignElementHandle h, String group) {
        List<DesignElementHandle> out = new ArrayList<>(List.of(h));
        for (int i = 0; i < h.getDefn().getSlotCount(); i++) {
            for (DesignElementHandle child : h.getSlot(i).getContents()) {
                // A table inside this one may have a group of the same name
                if (child instanceof ListingHandle inner && hasGroup(inner, group)) continue;
                out.addAll(inScope(child, group));
            }
        }
        return out;
    }

    /** Without its group, a total makes BIRT refuse the whole table. What the group holds goes with it. */
    static void requireUnused(GroupHandle group) {
        String name = group.getName();
        if (name == null) return;
        Set<String> users = new LinkedHashSet<>();
        Set<Long> own = new HashSet<>();
        for (DesignElementHandle h : inScope(group, name)) own.add(h.getID());
        for (DesignElementHandle h : inScope(group.getContainer(), name)) {
            if (own.contains(h.getID())) continue;
            if (h instanceof ReportItemHandle item) {
                for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
                    if (it.next() instanceof ComputedColumnHandle c && c.getAggregateOnList().contains(name)) {
                        users.add(ExpressionService.label(c));
                    }
                }
            }
            users.addAll(ExpressionService.groupUsers(h, name));
        }
        if (users.isEmpty()) return;
        String list = String.join(", ", users);
        throw new ExpressionService.Conflict("GROUP_USED",
            "The group \"" + name + "\" was not removed: totals use it: " + list + ". Change or remove them first.", list);
    }

    private static boolean hasGroup(ListingHandle list, String name) {
        for (DesignElementHandle g : list.getGroups().getContents()) {
            if (g instanceof GroupHandle group && name.equals(group.getName())) return true;
        }
        return false;
    }

    static long mutateTableGroup(ReportDesignHandle design, long id, Map<String, Object> body) throws Exception {
        ListingHandle table = findEnclosingTable(design, id, null);
        String action = str(body.get("action"), "").toLowerCase(Locale.ROOT);
        Long groupId = parseOptionalLong(body.get("groupId"));
        String name = str(body.get("name"), null);
        String keyExpr = str(body.get("keyExpr"), null);
        String sortDirection = str(body.get("sortDirection"), null);
        String pageBreakBefore = str(body.get("pageBreakBefore"), null);
        String pageBreakAfter = str(body.get("pageBreakAfter"), null);

        ElementFactory factory = design.getElementFactory();
        CommandStack cs = design.getCommandStack();

        switch (action) {
            case "add" -> {
                boolean addHeaderRow = !Boolean.FALSE.equals(body.get("addHeaderRow"));
                boolean addFooterRow = Boolean.TRUE.equals(body.get("addFooterRow"));
                cs.startTrans("Add table group");
                try {
                    GroupHandle grp = table instanceof TableHandle ? factory.newTableGroup() : factory.newListGroup();
                    if (name != null && !name.isBlank()) grp.setName(name);
                    if (keyExpr != null && !keyExpr.isBlank()) grp.setKeyExpr(keyExpr);
                    if (sortDirection != null && !sortDirection.isBlank()) grp.setSortDirection(sortDirection);
                    if (pageBreakBefore != null && !pageBreakBefore.isBlank()) grp.setPageBreakBefore(pageBreakBefore);
                    if (pageBreakAfter != null && !pageBreakAfter.isBlank()) grp.setPageBreakAfter(pageBreakAfter);
                    if (body.containsKey("repeatHeader") && body.get("repeatHeader") != null) {
                        grp.setRepeatHeader(Boolean.TRUE.equals(body.get("repeatHeader")));
                    }
                    // A list has no rows: its bands are simply there
                    int cols = table instanceof TableHandle t ? Math.max(1, t.getColumnCount()) : 0;
                    if (addHeaderRow && cols > 0) {
                        grp.getHeader().add(factory.newTableRow(cols));
                    }
                    if (addFooterRow && cols > 0) {
                        grp.getFooter().add(factory.newTableRow(cols));
                    }
                    table.getGroups().add(grp);
                    cs.commit();
                    return grp.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }
            case "update" -> {
                GroupHandle grp = findTableGroup(design, table, groupId, name);
                cs.startTrans("Update table group");
                try {
                    if (name != null && !name.isBlank() && !name.equals(grp.getName())) {
                        renameGroup(grp, name);
                    }
                    if (body.containsKey("keyExpr") && keyExpr != null) {
                        ExpressionService.write(ExpressionService.find(grp, "keyExpr"), body.get("keyExpr"));
                    }
                    if (sortDirection != null && !sortDirection.isBlank()) {
                        grp.setSortDirection(sortDirection);
                    }
                    if (body.containsKey("pageBreakBefore") && pageBreakBefore != null) {
                        if (pageBreakBefore.isBlank()) grp.clearProperty("pageBreakBefore");
                        else grp.setPageBreakBefore(pageBreakBefore);
                    }
                    if (body.containsKey("pageBreakAfter") && pageBreakAfter != null) {
                        if (pageBreakAfter.isBlank()) grp.clearProperty("pageBreakAfter");
                        else grp.setPageBreakAfter(pageBreakAfter);
                    }
                    if (body.containsKey("repeatHeader") && body.get("repeatHeader") != null) {
                        grp.setRepeatHeader(Boolean.TRUE.equals(body.get("repeatHeader")));
                    }
                    cs.commit();
                    return grp.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }
            case "remove" -> {
                GroupHandle grp = findTableGroup(design, table, groupId, name);
                requireUnused(grp);
                long removedId = grp.getID();
                cs.startTrans("Remove table group");
                try {
                    grp.drop();
                    cs.commit();
                    return removedId;
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }
            default -> throw new IllegalArgumentException("Unsupported group action: " + action);
        }
    }

    private static GroupHandle findTableGroup(
        ReportDesignHandle design,
        ListingHandle table,
        Long groupId,
        String name
    ) {
        if (groupId != null) {
            DesignElementHandle h = design.getElementByID(groupId);
            if (h instanceof GroupHandle tgh) return tgh;
        }
        SlotHandle groups = table.getGroups();
        if (groups != null) {
            for (DesignElementHandle g : groups.getContents()) {
                if (g instanceof GroupHandle tgh) {
                    if (groupId != null && tgh.getID() == groupId) return tgh;
                    if (name != null && !name.isBlank() && name.equals(tgh.getName())) return tgh;
                }
            }
        }
        throw new IllegalArgumentException("Table group not found (groupId=" + groupId + ", name=" + name + ").");
    }

    private static ListingHandle findEnclosingTable(ReportDesignHandle design, long id, Long fallbackCellId) {
        ListingHandle th = walkToTable(design.getElementByID(id));
        if (th != null) return th;
        if (fallbackCellId != null) {
            th = walkToTable(design.getElementByID(fallbackCellId));
            if (th != null) return th;
        }
        throw new IllegalArgumentException("Element #" + id + " is not a Table or a List, nor inside one.");
    }

    private static ListingHandle walkToTable(DesignElementHandle h) {
        DesignElementHandle cur = h;
        while (cur != null) {
            if (cur instanceof ListingHandle th) return th;
            cur = cur.getContainer();
        }
        return null;
    }
}
