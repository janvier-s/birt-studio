package birtstudio;

import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.metadata.*;
import org.eclipse.birt.report.model.api.util.DimensionUtil;

import java.util.*;
import java.util.concurrent.Callable;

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

    /** Gives the ID of the element to select afterwards. */
    static long executeTableOp(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle anchor = findElement(id);
        String op = String.valueOf(body.getOrDefault("op", ""));
        DesignElementHandle container = findEnclosingGridOrTable(anchor);
        return switch (op) {
            case "insertRow" -> insertRow(anchor, container, body);
            case "deleteRow" -> deleteRowOf(anchor, container);
            case "insertColumn" -> insertColumn(anchor, container, body);
            case "deleteColumn" -> deleteColumn(anchor, container, body);
            case "mergeCells" -> mergeCells(cellOf(id, body, "Select a Cell to merge."), body);
            case "splitCell" -> splitCell(cellOf(id, body, "Select a Cell to split."));
            default -> throw new IllegalArgumentException("Unsupported table op: " + op);
        };
    }

    private static <T> T inTransaction(String label, Callable<T> work) throws Exception {
        return RouteSupport.inTransaction(currentDesign.getCommandStack(), label, work);
    }

    private static ElementFactory factory() {
        return currentDesign.getElementFactory();
    }

    private static int columnCount(DesignElementHandle container) {
        return container instanceof TableHandle th ? th.getColumnCount() : ((GridHandle) container).getColumnCount();
    }

    private static SlotHandle columnsOf(DesignElementHandle container) {
        return container instanceof TableHandle th ? th.getColumns() : ((GridHandle) container).getColumns();
    }

    /** The row itself, or the row of a cell. Null for anything else. */
    private static RowHandle rowOf(DesignElementHandle anchor) {
        if (anchor instanceof RowHandle row) return row;
        return anchor instanceof CellHandle cell && cell.getContainer() instanceof RowHandle row ? row : null;
    }

    private static CellHandle cellOf(long id, Map<String, Object> body, String refusal) {
        long cellId = body.get("cellId") instanceof Number n ? n.longValue() : id;
        if (!(findElement(cellId) instanceof CellHandle cell)) throw new IllegalArgumentException(refusal);
        return cell;
    }

    private static long insertRow(DesignElementHandle anchor, DesignElementHandle container, Map<String, Object> body) throws Exception {
        String slotName = body.get("slotName") != null ? String.valueOf(body.get("slotName")).toLowerCase(Locale.ROOT) : null;
        boolean above = "above".equalsIgnoreCase(String.valueOf(body.getOrDefault("direction", "below")));
        RowHandle refRow = rowOf(anchor);
        SlotHandle rows;
        int wanted;
        if (refRow != null && slotName == null) {
            rows = refRow.getContainerSlotHandle();
            wanted = rows.findPosn(refRow) + (above ? 0 : 1);
        } else {
            rows = sectionNamed(container, slotName);
            wanted = body.get("rowIndex") instanceof Number n ? n.intValue() : rows.getCount();
        }
        int cols = Math.max(1, columnCount(container));
        int index = Math.max(0, Math.min(rows.getCount(), wanted));
        return inTransaction("Insert row", () -> {
            // A merged cell that goes through the new row grows, and takes its place there
            int taken = 0;
            for (TableGrid.Spot s : new TableGrid(rows).spots) {
                if (s.row() >= index || s.endRow() <= index) continue;
                s.cell().setRowSpan(s.rowSpan() + 1);
                taken += s.colSpan();
            }
            RowHandle newRow = factory().newTableRow(Math.max(0, cols - taken));
            rows.add(newRow, index);
            return newRow.getID();
        });
    }

    /** A grid has only one section. */
    private static SlotHandle sectionNamed(DesignElementHandle container, String name) {
        if (!(container instanceof TableHandle table)) return ((GridHandle) container).getRows();
        if ("header".equals(name)) return table.getHeader();
        if ("footer".equals(name)) return table.getFooter();
        return table.getDetail();
    }

    private static long deleteRowOf(DesignElementHandle anchor, DesignElementHandle container) throws Exception {
        RowHandle row = rowOf(anchor);
        if (row == null) throw new IllegalArgumentException("Select a Row or Cell to delete its row.");
        deleteRow(row);
        return container.getID();
    }

    private static long insertColumn(DesignElementHandle anchor, DesignElementHandle container, Map<String, Object> body) throws Exception {
        boolean left = "left".equalsIgnoreCase(String.valueOf(body.getOrDefault("direction", "right")));
        // A column out of range would be added without cells: keep it inside the table (the end is valid: append)
        int colIdx = Math.max(0, Math.min(columnCount(container), newColumnIndex(anchor, container, body, left)));
        return inTransaction("Insert column", () -> {
            long focus = insertColumnHandle(columnsOf(container), colIdx, factory());
            for (TableGrid grid : sectionsOf(container)) insertCells(grid, colIdx);
            return focus < 0 ? container.getID() : focus;
        });
    }

    private static int newColumnIndex(DesignElementHandle anchor, DesignElementHandle container, Map<String, Object> body, boolean left) {
        if (body.get("colIndex") instanceof Number n) return n.intValue();
        if (anchor instanceof CellHandle cell) {
            TableGrid.Spot at = TableGrid.around(cell).of(cell);
            return left ? at.col() : at.endCol();
        }
        if (anchor instanceof ColumnHandle column) {
            int first = firstColumnOf(column);
            return left ? first : first + Math.max(1, column.getRepeatCount());
        }
        return columnCount(container);
    }

    private static void insertCells(TableGrid grid, int colIdx) throws Exception {
        for (TableGrid.Spot s : grid.spots) {
            // Inside a horizontally merged cell, the cell grows
            if (s.col() < colIdx && s.endCol() > colIdx) s.cell().setColumnSpan(s.colSpan() + 1);
            else if (s.col() >= colIdx && s.cell().getColumn() > 0) s.cell().setColumn(s.cell().getColumn() + 1);
        }
        for (int r = 0; r < grid.rows.size(); r++) {
            TableGrid.Spot before = colIdx == 0 ? null : grid.at(r, colIdx - 1);
            if (before != null && before.endCol() > colIdx || grid.width(r) < colIdx) continue;
            grid.rows.get(r).getCells().add(factory().newCell(), grid.insertPosition(r, colIdx));
        }
    }

    private static long deleteColumn(DesignElementHandle anchor, DesignElementHandle container, Map<String, Object> body) throws Exception {
        int totalCols = columnCount(container);
        if (totalCols <= 1) throw new IllegalArgumentException("Cannot delete the last remaining column.");

        int colIdx = totalCols - 1;
        if (body.get("colIndex") instanceof Number n) colIdx = n.intValue();
        else if (anchor instanceof CellHandle cell) colIdx = TableGrid.around(cell).of(cell).col();
        else if (anchor instanceof ColumnHandle column) colIdx = firstColumnOf(column);

        // Out of range would report success while deleting nothing
        if (colIdx < 0 || colIdx >= totalCols) throw new IllegalArgumentException("Column index out of range: " + colIdx);

        int index = colIdx;
        return inTransaction("Delete column", () -> {
            deleteColumnHandle(columnsOf(container), index);
            for (TableGrid grid : sectionsOf(container)) deleteCells(grid, index);
            return container.getID();
        });
    }

    /** Drops the entry of the column, or counts one less when it stands for several. */
    private static void deleteColumnHandle(SlotHandle columns, int colIdx) throws Exception {
        int first = 0;
        for (DesignElementHandle h : new ArrayList<>(columns.getContents())) {
            if (!(h instanceof ColumnHandle column)) continue;
            int repeat = Math.max(1, column.getRepeatCount());
            if (colIdx >= first && colIdx < first + repeat) {
                if (repeat > 1) column.setRepeatCount(repeat - 1);
                else column.drop();
                return;
            }
            first += repeat;
        }
    }

    /** Drops or shrinks the cells of the column in every row. */
    private static void deleteCells(TableGrid grid, int colIdx) throws Exception {
        for (TableGrid.Spot s : grid.spots) {
            if (s.col() <= colIdx && s.endCol() > colIdx) {
                if (s.colSpan() > 1) s.cell().setColumnSpan(s.colSpan() - 1);
                else s.cell().drop();
            } else if (s.col() > colIdx && s.cell().getColumn() > 0) {
                s.cell().setColumn(s.cell().getColumn() - 1);
            }
        }
    }

    private static long mergeCells(CellHandle cell, Map<String, Object> body) throws Exception {
        String dir = String.valueOf(body.getOrDefault("direction", "right")).toLowerCase(Locale.ROOT);
        return switch (dir) {
            case "right" -> mergeRight(cell);
            case "down" -> mergeDown(cell);
            default -> throw new IllegalArgumentException("Unsupported merge direction: " + dir);
        };
    }

    private static long mergeRight(CellHandle cell) throws Exception {
        TableGrid grid = TableGrid.around(cell);
        TableGrid.Spot from = grid.of(cell);
        TableGrid.Spot next = grid.at(from.row(), from.endCol());
        if (next == null) throw new IllegalArgumentException("No adjacent cell to the right to merge.");
        CellHandle right = next.cell();
        if (next.row() != from.row() || Math.max(1, cell.getRowSpan()) != Math.max(1, right.getRowSpan())) {
            throw new IllegalArgumentException("Cannot merge cells with different row spans.");
        }
        return inTransaction("Merge cells right", () -> {
            int span = Math.max(1, cell.getColumnSpan()) + Math.max(1, right.getColumnSpan());
            absorb(cell, right);
            cell.setColumnSpan(span);
            return cell.getID();
        });
    }

    private static long mergeDown(CellHandle cell) throws Exception {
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
        return inTransaction("Merge cells down", () -> {
            int span = Math.max(1, cell.getRowSpan()) + Math.max(1, below.getRowSpan());
            absorb(cell, below);
            cell.setRowSpan(span);
            return cell.getID();
        });
    }

    /** What the other cell holds moves here, and that cell goes away. */
    private static void absorb(CellHandle cell, CellHandle other) throws Exception {
        for (DesignElementHandle child : new ArrayList<>(other.getContent().getContents())) {
            child.moveTo(cell, CellHandle.CONTENT_SLOT);
        }
        other.drop();
    }

    private static long splitCell(CellHandle cell) throws Exception {
        int cSpan = Math.max(1, cell.getColumnSpan());
        int rSpan = Math.max(1, cell.getRowSpan());
        if (cSpan == 1 && rSpan == 1) return cell.getID();

        RowHandle row = (RowHandle) cell.getContainer();
        TableGrid grid = TableGrid.around(cell);
        TableGrid.Spot at = grid.of(cell);
        int cellPos = row.getCells().findPosn(cell);

        return inTransaction("Split cell", () -> {
            cell.setColumnSpan(1);
            cell.setRowSpan(1);
            for (int i = 1; i < cSpan; i++) row.getCells().add(factory().newCell(), cellPos + i);
            for (int r = at.row() + 1; r < at.endRow(); r++) {
                int insertIdx = grid.insertPosition(r, at.col());
                for (int c = 0; c < cSpan; c++) grid.rows.get(r).getCells().add(factory().newCell(), insertIdx + c);
            }
            return cell.getID();
        });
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
        inTransaction("Delete row", () -> {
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
            return null;
        });
    }
}
