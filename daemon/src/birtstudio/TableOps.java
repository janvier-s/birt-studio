package birtstudio;

import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.metadata.*;
import org.eclipse.birt.report.model.api.util.DimensionUtil;

import java.util.*;

/** Rows, columns and merged cells of tables and grids. */
final class TableOps {
    private static DesignElementHandle findEnclosingGridOrTable(DesignElementHandle h) {
        DesignElementHandle cur = h;
        while (cur != null) {
            if (cur instanceof TableHandle || cur instanceof GridHandle) return cur;
            cur = cur.getContainer();
        }
        throw new IllegalArgumentException("Element #" + h.getID() + " is not inside a Grid or Table.");
    }

    /** Each section has its own rows: a merged cell never goes from one to the next. */
    private static List<TableGrid> sectionsOf(DesignElementHandle container) {
        List<TableGrid> sections = new ArrayList<>();
        if (container instanceof GridHandle gh) {
            sections.add(new TableGrid(gh.getRows()));
        } else if (container instanceof TableHandle th) {
            for (SlotHandle s : List.of(th.getHeader(), th.getDetail(), th.getFooter())) sections.add(new TableGrid(s));
            for (DesignElementHandle g : th.getGroups().getContents()) {
                if (g instanceof TableGroupHandle tgh) {
                    sections.add(new TableGrid(tgh.getHeader()));
                    sections.add(new TableGrid(tgh.getFooter()));
                }
            }
        }
        return sections;
    }

    static long executeTableOp(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle anchor = findElement(id);
        String op = String.valueOf(body.getOrDefault("op", ""));
        DesignElementHandle container = findEnclosingGridOrTable(anchor);
        ElementFactory factory = currentDesign.getElementFactory();
        CommandStack cs = currentDesign.getCommandStack();

        switch (op) {
            case "insertRow" -> {
                String slotName = body.get("slotName") != null ? String.valueOf(body.get("slotName")).toLowerCase(Locale.ROOT) : null;
                boolean above = "above".equalsIgnoreCase(String.valueOf(body.getOrDefault("direction", "below")));
                RowHandle refRow = anchor instanceof RowHandle rh ? rh
                    : (anchor instanceof CellHandle ch && ch.getContainer() instanceof RowHandle rh ? rh : null);

                SlotHandle rowSlot;
                int insertIdx;
                if (refRow != null && slotName == null) {
                    rowSlot = refRow.getContainerSlotHandle();
                    int pos = rowSlot.findPosn(refRow);
                    insertIdx = above ? pos : pos + 1;
                } else if (container instanceof TableHandle th) {
                    if ("header".equals(slotName)) rowSlot = th.getHeader();
                    else if ("footer".equals(slotName)) rowSlot = th.getFooter();
                    else rowSlot = th.getDetail();
                    insertIdx = body.get("rowIndex") instanceof Number n ? n.intValue() : rowSlot.getCount();
                } else {
                    rowSlot = ((GridHandle) container).getRows();
                    insertIdx = body.get("rowIndex") instanceof Number n ? n.intValue() : rowSlot.getCount();
                }

                int cols = container instanceof TableHandle th ? Math.max(1, th.getColumnCount())
                    : Math.max(1, ((GridHandle) container).getColumnCount());
                int clamped = Math.max(0, Math.min(rowSlot.getCount(), insertIdx));
                cs.startTrans("Insert row");
                try {
                    // A merged cell that goes through the new row grows, and takes its place there
                    int taken = 0;
                    for (TableGrid.Spot s : new TableGrid(rowSlot).spots) {
                        if (s.row() >= clamped || s.endRow() <= clamped) continue;
                        s.cell().setRowSpan(s.rowSpan() + 1);
                        taken += s.colSpan();
                    }
                    RowHandle newRow = factory.newTableRow(Math.max(0, cols - taken));
                    rowSlot.add(newRow, clamped);
                    cs.commit();
                    return newRow.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            case "deleteRow" -> {
                RowHandle targetRow = anchor instanceof RowHandle rh ? rh
                    : (anchor instanceof CellHandle ch && ch.getContainer() instanceof RowHandle rh ? rh : null);
                if (targetRow == null) throw new IllegalArgumentException("Select a Row or Cell to delete its row.");
                deleteRow(targetRow);
                return container.getID();
            }

            case "insertColumn" -> {
                boolean left = "left".equalsIgnoreCase(String.valueOf(body.getOrDefault("direction", "right")));
                int colIdx;
                if (body.get("colIndex") instanceof Number n) {
                    colIdx = n.intValue();
                } else if (anchor instanceof CellHandle ch) {
                    TableGrid.Spot at = TableGrid.around(ch).of(ch);
                    colIdx = left ? at.col() : at.endCol();
                } else if (anchor instanceof ColumnHandle colh) {
                    int first = firstColumnOf(colh);
                    colIdx = left ? first : first + Math.max(1, colh.getRepeatCount());
                } else {
                    colIdx = container instanceof TableHandle th ? th.getColumnCount() : ((GridHandle) container).getColumnCount();
                }

                // A column out of range would be added without cells: keep it inside the table (the end is valid: append)
                int insertCols = container instanceof TableHandle th ? th.getColumnCount() : ((GridHandle) container).getColumnCount();
                colIdx = Math.max(0, Math.min(insertCols, colIdx));

                SlotHandle colSlot = container instanceof TableHandle th ? th.getColumns() : ((GridHandle) container).getColumns();
                cs.startTrans("Insert column");
                try {
                    long focus = insertColumnHandle(colSlot, colIdx, factory);
                    for (TableGrid grid : sectionsOf(container)) {
                        for (TableGrid.Spot s : grid.spots) {
                            // Inside a horizontally merged cell, the cell grows
                            if (s.col() < colIdx && s.endCol() > colIdx) s.cell().setColumnSpan(s.colSpan() + 1);
                            else if (s.col() >= colIdx && s.cell().getColumn() > 0) s.cell().setColumn(s.cell().getColumn() + 1);
                        }
                        for (int r = 0; r < grid.rows.size(); r++) {
                            TableGrid.Spot before = colIdx == 0 ? null : grid.at(r, colIdx - 1);
                            if (before != null && before.endCol() > colIdx || grid.width(r) < colIdx) continue;
                            grid.rows.get(r).getCells().add(factory.newCell(), grid.insertPosition(r, colIdx));
                        }
                    }
                    cs.commit();
                    return focus < 0 ? container.getID() : focus;
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            case "deleteColumn" -> {
                int totalCols = container instanceof TableHandle th ? th.getColumnCount() : ((GridHandle) container).getColumnCount();
                if (totalCols <= 1) throw new IllegalArgumentException("Cannot delete the last remaining column.");

                int colIdx;
                if (body.get("colIndex") instanceof Number n) {
                    colIdx = n.intValue();
                } else if (anchor instanceof CellHandle ch) {
                    colIdx = TableGrid.around(ch).of(ch).col();
                } else if (anchor instanceof ColumnHandle colh) {
                    colIdx = firstColumnOf(colh);
                } else {
                    colIdx = totalCols - 1;
                }

                // Out of range would report success while deleting nothing
                if (colIdx < 0 || colIdx >= totalCols) throw new IllegalArgumentException("Column index out of range: " + colIdx);

                SlotHandle colSlot = container instanceof TableHandle th ? th.getColumns() : ((GridHandle) container).getColumns();
                cs.startTrans("Delete column");
                try {
                    // Find and drop/decrement the matching ColumnHandle
                    int cPos = 0;
                    for (DesignElementHandle c : new ArrayList<>(colSlot.getContents())) {
                        if (c instanceof ColumnHandle colh) {
                            int rep = Math.max(1, colh.getRepeatCount());
                            if (colIdx >= cPos && colIdx < cPos + rep) {
                                if (rep > 1) colh.setRepeatCount(rep - 1);
                                else colh.drop();
                                break;
                            }
                            cPos += rep;
                        }
                    }
                    // Drop or shrink matching cells in every row
                    for (TableGrid grid : sectionsOf(container)) {
                        for (TableGrid.Spot s : grid.spots) {
                            if (s.col() <= colIdx && s.endCol() > colIdx) {
                                if (s.colSpan() > 1) s.cell().setColumnSpan(s.colSpan() - 1);
                                else s.cell().drop();
                            } else if (s.col() > colIdx && s.cell().getColumn() > 0) {
                                s.cell().setColumn(s.cell().getColumn() - 1);
                            }
                        }
                    }
                    cs.commit();
                    return container.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            case "mergeCells" -> {
                long cellId = body.get("cellId") instanceof Number n ? n.longValue() : id;
                DesignElementHandle chObj = findElement(cellId);
                if (!(chObj instanceof CellHandle cell)) {
                    throw new IllegalArgumentException("Select a Cell to merge.");
                }
                String dir = String.valueOf(body.getOrDefault("direction", "right")).toLowerCase(Locale.ROOT);

                if ("right".equals(dir)) {
                    TableGrid grid = TableGrid.around(cell);
                    TableGrid.Spot from = grid.of(cell);
                    TableGrid.Spot next = grid.at(from.row(), from.endCol());
                    if (next == null) throw new IllegalArgumentException("No adjacent cell to the right to merge.");
                    if (next.row() != from.row()) throw new IllegalArgumentException("Cannot merge cells with different row spans.");
                    CellHandle right = next.cell();
                    if (Math.max(1, cell.getRowSpan()) != Math.max(1, right.getRowSpan())) {
                        throw new IllegalArgumentException("Cannot merge cells with different row spans.");
                    }
                    cs.startTrans("Merge cells right");
                    try {
                        for (DesignElementHandle child : new ArrayList<>(right.getContent().getContents())) {
                            child.moveTo(cell, CellHandle.CONTENT_SLOT);
                        }
                        int nextSpan = Math.max(1, cell.getColumnSpan()) + Math.max(1, right.getColumnSpan());
                        right.drop();
                        cell.setColumnSpan(nextSpan);
                        cs.commit();
                        return cell.getID();
                    } catch (Exception e) {
                        cs.rollback();
                        throw e;
                    }
                } else if ("down".equals(dir)) {
                    TableGrid grid = TableGrid.around(cell);
                    TableGrid.Spot from = grid.of(cell);
                    if (from.endRow() >= grid.rows.size()) {
                        throw new IllegalArgumentException("No adjacent row below in the same section to merge.");
                    }
                    TableGrid.Spot next = grid.at(from.endRow(), from.col());
                    if (next == null || next.row() != from.endRow() || next.col() != from.col() || next.colSpan() != from.colSpan()) {
                        throw new IllegalArgumentException("Cannot merge down: adjacent cell below does not match column span.");
                    }
                    CellHandle below = next.cell();
                    cs.startTrans("Merge cells down");
                    try {
                        for (DesignElementHandle child : new ArrayList<>(below.getContent().getContents())) {
                            child.moveTo(cell, CellHandle.CONTENT_SLOT);
                        }
                        int nextRowSpan = Math.max(1, cell.getRowSpan()) + Math.max(1, below.getRowSpan());
                        below.drop();
                        cell.setRowSpan(nextRowSpan);
                        cs.commit();
                        return cell.getID();
                    } catch (Exception e) {
                        cs.rollback();
                        throw e;
                    }
                }
                throw new IllegalArgumentException("Unsupported merge direction: " + dir);
            }

            case "splitCell" -> {
                long cellId = body.get("cellId") instanceof Number n ? n.longValue() : id;
                DesignElementHandle chObj = findElement(cellId);
                if (!(chObj instanceof CellHandle cell)) {
                    throw new IllegalArgumentException("Select a Cell to split.");
                }
                int cSpan = Math.max(1, cell.getColumnSpan());
                int rSpan = Math.max(1, cell.getRowSpan());
                if (cSpan == 1 && rSpan == 1) return cell.getID();

                RowHandle row = (RowHandle) cell.getContainer();
                TableGrid grid = TableGrid.around(cell);
                TableGrid.Spot at = grid.of(cell);
                int cellPos = row.getCells().findPosn(cell);

                cs.startTrans("Split cell");
                try {
                    cell.setColumnSpan(1);
                    cell.setRowSpan(1);
                    for (int i = 1; i < cSpan; i++) {
                        row.getCells().add(factory.newCell(), cellPos + i);
                    }
                    for (int r = at.row() + 1; r < at.endRow(); r++) {
                        int insertIdx = grid.insertPosition(r, at.col());
                        for (int c = 0; c < cSpan; c++) grid.rows.get(r).getCells().add(factory.newCell(), insertIdx + c);
                    }
                    cs.commit();
                    return cell.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            default -> throw new IllegalArgumentException("Unsupported table op: " + op);
        }
    }

    /** Column number, from 0, of the first column described by an entry: one entry can stand for several columns. */
    private static int firstColumnOf(ColumnHandle column) {
        int first = 0;
        for (DesignElementHandle h : column.getContainerSlotHandle().getContents()) {
            if (h.getID() == column.getID()) break;
            if (h instanceof ColumnHandle c) first += Math.max(1, c.getRepeatCount());
        }
        return first;
    }

    /** Returns the ID of the column entry, or -1 when the table describes no column: one entry would then mean "one column". */
    private static long insertColumnHandle(SlotHandle columns, int colIdx, ElementFactory factory) throws Exception {
        if (columns.getCount() == 0) return -1;
        int first = 0;
        int position = 0;
        for (DesignElementHandle h : columns.getContents()) {
            int repeat = h instanceof ColumnHandle c ? Math.max(1, c.getRepeatCount()) : 1;
            if (first >= colIdx) break;
            if (first + repeat > colIdx) {
                // Between identical columns: one more of them
                shareWidth(columns, (ColumnHandle) h, null);
                ((ColumnHandle) h).setRepeatCount(repeat + 1);
                return h.getID();
            }
            first += repeat;
            position++;
        }
        ColumnHandle added = factory.newTableColumn();
        shareWidth(columns, null, added);
        columns.add(added, position);
        return added.getID();
    }

    /**
     * When every column has a width, one without any is as wide as nothing: no one can see it or drop in it. It takes an
     * equal share, or the width of the columns it repeats, and all shrink so that the table does not grow out of the page.
     */
    private static void shareWidth(SlotHandle columns, ColumnHandle repeated, ColumnHandle added) throws Exception {
        double total = 0;
        int count = 0;
        String unit = null;
        for (DesignElementHandle h : columns.getContents()) {
            DimensionHandle width = ((ColumnHandle) h).getWidth();
            if (!width.isSet() || width.getMeasure() <= 0) return;
            if (unit == null) unit = width.getUnits();
            int repeat = Math.max(1, ((ColumnHandle) h).getRepeatCount());
            total += in(unit, width) * repeat;
            count += repeat;
        }
        if (Double.isNaN(total)) {
            // Percentages among fixed widths cannot be added up
            DimensionHandle first = ((ColumnHandle) columns.get(0)).getWidth();
            if (added != null) added.getWidth().setValue(new DimensionValue(first.getMeasure(), first.getUnits()));
            return;
        }
        double share = repeated == null ? total / count : in(unit, repeated.getWidth());
        double kept = total / (total + share);
        for (DesignElementHandle h : columns.getContents()) {
            DimensionHandle width = ((ColumnHandle) h).getWidth();
            width.setValue(new DimensionValue(rounded(width.getMeasure() * kept), width.getUnits()));
        }
        if (added != null) added.getWidth().setValue(new DimensionValue(rounded(share * kept), unit));
    }

    private static double in(String unit, DimensionHandle width) {
        if (unit.equals(width.getUnits())) return width.getMeasure();
        if (!DimensionUtil.isAbsoluteUnit(unit) || !DimensionUtil.isAbsoluteUnit(width.getUnits())) return Double.NaN;
        return DimensionUtil.convertTo(width.getMeasure(), width.getUnits(), unit).getMeasure();
    }

    private static double rounded(double measure) {
        return Math.round(measure * 1000) / 1000.0;
    }

    /** Merged cells stay whole: one that goes through the row shrinks, one that starts in it moves to the next row. */
    static void deleteRow(RowHandle row) throws Exception {
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Delete row");
        try {
            TableGrid grid = new TableGrid(row.getContainerSlotHandle());
            int index = grid.indexOf(row);
            int moved = 0;
            for (TableGrid.Spot s : grid.spots) {
                if (s.rowSpan() == 1 || index < s.row() || index >= s.endRow()) continue;
                if (s.row() == index) {
                    int position = grid.insertPosition(index + 1, s.col()) + moved++;
                    row.getCells().move(s.cell(), grid.rows.get(index + 1), RowHandle.CONTENT_SLOT, position);
                }
                s.cell().setRowSpan(s.rowSpan() - 1);
            }
            row.drop();
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }
}
