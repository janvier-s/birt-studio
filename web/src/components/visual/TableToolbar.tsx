import { Columns3, FolderTree, Rows3, Table, TableCellsSplit } from 'lucide-react';
import type { ElementInspector, ReportSnapshot } from '../../types';
import type { Messages } from '../../i18n';
import { canMergeDown, cellPlace, commandCell } from '../../lib/canvas';
import { findEnclosingTable, findNodeInReport } from '../../lib/report-tree';
import { type useFormat, ValueField } from '../FormatTools';
import { Popover } from '../ui/popover';
import { Button } from '../ui/button';
import { IconButton } from '../ui/icon-button';
import { cn } from '../../lib/cn';
import type { TableOpPayload } from '../../lib/table-op';

interface Props {
  report: ReportSnapshot;
  selectedId: number | null;
  selectedNode: ReturnType<typeof findNodeInReport>;
  inspector: ElementInspector | null;
  format: Pick<ReturnType<typeof useFormat>, 'run'>;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  onTableOp: (id: number, op: TableOpPayload) => Promise<void>;
  setWorkbenchTableId: (id: number) => void;
  collapsed: boolean;
  tinyCanvas: boolean;
  t: Messages;
}

export function TableToolbar({
  report, selectedId, selectedNode, inspector, format, onSetProperty, onTableOp,
  setWorkbenchTableId, collapsed, tinyCanvas, t,
}: Props) {
  const enclosingTable = selectedId != null ? findEnclosingTable(report.body, selectedId) : null;
  const ownKind = inspector && inspector.id === selectedId ? inspector.type : null;
  const allNodes = [...report.body, ...report.masterPages];
  // With an item inside a cell, the row, column and cell commands are those of that cell
  const cellAround = ownKind && ownKind !== 'Cell' ? commandCell(allNodes, { id: inspector!.id, type: ownKind }) : null;
  const kind = cellAround ? 'Cell' : ownKind;
  const tableTarget = cellAround ?? (ownKind ? selectedNode : null);
  const tableTargetId = cellAround?.id ?? inspector?.id ?? 0;
  const inTable = kind === 'Table' || kind === 'Grid' || kind === 'Row' || kind === 'Cell';
  if (!inTable && !enclosingTable) return null;
  const place = kind === 'Cell' ? cellPlace(allNodes, tableTargetId) : null;
  const rowId = kind === 'Row' ? tableTargetId : place?.rowId;
  const tableOp = (op: TableOpPayload) => void onTableOp(tableTargetId, op);
  type Op = [string, TableOpPayload, boolean?];
  const rowOps: Op[] =
    kind === 'Table'
      ? [
          [t.addHeaderRow, { op: 'insertRow', slotName: 'header' }],
          [t.addDetailRow, { op: 'insertRow', slotName: 'detail' }],
          [t.addFooterRow, { op: 'insertRow', slotName: 'footer' }],
        ]
      : kind === 'Grid'
        ? [[t.insertRowBelow, { op: 'insertRow', direction: 'below' }]]
        : [
            [t.insertRowAbove, { op: 'insertRow', direction: 'above' }],
            [t.insertRowBelow, { op: 'insertRow', direction: 'below' }],
            [t.deleteRow, { op: 'deleteRow' }, true],
          ];
  const columnOps: Op[] =
    kind === 'Cell'
      ? [
          [t.insertColLeft, { op: 'insertColumn', direction: 'left' }],
          [t.insertColRight, { op: 'insertColumn', direction: 'right' }],
          [t.deleteCol, { op: 'deleteColumn' }, true],
        ]
      : kind === 'Row' ? [] : [[t.insertColRight, { op: 'insertColumn', direction: 'right' }]];
  const cellOps: Op[] =
    kind === 'Cell'
      ? [
          [t.mergeRight, { op: 'mergeCells', cellId: tableTargetId, direction: 'right' }],
          [t.mergeDown, { op: 'mergeCells', cellId: tableTargetId, direction: 'down' }],
          ...((tableTarget?.colSpan || 1) > 1 || (tableTarget?.rowSpan || 1) > 1 ? [[t.splitCell, { op: 'splitCell', cellId: tableTargetId }] as Op] : []),
        ]
      : [];
  const noRowBelow = kind === 'Cell' && !canMergeDown(allNodes, tableTargetId);
  const opList = (ops: Op[], close: () => void) =>
    ops.map(([label, op, danger]) => (
      <Button key={label} variant="ghost" size="sm" disabled={label === t.mergeDown && noRowBelow} className={cn('justify-start', danger && 'text-destructive')} onClick={() => { tableOp(op); close(); }}>
        {label}
      </Button>
    ));
  const rowGroup = (close: () => void) => (
    <>
      {opList(rowOps, close)}
      {rowId != null && (
        <>
        <span aria-hidden className="px-2 pt-1 text-detail text-muted-foreground">{t.fmt.height}</span>
        <ValueField key={rowId} label={t.fmt.height} width="w-full" value={findNodeInReport(report, rowId)?.height ?? ''} onCommit={(v) => format.run(onSetProperty(rowId, 'height', v, v === ''))} />
        </>
      )}
    </>
  );
  const columnGroup = (close: () => void) => (
    <>
      {opList(columnOps, close)}
      {place?.columnId != null && (
        <>
        <span aria-hidden className="px-2 pt-1 text-detail text-muted-foreground">{t.fmt.columnWidth}</span>
        <ValueField key={place.columnId} label={t.fmt.columnWidth} width="w-full" value={findNodeInReport(report, place.columnId)?.width ?? ''} onCommit={(v) => format.run(onSetProperty(place.columnId!, 'width', v, v === ''))} />
        </>
      )}
    </>
  );
  const workbenchButton = enclosingTable && (
    <IconButton label={t.dataAndGroups} side="bottom" onClick={() => setWorkbenchTableId(enclosingTable.id)}>
      <FolderTree aria-hidden />
    </IconButton>
  );
  const tableButtons = (
    <>
      {workbenchButton}
      {inTable && rowOps.length > 0 && <Popover label={t.fmt.rows} icon={<Rows3 aria-hidden />}>{rowGroup}</Popover>}
      {inTable && columnOps.length > 0 && <Popover label={t.fmt.columns} icon={<Columns3 aria-hidden />}>{columnGroup}</Popover>}
      {cellOps.length > 0 && <Popover label={t.fmt.cells} icon={<TableCellsSplit aria-hidden />}>{(close) => opList(cellOps, close)}</Popover>}
    </>
  );
  return (
    <>
      <span aria-hidden className="mx-1 h-4 w-px bg-border" />
      <div data-tour="visual-table" className="flex shrink-0 items-center gap-0.5">
      {collapsed ? (
        <Popover label={t.fmt.table} icon={<Table aria-hidden />} text={tinyCanvas ? undefined : t.fmt.table}>
          {(close) => (
            <>
              {enclosingTable && (
                <Button variant="ghost" size="sm" className="justify-start" onClick={() => { setWorkbenchTableId(enclosingTable.id); close(); }}>
                  <FolderTree aria-hidden />
                  {t.dataAndGroups}
                </Button>
              )}
              {inTable && rowGroup(close)}
              {inTable && columnGroup(close)}
              {opList(cellOps, close)}
            </>
          )}
        </Popover>
      ) : (
        tableButtons
      )}
      </div>
    </>
  );
}
