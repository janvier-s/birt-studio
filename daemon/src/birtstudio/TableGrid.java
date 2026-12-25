package birtstudio;

import org.eclipse.birt.report.model.api.*;

import java.util.*;

/**
 * Where the cells of one section of a table or grid are on screen. A cell merged downwards takes a place in the
 * rows below, which have no cell there: the position of a cell in its row does not tell its column.
 */
final class TableGrid {
    /** A cell with its first row and column, from 0, and its size. */
    record Spot(CellHandle cell, int row, int col, int rowSpan, int colSpan) {
        int endRow() { return row + rowSpan; }

        int endCol() { return col + colSpan; }

        boolean covers(int r, int c) { return r >= row && r < endRow() && c >= col && c < endCol(); }
    }

    final List<RowHandle> rows = new ArrayList<>();
    final List<Spot> spots = new ArrayList<>();

    TableGrid(SlotHandle section) {
        for (DesignElementHandle h : section.getContents()) if (h instanceof RowHandle row) rows.add(row);
        for (int r = 0; r < rows.size(); r++) {
            int col = 0;
            for (DesignElementHandle h : rows.get(r).getCells().getContents()) {
                if (!(h instanceof CellHandle cell)) continue;
                // "column" is set in a few files only: otherwise the cell takes the next free place
                if (cell.getColumn() > 0) col = cell.getColumn() - 1;
                else while (at(r, col) != null) col++;
                // A merge cannot go past the end of its section
                int rowSpan = Math.min(Math.max(1, cell.getRowSpan()), rows.size() - r);
                Spot spot = new Spot(cell, r, col, rowSpan, Math.max(1, cell.getColumnSpan()));
                spots.add(spot);
                col = spot.endCol();
            }
        }
    }

    static TableGrid around(CellHandle cell) {
        return new TableGrid(cell.getContainer().getContainerSlotHandle());
    }

    /** The cell seen at a place, which may start in a row above. */
    Spot at(int row, int col) {
        for (Spot s : spots) if (s.covers(row, col)) return s;
        return null;
    }

    Spot of(CellHandle cell) {
        for (Spot s : spots) if (s.cell().getID() == cell.getID()) return s;
        throw new IllegalArgumentException("Cell #" + cell.getID() + " is not in this section.");
    }

    int indexOf(RowHandle row) {
        for (int i = 0; i < rows.size(); i++) if (rows.get(i).getID() == row.getID()) return i;
        throw new IllegalArgumentException("Row #" + row.getID() + " is not in this section.");
    }

    /** Position in the cells of a row for a new cell at a column. */
    int insertPosition(int row, int col) {
        int n = 0;
        for (Spot s : spots) if (s.row() == row && s.col() < col) n++;
        return n;
    }

    /** First column after the last cell seen in a row. */
    int width(int row) {
        int end = 0;
        for (Spot s : spots) if (row >= s.row() && row < s.endRow()) end = Math.max(end, s.endCol());
        return end;
    }

    /** True when a merged cell goes through the line above a row. */
    boolean mergedAcross(int row) {
        for (Spot s : spots) if (s.row() < row && s.endRow() > row) return true;
        return false;
    }
}
