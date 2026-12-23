import { useMemo, useState } from 'react';
import { Plus, RotateCcw, Search, Trash2, SlidersHorizontal } from 'lucide-react';
import type { ElementInspector, RomProperty } from '../types';

interface Props {
  inspector: ElementInspector | null;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  onMutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
}

const GROUP_ORDER = [
  'General',
  'Font & Text',
  'Border',
  'Spacing',
  'Background',
  'Page Break',
  'Visibility',
  'Highlights & Map',
  'Data & Binding',
  'Format',
  'Advanced',
];

export function RomInspector({ inspector, onSetProperty, onMutateStructure }: Props) {
  const [group, setGroup] = useState<string>('General');
  const [search, setSearch] = useState('');
  const [onlyLocal, setOnlyLocal] = useState(false);
  const [busyProp, setBusyProp] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const groups = useMemo(() => {
    if (!inspector) return [];
    const counts = new Map<string, number>();
    for (const p of inspector.properties) {
      counts.set(p.group, (counts.get(p.group) || 0) + 1);
    }
    const list = Array.from(counts.keys()).sort((a, b) => {
      const ia = GROUP_ORDER.indexOf(a);
      const ib = GROUP_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return [{ name: 'All', count: inspector.properties.length }, ...list.map((name) => ({ name, count: counts.get(name)! }))];
  }, [inspector]);

  const effectiveGroup = useMemo(() => {
    if (group === 'All' || groups.some((g) => g.name === group)) return group;
    return groups[1]?.name || 'All';
  }, [group, groups]);

  const filtered = useMemo(() => {
    if (!inspector) return [];
    const q = search.trim().toLowerCase();
    return inspector.properties.filter((p) => {
      if (onlyLocal && !p.isLocal) return false;
      if (!q && effectiveGroup !== 'All' && p.group !== effectiveGroup) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.displayName.toLowerCase().includes(q) ||
          p.group.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inspector, effectiveGroup, search, onlyLocal]);

  async function commit(propName: string, value: unknown, clear = false) {
    if (!inspector) return;
    setBusyProp(propName);
    setError(null);
    try {
      await onSetProperty(inspector.id, propName, value, clear);
    } catch (e: any) {
      setError(`${propName}: ${e.message}`);
    } finally {
      setBusyProp(null);
    }
  }

  if (!inspector) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs gap-2 p-4">
        <SlidersHorizontal className="w-5 h-5 opacity-60" />
        <span>Select any element in the Visual Canvas or Outline to inspect all BIRT rom.def properties.</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-950 border-t border-slate-800">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800 bg-slate-900/80 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-blue-600/25 text-blue-300 border border-blue-500/30">
            #{inspector.id}
          </span>
          <span className="text-xs font-semibold text-slate-100 truncate">
            {inspector.displayType || inspector.type}
            {inspector.name ? ` · ${inspector.name}` : ''}
          </span>
          <span className="text-[10px] text-slate-400">
            ({inspector.properties.length} ROM fields)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyLocal}
              onChange={(e) => setOnlyLocal(e.target.checked)}
              className="accent-blue-500"
            />
            Modified only
          </label>
          <div className="relative">
            <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${inspector.properties.length} fields...`}
              className="pl-6 pr-2 py-0.5 text-xs bg-slate-900 border border-slate-700 rounded text-slate-200 placeholder:text-slate-500 w-44 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Eclipse-like Group Tabs */}
      <div className="flex items-center gap-1 px-2 py-1 border-b border-slate-800 bg-slate-900/40 overflow-x-auto shrink-0">
        {groups.map((g) => (
          <button
            key={g.name}
            onClick={() => setGroup(g.name)}
            className={`px-2 py-0.5 text-[11px] rounded shrink-0 transition ${
              effectiveGroup === g.name && !search
                ? 'bg-blue-600 text-white font-medium'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {g.name} <span className="opacity-60">{g.count}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="px-3 py-1 text-xs bg-red-950/90 text-red-200 border-b border-red-800 shrink-0">
          {error}
        </div>
      )}

      {/* Property Grid */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
        {filtered.map((prop) => (
          <PropertyRow
            key={prop.name}
            prop={prop}
            busy={busyProp === prop.name}
            onCommit={(val, clear) => commit(prop.name, val, clear)}
            onMutateStructure={(action, opts) => onMutateStructure(inspector.id, prop.name, action, opts)}
          />
        ))}
        {filtered.length === 0 && (
          <div className="p-4 text-xs text-slate-500 text-center">No matching properties.</div>
        )}
      </div>
    </div>
  );
}

function PropertyRow({
  prop,
  busy,
  onCommit,
  onMutateStructure,
}: {
  prop: RomProperty;
  busy: boolean;
  onCommit: (val: unknown, clear?: boolean) => Promise<void>;
  onMutateStructure: (
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
}) {
  const strVal = prop.value == null ? '' : typeof prop.value === 'string' ? prop.value : '';
  const [draft, setDraft] = useState(strVal);
  const [lastPropVal, setLastPropVal] = useState(strVal);

  if (strVal !== lastPropVal) {
    setLastPropVal(strVal);
    setDraft(strVal);
  }

  if (prop.type === 'struct') {
    return (
      <StructPropertyRow
        prop={prop}
        onMutateStructure={onMutateStructure}
      />
    );
  }

  const isColor = prop.type === 'color';
  const isBool = prop.type === 'boolean';
  const hasChoices = Array.isArray(prop.choices) && prop.choices.length > 0;
  const isMultiline = prop.name === 'content' || prop.name === 'text' || prop.name === 'queryText' || prop.type === 'html';

  return (
    <div className="grid grid-cols-[170px_1fr_24px] items-center gap-2 px-3 py-1.5 text-xs hover:bg-slate-900/50">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              prop.isLocal ? 'bg-blue-400' : 'bg-slate-700'
            }`}
            title={prop.isLocal ? 'Local override' : 'Inherited / default'}
          />
          <span className={`truncate ${prop.isLocal ? 'text-slate-100 font-medium' : 'text-slate-400'}`} title={`${prop.displayName} (${prop.name})`}>
            {prop.displayName}
          </span>
        </div>
        <div className="text-[10px] text-slate-600 font-mono truncate pl-3">
          {prop.name} · {prop.type}
        </div>
      </div>

      <div className="min-w-0">
        {isBool ? (
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={prop.isReadOnly || busy}
              checked={strVal === 'true'}
              onChange={(e) => onCommit(e.target.checked)}
              className="accent-blue-500"
            />
            <span className="text-[11px] text-slate-400">{strVal === 'true' ? 'true' : 'false'}</span>
          </label>
        ) : hasChoices ? (
          <select
            disabled={prop.isReadOnly || busy}
            value={strVal}
            onChange={(e) => onCommit(e.target.value, e.target.value === '')}
            className="w-full px-2 py-1 text-xs bg-slate-900 border border-slate-700 rounded text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="">(inherit / default{prop.defaultValue ? `: ${prop.defaultValue}` : ''})</option>
            {prop.choices!.map((c) => (
              <option key={c.name} value={c.name}>
                {c.label} ({c.name})
              </option>
            ))}
          </select>
        ) : isColor ? (
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              disabled={prop.isReadOnly || busy}
              value={/^#[0-9a-fA-F]{6}$/.test(draft) ? draft : '#000000'}
              onChange={(e) => {
                setDraft(e.target.value);
                onCommit(e.target.value);
              }}
              className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer shrink-0"
            />
            <input
              type="text"
              disabled={prop.isReadOnly || busy}
              value={draft}
              placeholder={prop.defaultValue || '#RRGGBB or CSS color'}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                if (draft !== strVal) onCommit(draft, draft === '');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onCommit(draft, draft === '');
              }}
              className="flex-1 px-2 py-1 text-xs font-mono bg-slate-900 border border-slate-700 rounded text-slate-200 focus:outline-none focus:border-blue-500"
            />
          </div>
        ) : isMultiline ? (
          <textarea
            rows={2}
            disabled={prop.isReadOnly || busy}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft !== strVal) onCommit(draft, draft === '');
            }}
            className="w-full px-2 py-1 text-xs font-mono bg-slate-900 border border-slate-700 rounded text-slate-200 focus:outline-none focus:border-blue-500"
          />
        ) : (
          <input
            type="text"
            disabled={prop.isReadOnly || busy}
            value={draft}
            placeholder={
              prop.units?.length
                ? `e.g. 10pt (${prop.units.slice(0, 5).join(', ')})`
                : prop.defaultValue || ''
            }
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft !== strVal) onCommit(draft, draft === '');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onCommit(draft, draft === '');
            }}
            className="w-full px-2 py-1 text-xs font-mono bg-slate-900 border border-slate-700 rounded text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
          />
        )}
      </div>

      <div className="flex justify-end">
        {prop.isLocal && !prop.isReadOnly && (
          <button
            onClick={() => onCommit(null, true)}
            title="Clear local override (revert to inherited/default)"
            className="p-1 text-slate-500 hover:text-amber-400 rounded"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}

function StructPropertyRow({
  prop,
  onMutateStructure,
}: {
  prop: RomProperty;
  onMutateStructure: (
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
}) {
  const items = Array.isArray(prop.value) ? (prop.value as Record<string, string>[]) : [];
  const members = (prop.structMembers || []).slice(0, 6);
  const [adding, setAdding] = useState(false);
  const [newItem, setNewItem] = useState<Record<string, string>>({});

  async function handleAdd() {
    await onMutateStructure('add', { item: newItem });
    setNewItem({});
    setAdding(false);
  }

  return (
    <div className="px-3 py-2 text-xs bg-slate-900/25">
      <div className="flex items-center justify-between mb-1.5">
        <div>
          <span className="font-medium text-slate-200">{prop.displayName}</span>
          <span className="ml-1.5 text-[10px] font-mono text-slate-500">
            {prop.name} ({items.length})
          </span>
        </div>
        <button
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
        >
          <Plus className="w-3 h-3" />
          Add
        </button>
      </div>

      {items.length > 0 && (
        <div className="space-y-1 mb-1.5">
          {items.map((row, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-900 border border-slate-800 font-mono text-[11px]"
            >
              <div className="truncate text-slate-300">
                {Object.entries(row)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(' · ')}
              </div>
              <button
                onClick={() => onMutateStructure('remove', { index: idx })}
                className="text-slate-500 hover:text-red-400 shrink-0"
                title="Remove entry"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {adding && (
        <div className="p-2 rounded bg-slate-900 border border-blue-500/40 space-y-1.5">
          {members.map((m) => (
            <div key={m.name} className="grid grid-cols-[110px_1fr] items-center gap-1.5">
              <span className="text-[11px] text-slate-400 truncate">{m.displayName}</span>
              {m.choices?.length ? (
                <select
                  value={newItem[m.name] || ''}
                  onChange={(e) => setNewItem((prev) => ({ ...prev, [m.name]: e.target.value }))}
                  className="px-1.5 py-0.5 text-xs bg-slate-950 border border-slate-700 rounded text-slate-200"
                >
                  <option value="">--</option>
                  {m.choices.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={newItem[m.name] || ''}
                  onChange={(e) => setNewItem((prev) => ({ ...prev, [m.name]: e.target.value }))}
                  placeholder={m.name}
                  className="px-1.5 py-0.5 text-xs font-mono bg-slate-950 border border-slate-700 rounded text-slate-200"
                />
              )}
            </div>
          ))}
          <div className="flex justify-end gap-1.5 pt-1">
            <button onClick={() => setAdding(false)} className="px-2 py-0.5 text-[11px] text-slate-400">
              Cancel
            </button>
            <button
              onClick={handleAdd}
              className="px-2 py-0.5 text-[11px] rounded bg-blue-600 hover:bg-blue-500 text-white"
            >
              Add Rule
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
