import { useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  Database,
  FileText,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Palette,
  Sliders,
  Table2,
  Trash2,
  Type,
} from 'lucide-react';
import type { ElementInspector, ElementNode, ReportSnapshot } from '../types';
import { RomInspector } from './RomInspector';

interface Props {
  report: ReportSnapshot;
  selectedId: number | null;
  inspector: ElementInspector | null;
  onSelect: (id: number) => void;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  onMutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
  onAddElement: (type: string) => Promise<void>;
  onDeleteElement: (id: number) => Promise<void>;
}

function birtToCss(s?: Record<string, string>): React.CSSProperties {
  if (!s) return {};
  const css: React.CSSProperties = {};
  if (s.backgroundColor) css.backgroundColor = s.backgroundColor;
  if (s.color) css.color = s.color;
  if (s.fontFamily) css.fontFamily = s.fontFamily;
  if (s.fontSize) css.fontSize = s.fontSize;
  if (s.fontWeight) css.fontWeight = s.fontWeight as any;
  if (s.fontStyle) css.fontStyle = s.fontStyle as any;
  if (s.textAlign) css.textAlign = s.textAlign as any;
  if (s.verticalAlign) css.verticalAlign = s.verticalAlign as any;
  if (s.paddingTop) css.paddingTop = s.paddingTop;
  if (s.paddingRight) css.paddingRight = s.paddingRight;
  if (s.paddingBottom) css.paddingBottom = s.paddingBottom;
  if (s.paddingLeft) css.paddingLeft = s.paddingLeft;
  if (s.borderTopStyle && s.borderTopStyle !== 'none')
    css.borderTop = `${s.borderTopWidth || '1px'} ${s.borderTopStyle} ${s.borderTopColor || '#94a3b8'}`;
  if (s.borderRightStyle && s.borderRightStyle !== 'none')
    css.borderRight = `${s.borderRightWidth || '1px'} ${s.borderRightStyle} ${s.borderRightColor || '#94a3b8'}`;
  if (s.borderBottomStyle && s.borderBottomStyle !== 'none')
    css.borderBottom = `${s.borderBottomWidth || '1px'} ${s.borderBottomStyle} ${s.borderBottomColor || '#94a3b8'}`;
  if (s.borderLeftStyle && s.borderLeftStyle !== 'none')
    css.borderLeft = `${s.borderLeftWidth || '1px'} ${s.borderLeftStyle} ${s.borderLeftColor || '#94a3b8'}`;
  return css;
}

export function VisualBuilder({
  report,
  selectedId,
  inspector,
  onSelect,
  onSetProperty,
  onMutateStructure,
  onAddElement,
  onDeleteElement,
}: Props) {
  const [showOutline, setShowOutline] = useState(true);
  const [inspectorHeight, setInspectorHeight] = useState(320);

  return (
    <div className="flex flex-col h-full bg-slate-950 border-r border-slate-800 min-w-0">
      {/* Palette Toolbar */}
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-800 bg-slate-900/70 shrink-0 gap-2 overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowOutline((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
              showOutline ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle Report Outline"
          >
            <Layers className="w-3.5 h-3.5" />
            Outline
          </button>
          <div className="h-4 w-px bg-slate-800 mx-1" />
          {[
            { type: 'Label', icon: Type },
            { type: 'Text', icon: FileText },
            { type: 'Data', icon: Database },
            { type: 'Grid', icon: Grid2x2 },
            { type: 'Table', icon: Table2 },
            { type: 'Image', icon: ImageIcon },
          ].map(({ type, icon: Icon }) => (
            <button
              key={type}
              onClick={() => onAddElement(type)}
              className="flex items-center gap-1 px-2 py-1 text-[11px] rounded text-slate-300 hover:bg-slate-800 hover:text-white shrink-0"
              title={`Insert ${type} into selected container (or report body)`}
            >
              <Icon className="w-3 h-3 text-blue-400" />+{type}
            </button>
          ))}
        </div>

        {selectedId && selectedId !== report.id && (
          <button
            onClick={() => onDeleteElement(selectedId)}
            className="flex items-center gap-1 px-2 py-0.5 text-[11px] rounded text-red-400 hover:bg-red-950/60 shrink-0"
            title="Delete selected element (Ctrl+Z undoable)"
          >
            <Trash2 className="w-3 h-3" />
            Delete #{selectedId}
          </button>
        )}
      </div>

      {/* Main Split: Outline + Canvas on top, Full ROM Inspector on bottom */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showOutline && (
          <div className="w-52 shrink-0 border-r border-slate-800 bg-slate-950 overflow-y-auto p-2 text-xs space-y-2.5">
            <button
              onClick={() => onSelect(report.id)}
              className={`w-full text-left px-2 py-1 rounded font-semibold truncate ${
                selectedId === report.id ? 'bg-blue-600/30 text-blue-200' : 'text-slate-200 hover:bg-slate-900'
              }`}
            >
              Report (#{report.id})
            </button>

            <OutlineSection
              title="Data Sources"
              icon={<Database className="w-3 h-3 text-emerald-400" />}
              nodes={report.dataSources}
              selectedId={selectedId}
              onSelect={onSelect}
            />
            <OutlineSection
              title="Data Sets"
              icon={<Database className="w-3 h-3 text-teal-400" />}
              nodes={report.dataSets}
              selectedId={selectedId}
              onSelect={onSelect}
            />
            <OutlineSection
              title="Parameters"
              icon={<Sliders className="w-3 h-3 text-purple-400" />}
              nodes={report.parameters}
              selectedId={selectedId}
              onSelect={onSelect}
            />
            <OutlineSection
              title="Styles"
              icon={<Palette className="w-3 h-3 text-pink-400" />}
              nodes={report.styles}
              selectedId={selectedId}
              onSelect={onSelect}
            />
            <OutlineSection
              title="Master Pages"
              icon={<FileText className="w-3 h-3 text-amber-400" />}
              nodes={report.masterPages}
              selectedId={selectedId}
              onSelect={onSelect}
            />
            <OutlineSection
              title="Body"
              icon={<Layers className="w-3 h-3 text-blue-400" />}
              nodes={report.body}
              selectedId={selectedId}
              onSelect={onSelect}
              defaultOpen
            />
          </div>
        )}

        {/* Interactive Visual Canvas */}
        <div
          className="flex-1 overflow-auto bg-slate-900/70 p-4"
          onClick={() => onSelect(report.id)}
        >
          <div className="max-w-[780px] mx-auto bg-white text-slate-900 shadow-xl rounded border border-slate-300 p-6 min-h-[420px]">
            {/* Master page header indicator */}
            {report.masterPages[0] && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(report.masterPages[0].id);
                }}
                className={`mb-3 px-2 py-1 text-[10px] rounded border border-dashed flex items-center justify-between cursor-pointer ${
                  selectedId === report.masterPages[0].id
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-300 bg-slate-50 text-slate-500 hover:border-slate-400'
                }`}
              >
                <span>
                  Master Page: {report.masterPages[0].name || 'Simple MasterPage'} (
                  {report.masterPages[0].pageType || 'us-letter'} · {report.masterPages[0].orientation || 'auto'})
                </span>
                <span>#{report.masterPages[0].id}</span>
              </div>
            )}

            {/* Report Body elements */}
            <div className="space-y-3">
              {report.body.map((node) => (
                <CanvasNode key={node.id} node={node} selectedId={selectedId} onSelect={onSelect} />
              ))}
              {report.body.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded">
                  Empty report body. Click +Label, +Grid, or +Table above to add elements.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Drag handle to resize ROM Inspector */}
      <div
        onMouseDown={(e) => {
          const startY = e.clientY;
          const startH = inspectorHeight;
          const onMove = (ev: MouseEvent) => {
            setInspectorHeight(Math.max(160, Math.min(560, startH + (startY - ev.clientY))));
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        }}
        className="h-1.5 bg-slate-900 hover:bg-blue-600/60 cursor-row-resize shrink-0 transition"
        title="Drag to resize ROM Property Inspector"
      />

      {/* Full rom.def Property Inspector */}
      <div style={{ height: inspectorHeight }} className="shrink-0 min-h-0">
        <RomInspector
          inspector={inspector}
          onSetProperty={onSetProperty}
          onMutateStructure={onMutateStructure}
        />
      </div>
    </div>
  );
}

function OutlineSection({
  title,
  icon,
  nodes,
  selectedId,
  onSelect,
  defaultOpen = false,
}: {
  title: string;
  icon: React.ReactNode;
  nodes: ElementNode[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen || nodes.length > 0 && nodes.length <= 4);
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 w-full text-left text-[11px] font-semibold text-slate-400 hover:text-slate-200 py-0.5"
      >
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        {icon}
        <span>{title}</span>
        <span className="ml-auto text-[10px] text-slate-600">{nodes.length}</span>
      </button>
      {open && (
        <div className="pl-2 mt-0.5 space-y-0.5">
          {nodes.map((n) => (
            <OutlineTreeNode key={n.id} node={n} selectedId={selectedId} onSelect={onSelect} depth={0} />
          ))}
        </div>
      )}
    </div>
  );
}

function OutlineTreeNode({
  node,
  selectedId,
  onSelect,
  depth,
}: {
  node: ElementNode;
  selectedId: number | null;
  onSelect: (id: number) => void;
  depth: number;
}) {
  const childNodes = (node.slots || []).flatMap((s) => s.children);
  const [open, setOpen] = useState(depth < 2);
  const isSelected = selectedId === node.id;
  const label =
    node.name ||
    (node.text ? `"${node.text.replace(/<[^>]+>/g, '').trim().slice(0, 22)}"` : '') ||
    node.resultSetColumn ||
    node.extensionName ||
    '';

  return (
    <div>
      <div
        onClick={() => onSelect(node.id)}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer text-[11px] ${
          isSelected ? 'bg-blue-600/35 text-blue-200 font-medium' : 'text-slate-300 hover:bg-slate-900'
        }`}
      >
        {childNodes.length > 0 ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
            className="text-slate-500 hover:text-slate-200"
          >
            {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>
        ) : (
          <span className="w-3" />
        )}
        <span className="text-slate-500 shrink-0">{node.type}</span>
        {label && <span className="truncate text-slate-300">{label}</span>}
        <span className="ml-auto text-[9px] text-slate-600 font-mono">#{node.id}</span>
      </div>
      {open && childNodes.length > 0 && (
        <div className="pl-3 border-l border-slate-800/80 ml-1.5">
          {childNodes.map((c) => (
            <OutlineTreeNode key={c.id} node={c} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

function CanvasNode({
  node,
  selectedId,
  onSelect,
}: {
  node: ElementNode;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const isSelected = selectedId === node.id;
  const ring = isSelected
    ? 'ring-2 ring-blue-600 ring-offset-1 relative'
    : 'hover:ring-1 hover:ring-blue-400/70 relative';

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(node.id);
  };

  if (node.type === 'Grid' || node.type === 'Table') {
    const slots = node.slots || [];
    const rowSlots = slots.filter((s) => ['rows', 'header', 'detail', 'footer'].includes(s.name));
    const groupSlot = slots.find((s) => s.name === 'groups');
    const colSlot = slots.find((s) => s.name === 'column');

    return (
      <div onClick={handleClick} className={`p-1.5 rounded border border-slate-300/80 bg-white ${ring}`}>
        <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1 select-none">
          <span className="font-mono font-semibold text-blue-700">
            {node.type} #{node.id} {node.dataSet ? `[${node.dataSet}]` : ''}
          </span>
          {colSlot && (
            <span className="text-slate-400">{colSlot.children.length} cols</span>
          )}
        </div>
        <table className="w-full border-collapse table-fixed" style={birtToCss(node.style)}>
          <tbody>
            {rowSlots.map((slot) =>
              slot.children.map((row) => (
                <tr
                  key={row.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(row.id);
                  }}
                  style={birtToCss(row.style)}
                  className={selectedId === row.id ? 'outline outline-2 outline-blue-500' : ''}
                >
                  {(row.slots?.[0]?.children || []).map((cell) => (
                    <td
                      key={cell.id}
                      colSpan={cell.colSpan || 1}
                      rowSpan={cell.rowSpan || 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(cell.id);
                      }}
                      style={{
                        border: '1px dashed #cbd5e1',
                        padding: '6px',
                        verticalAlign: 'top',
                        ...birtToCss(cell.style),
                      }}
                      className={`cursor-pointer ${
                        selectedId === cell.id ? 'outline outline-2 outline-blue-600' : 'hover:bg-blue-50/40'
                      }`}
                    >
                      <div className="text-[9px] text-slate-400 font-mono mb-0.5 select-none">
                        {slot.name !== 'rows' ? `${slot.name} · ` : ''}cell #{cell.id}
                      </div>
                      <div className="space-y-1">
                        {(cell.slots?.[0]?.children || []).map((child) => (
                          <CanvasNode key={child.id} node={child} selectedId={selectedId} onSelect={onSelect} />
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
              )),
            )}
            {groupSlot?.children.map((grp) =>
              (grp.slots || []).map((gs) =>
                gs.children.map((row) => (
                  <tr key={row.id} style={birtToCss(row.style)}>
                    {(row.slots?.[0]?.children || []).map((cell) => (
                      <td
                        key={cell.id}
                        colSpan={cell.colSpan || 1}
                        rowSpan={cell.rowSpan || 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(cell.id);
                        }}
                        style={{ border: '1px dashed #cbd5e1', padding: '6px', ...birtToCss(cell.style) }}
                        className={selectedId === cell.id ? 'outline outline-2 outline-blue-600' : ''}
                      >
                        <div className="text-[9px] text-amber-600 font-mono mb-0.5">group:{gs.name}</div>
                        {(cell.slots?.[0]?.children || []).map((child) => (
                          <CanvasNode key={child.id} node={child} selectedId={selectedId} onSelect={onSelect} />
                        ))}
                      </td>
                    ))}
                  </tr>
                )),
              ),
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (node.type === 'Label') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`px-1 py-0.5 rounded cursor-pointer text-sm ${ring}`}
      >
        {node.text || <span className="italic text-slate-400">(empty label)</span>}
      </div>
    );
  }

  if (node.type === 'Text' || node.type === 'TextData') {
    const plain = (node.text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`px-1.5 py-1 rounded cursor-pointer text-xs border border-slate-200/80 bg-slate-50/40 ${ring}`}
      >
        {plain || <span className="italic text-slate-400">(text block)</span>}
      </div>
    );
  }

  if (node.type === 'Data') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer text-xs bg-emerald-50 border border-emerald-300 text-emerald-900 font-mono ${ring}`}
      >
        <Database className="w-3 h-3 text-emerald-600" />
        [{node.resultSetColumn || node.name || 'data'}]
      </div>
    );
  }

  if (node.type === 'Image') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded cursor-pointer text-xs bg-slate-100 border border-slate-300 text-slate-600 ${ring}`}
      >
        <ImageIcon className="w-4 h-4 text-slate-500" />
        <span className="truncate max-w-[200px]">{node.imageName || node.uri || 'Image'}</span>
      </div>
    );
  }

  if (node.type === 'ExtendedItem') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`flex items-center gap-2 px-3 py-4 rounded cursor-pointer text-xs bg-indigo-50 border border-indigo-200 text-indigo-800 ${ring}`}
      >
        <BarChart3 className="w-4 h-4 text-indigo-600" />
        <span className="font-semibold">{node.extensionName || 'ExtendedItem'}</span>
        <span className="text-[10px] text-indigo-500 font-mono">#{node.id}</span>
      </div>
    );
  }

  return (
    <div
      onClick={handleClick}
      className={`px-2 py-1 rounded border border-slate-200 text-xs text-slate-700 cursor-pointer ${ring}`}
    >
      {node.type} #{node.id} {node.name || ''}
    </div>
  );
}
