package birtstudio;

import static birtstudio.DataService.*;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.*;

import java.util.*;

final class DataBindings {
    record BindResult(String bindingName, Long dataItemId, Long headerLabelId) {}

    /** What is asked about a column. Texts left empty are null, except the two names. */
    private record Wanted(String column, String binding, String displayName, String dataType, String expression, boolean dropped,
                          String function, String group, String filter, String dataSet) {
        static Wanted of(Map<String, Object> body) {
            String column = str(body.get("columnName"), "").trim();
            String binding = str(body.get("bindingName"), "").trim();
            if (binding.isBlank()) binding = column;
            if (binding.isBlank()) throw new IllegalArgumentException("columnName or bindingName is required.");
            String dataType = filled(body, "dataType");
            String expression = filled(body, "expression");
            boolean dropped = expression == null;
            if (dropped) expression = "dataSetRow[\"" + escapeJsString(!column.isBlank() ? column : binding) + "\"]";
            String function = filled(body, "aggregateFunction");
            // The usual name of the average, which BIRT does not know
            if ("AVG".equalsIgnoreCase(function)) function = "AVE";
            return new Wanted(column, binding, filled(body, "displayName"), dataType == null ? null : normalizeDataType(dataType), expression, dropped,
                function, filled(body, "aggregateOn"), filled(body, "filterExpr"), filled(body, "dataSetName"));
        }

        private static String filled(Map<String, Object> body, String key) {
            String text = str(body.get(key), null);
            return text == null || text.isBlank() ? null : text;
        }

        /** A running total changes on each row, as a plain column does. */
        boolean onEachRow() {
            return function == null || Calculations.onEachRow(function);
        }
    }

    static BindResult bindTableColumn(ReportDesignHandle design, long id, Map<String, Object> body) throws Exception {
        Long targetCellId = parseOptionalLong(body.get("targetCellId"));
        Long targetParentId = parseOptionalLong(body.get("targetParentId"));
        ListingHandle table = findEnclosingTable(design, id, targetCellId);
        Wanted wanted = Wanted.of(body);
        boolean shown = body.get("createHeaderLabel") != null ? Boolean.TRUE.equals(body.get("createHeaderLabel")) : targetCellId != null;

        return RouteSupport.inTransaction(design.getCommandStack(), "Bind column " + wanted.binding(), () -> {
            if (wanted.dataSet() != null && table.getDataSet() == null) connectDataSet(design, table, wanted.dataSet());
            String binding = writeBinding(table, wanted);
            Calculations.setOptions(table.findColumnBinding(binding), body);
            Calculations.settle(table.findColumnBinding(binding));
            return place(design, table, wanted, binding, body, targetCellId, targetParentId, shown);
        });
    }

    private static void connectDataSet(ReportDesignHandle design, ListingHandle table, String name) throws Exception {
        DataSetHandle dataSet = design.findDataSet(name);
        if (dataSet != null) table.setDataSet(dataSet);
        else table.setProperty("dataSet", name);
    }

    /** Adds the binding, or changes the one of that name. Gives its name, which may have had to differ. */
    private static String writeBinding(ListingHandle table, Wanted wanted) throws Exception {
        String name = wanted.binding();
        ComputedColumnHandle existing = table.findColumnBinding(name);
        if (wanted.dropped() && wanted.function() == null) {
            // A column dropped on the table must not change a binding of the same name that computes something else
            for (int n = 1; existing != null && !isPlain(existing, wanted.expression()); n++) {
                name = wanted.binding() + "_" + n;
                existing = table.findColumnBinding(name);
            }
            // Already there: use it as it is
            if (existing != null) return name;
        }
        if (existing != null) changeBinding(existing, wanted);
        else addBinding(table, name, wanted);
        return name;
    }

    private static void changeBinding(ComputedColumnHandle existing, Wanted wanted) throws Exception {
        ExpressionService.Place aggregated = ExpressionService.find(existing, "arguments.Expression");
        ExpressionService.write(aggregated != null ? aggregated : ExpressionService.find(existing, "expression"), wanted.expression());
        if (wanted.dataType() != null) existing.setDataType(wanted.dataType());
        if (wanted.displayName() != null) existing.setDisplayName(wanted.displayName());
        if (wanted.function() != null) existing.setAggregateFunction(wanted.function());
        if (wanted.group() != null) existing.setAggregateOn(wanted.group());
        if (wanted.filter() != null) ExpressionService.write(ExpressionService.find(existing, "filterExpr"), wanted.filter());
    }

    private static void addBinding(ListingHandle table, String name, Wanted wanted) throws Exception {
        ComputedColumn cc = StructureFactory.createComputedColumn();
        cc.setName(name);
        cc.setExpression(wanted.expression());
        if (wanted.dataType() != null) cc.setDataType(wanted.dataType());
        if (wanted.displayName() != null) cc.setDisplayName(wanted.displayName());
        if (wanted.function() != null) cc.setAggregateFunction(wanted.function());
        if (wanted.group() != null) cc.setAggregateOn(wanted.group());
        if (wanted.filter() != null) cc.setFilterExpression(wanted.filter());
        // Forced: BIRT would otherwise keep only a binding of another name that computes the same, and the cell would stay empty
        table.addColumnBinding(cc, true);
    }

    /** Shows the binding where asked. */
    private static BindResult place(ReportDesignHandle design, ListingHandle table, Wanted wanted, String binding, Map<String, Object> body,
                                    Long cellId, Long parentId, boolean shown) throws Exception {
        Long item = null;
        Long label = null;
        if (cellId == null && !wanted.onEachRow() && Boolean.TRUE.equals(body.get("showTotal"))) {
            Long[] placed = placeTotal(table, binding, wanted.column(), wanted.group(), str(body.get("totalLabel"), ""));
            item = placed[0];
            label = placed[1];
        }
        // Asked to show the column without saying where: the first empty cell of the repeated rows
        boolean anywhere = cellId == null && parentId == null && shown && wanted.onEachRow();
        Long band = anywhere && table instanceof ListHandle ? Long.valueOf(table.getID()) : parentId;
        if (band != null) item = addItem(bandOf(design.getElementByID(band), str(body.get("targetSlotName"), "detail")), binding);

        Long target = anywhere && band == null ? firstEmptyCell(table) : cellId;
        if (target != null) {
            if (!(design.getElementByID(target) instanceof CellHandle cell)) {
                throw new IllegalArgumentException("targetCellId #" + target + " is not a Cell.");
            }
            item = addItem(cell.getContent(), binding);
            CellHandle header = shown ? emptyHeaderOver(table, cell) : null;
            if (header != null) label = addHeaderLabel(header, wanted, binding);
        }
        return new BindResult(binding, item, label);
    }

    private static Long firstEmptyCell(ListingHandle table) {
        return new TableGrid(table.getDetail()).spots.stream()
            .filter(s -> s.cell().getContent().getCount() == 0)
            .min(Comparator.comparingInt(TableGrid.Spot::row).thenComparingInt(TableGrid.Spot::col))
            .map(s -> s.cell().getID()).orElse(null);
    }

    private static Long addItem(SlotHandle slot, String binding) throws Exception {
        DataItemHandle item = slot.getElementHandle().getModuleHandle().getElementFactory().newDataItem(null);
        item.setResultSetColumn(binding);
        slot.add(item);
        return item.getID();
    }

    /** The header cell over a cell of the repeated rows. Null when there is none, or when it already holds something. */
    private static CellHandle emptyHeaderOver(ListingHandle table, CellHandle cell) {
        if (!(cell.getContainer() instanceof RowHandle row)
            || row.getContainer() == null
            || row.getContainer().getID() != table.getID()
            || row.getContainerSlotHandle() == null
            || row.getContainerSlotHandle().getSlotID() != TableHandle.DETAIL_SLOT
            || table.getHeader() == null
            || table.getHeader().getCount() == 0) return null;
        TableGrid.Spot header = new TableGrid(table.getHeader()).at(0, TableGrid.around(cell).of(cell).col());
        return header != null && header.cell().getContent().getCount() == 0 ? header.cell() : null;
    }

    private static Long addHeaderLabel(CellHandle header, Wanted wanted, String binding) throws Exception {
        LabelHandle label = header.getModuleHandle().getElementFactory().newLabel(null);
        label.setText(wanted.displayName() != null ? wanted.displayName() : !wanted.column().isBlank() ? wanted.column() : binding);
        header.getContent().add(label);
        return label.getID();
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
    static void renameGroup(GroupHandle group, String wanted) throws Exception {
        String old = group.getName();
        CommandStack cs = group.getModuleHandle().getCommandStack();
        cs.startTrans("Rename group");
        try {
            group.setName(wanted.trim());
            // As BIRT keeps it: the totals must name the same one
            String name = group.getName();
            if (old != null && !old.equals(name)) {
                followGroup(group, old, name, new Renames.Tally(true));
            }
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** The totals that name the group. */
    static void followGroup(GroupHandle group, String old, String name, Renames.Tally tally) throws Exception {
        Set<Object> seen = new HashSet<>();
        for (DesignElementHandle h : inScope(group.getContainer(), old)) {
            if (h instanceof ReportItemHandle item) {
                // BIRT also gives the bindings of another item that this one uses
                ReportItemHandle owner = ExpressionService.bindingsOwner(item);
                for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
                    if (!(it.next() instanceof ComputedColumnHandle c) || !c.getAggregateOnList().contains(old) || !seen.add(Arrays.asList(owner.getID(), c.getName()))) continue;
                    tally.add(owner, 1);
                    if (!tally.rewrite) continue;
                    List<Object> groups = new ArrayList<>(c.getAggregateOnList());
                    groups.replaceAll(g -> old.equals(g) ? name : g);
                    c.clearAggregateOnList();
                    for (Object g : groups) c.addAggregateOn(String.valueOf(g));
                }
            }
            tally.add(h, ExpressionService.renameGroup(h, old, name, tally.rewrite));
        }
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
        String given = str(body.get("name"), null);
        String name = given == null ? null : given.trim();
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
                } catch (Throwable t) {
                    cs.rollback();
                    if (t instanceof Error err) throw err;
                    if (t instanceof Exception ex) throw ex;
                    throw new RuntimeException(t);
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
                } catch (Throwable t) {
                    cs.rollback();
                    if (t instanceof Error err) throw err;
                    if (t instanceof Exception ex) throw ex;
                    throw new RuntimeException(t);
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
                } catch (Throwable t) {
                    cs.rollback();
                    if (t instanceof Error err) throw err;
                    if (t instanceof Exception ex) throw ex;
                    throw new RuntimeException(t);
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
