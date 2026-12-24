import { useMemo, useRef, useState } from 'react';
import { ChevronDown, Link2, MessageSquarePlus, Pencil, Plus, RotateCcw, Search, Trash2, SlidersHorizontal } from 'lucide-react';
import { listValueOf, replaceValueOf } from '../lib/expression';
import { ignoredInPdf } from '../lib/pdf-support';
import type { ElementInspector, ExpressionEdit, RomChoice, RomProperty, RomStructMember } from '../types';
import type { Messages } from '../i18n';
import { ExpressionField } from './ExpressionField';
import { IconButton } from './ui/icon-button';

interface Props {
  inspector: ElementInspector | null;
  t: Messages;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  onMutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
  onCopyReference: (id: number) => void;
  onSendReference: (id: number) => void;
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

export function RomInspector({ inspector, t, onSetProperty, onMutateStructure, onCopyReference, onSendReference }: Props) {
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
      <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs gap-2 p-4 bg-white dark:bg-slate-950">
        <SlidersHorizontal className="w-5 h-5 opacity-60" />
        <span className="text-center">{t.selectElementHint}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/80 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-blue-600/15 dark:bg-blue-600/25 text-blue-700 dark:text-blue-300 border border-blue-500/30">
            #{inspector.id}
          </span>
          <button
            onClick={() => onCopyReference(inspector.id)}
            title={t.copyReferenceTitle}
            aria-label={t.copyReference}
            className="p-0.5 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-300"
          >
            <Link2 className="w-3 h-3" />
          </button>
          <IconButton label={t.sendToAi} onClick={() => onSendReference(inspector.id)} className="h-4 w-4 shrink-0">
            <MessageSquarePlus className="w-3 h-3" />
          </IconButton>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {inspector.displayType || inspector.type}
            {(inspector.displayLabel || inspector.name) ? ` · ${inspector.displayLabel || inspector.name}` : ''}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            ({inspector.properties.length} {t.romFields})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyLocal}
              onChange={(e) => setOnlyLocal(e.target.checked)}
              className="accent-blue-600"
            />
            {t.modifiedOnly}
          </label>
          <div className="relative">
            <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchFields.replace('{n}', String(inspector.properties.length))}
              className="pl-6 pr-2 py-0.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 w-44 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Eclipse-like Group Tabs */}
      <div className="flex items-center gap-1 px-2 py-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 overflow-x-auto shrink-0">
        {groups.map((g) => (
          <button
            key={g.name}
            onClick={() => setGroup(g.name)}
            className={`px-2 py-0.5 text-[11px] rounded shrink-0 transition ${
              effectiveGroup === g.name && !search
                ? 'bg-blue-600 text-white font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.groups[g.name] || g.name} <span className="opacity-65">{g.count}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="px-3 py-1 text-xs bg-red-50 dark:bg-red-950/90 text-red-700 dark:text-red-200 border-b border-red-200 dark:border-red-800 shrink-0">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/70">
        {filtered.map((prop) => (
          <PropertyRow
            key={`${inspector.id}.${prop.name}`}
            prop={prop}
            elementId={inspector.id}
            elementType={inspector.type}
            busy={busyProp === prop.name}
            t={t}
            onCommit={(val, clear) => commit(prop.name, val, clear)}
            onApply={(edit) => onSetProperty(inspector.id, prop.name, edit)}
            onMutateStructure={(action, opts) => onMutateStructure(inspector.id, prop.name, action, opts)}
          />
        ))}
        {filtered.length === 0 && (
          <div className="p-4 text-xs text-slate-500 text-center">{t.noMatchingProps}</div>
        )}
      </div>
    </div>
  );
}

const FIELD_CLASS =
  'px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-500';

/** The BIRT colour names, to show them in the picker. */
const COLOR_NAMES: Record<string, string> = {
  aqua: '#00ffff', black: '#000000', blue: '#0000ff', fuchsia: '#ff00ff', gray: '#808080', green: '#008000',
  lime: '#00ff00', maroon: '#800000', navy: '#000080', olive: '#808000', orange: '#ffa500', purple: '#800080',
  red: '#ff0000', silver: '#c0c0c0', teal: '#008080', white: '#ffffff', yellow: '#ffff00',
};

/** A field that takes any value and proposes the usual ones; colours also have their picker. */
function SuggestField({
  value,
  choices,
  isColor,
  disabled,
  placeholder,
  inheritLabel,
  t,
  onChange,
  onCommit,
}: {
  value: string;
  choices: RomChoice[];
  isColor: boolean;
  disabled?: boolean;
  placeholder?: string;
  inheritLabel: string;
  t: Messages;
  onChange: (text: string) => void;
  onCommit?: (text: string) => void;
}) {
  const colorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : (COLOR_NAMES[value.toLowerCase()] ?? '#000000');
  const pick = (text: string) => {
    onChange(text);
    onCommit?.(text);
  };

  return (
    <div className="flex items-center gap-1.5">
      {isColor && (
        <input
          type="color"
          disabled={disabled}
          value={hex}
          aria-label={t.pickColor}
          onChange={(e) => {
            const color = e.target.value;
            onChange(color);
            // Dragging in the picker sends dozens of colours: keep one change, one undo step
            clearTimeout(colorTimer.current);
            colorTimer.current = setTimeout(() => onCommit?.(color), 350);
          }}
          className="w-6 h-6 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer shrink-0"
        />
      )}
      <input
        type="text"
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onCommit?.(value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onCommit?.(value);
        }}
        className={`flex-1 min-w-0 ${FIELD_CLASS}`}
      />
      {/* Not a datalist: it would only propose what matches the value already there */}
      <span className="relative shrink-0 w-6 h-6 flex items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-500 focus-within:border-blue-500">
        <ChevronDown className="w-3 h-3" />
        <select
          disabled={disabled}
          value="?"
          onChange={(e) => pick(e.target.value)}
          aria-label={t.suggestedValues}
          title={t.suggestedValues}
          className="absolute inset-0 w-full opacity-0 cursor-pointer text-slate-900 dark:text-slate-200 bg-white dark:bg-slate-900"
        >
          <option value="?" hidden />
          <option value="">{inheritLabel}</option>
          {choices.map((c) => (
            <option key={c.name} value={c.name}>
              {c.label === c.name ? c.name : `${c.label} (${c.name})`}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}

function PropertyRow({
  prop,
  elementId,
  elementType,
  busy,
  t,
  onCommit,
  onApply,
  onMutateStructure,
}: {
  prop: RomProperty;
  elementId: number;
  elementType: string;
  busy: boolean;
  t: Messages;
  onCommit: (val: unknown, clear?: boolean) => Promise<void>;
  onApply: (edit: ExpressionEdit) => Promise<void>;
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
    return <StructPropertyRow prop={prop} elementId={elementId} t={t} onMutateStructure={onMutateStructure} />;
  }

  const isColor = prop.type === 'color';
  const inheritLabel = prop.defaultValue ? `${t.inheritDefault}: ${prop.defaultValue}` : t.inheritDefault;
  const isBool = prop.type === 'boolean';
  const hasChoices = Array.isArray(prop.choices) && prop.choices.length > 0;
  const isMultiline = prop.name === 'content' || prop.name === 'text' || prop.name === 'queryText' || prop.type === 'html';

  return (
    <div className="grid grid-cols-[175px_1fr_24px] items-center gap-2 px-3 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-900/50">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              prop.isLocal ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          />
          <span
            className={`truncate ${
              prop.isLocal ? 'text-slate-900 dark:text-slate-100 font-medium' : 'text-slate-600 dark:text-slate-400'
            }`}
            title={`${prop.displayName} (${prop.name})`}
          >
            {prop.displayName}
          </span>
          {ignoredInPdf(elementType, prop.name) && (
            <span
              title={t.romNotInPdfTip}
              className="shrink-0 px-1 text-[9px] leading-4 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
            >
              {t.romNotInPdf}
            </span>
          )}
        </div>
        <div className="text-[10px] text-slate-400 dark:text-slate-600 font-mono truncate pl-3">
          {prop.name} · {prop.type}
        </div>
      </div>

      <div className="min-w-0">
        {prop.type === 'expression' ? (
          <ExpressionField
            value={draft}
            place={{ elementId, property: prop.name }}
            label={prop.displayName}
            t={t}
            disabled={prop.isReadOnly}
            placeholder={prop.defaultValue || ''}
            onChange={setDraft}
            onCommit={() => {
              if (draft !== strVal && !busy) onCommit(draft, draft === '');
            }}
            onApply={onApply}
            className={FIELD_CLASS}
          />
        ) : isBool ? (
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={prop.isReadOnly || busy}
              checked={strVal === 'true'}
              onChange={(e) => onCommit(e.target.checked)}
              className="accent-blue-600"
            />
            <span className="text-[11px] text-slate-500 dark:text-slate-400">{strVal === 'true' ? 'true' : 'false'}</span>
          </label>
        ) : prop.type === 'choice' && hasChoices ? (
          <select
            disabled={prop.isReadOnly || busy}
            value={strVal}
            onChange={(e) => onCommit(e.target.value, e.target.value === '')}
            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="">{inheritLabel}</option>
            {prop.choices!.map((c) => (
              <option key={c.name} value={c.name}>
                {c.label} ({c.name})
              </option>
            ))}
          </select>
        ) : hasChoices || isColor ? (
          <SuggestField
            value={draft}
            choices={prop.choices || []}
            isColor={isColor}
            disabled={prop.isReadOnly || busy}
            placeholder={prop.defaultValue || (isColor ? '#RRGGBB' : '')}
            inheritLabel={inheritLabel}
            t={t}
            onChange={setDraft}
            onCommit={(text) => {
              if (text !== strVal) onCommit(text, text === '');
            }}
          />
        ) : isMultiline ? (
          <div className="space-y-1">
            <textarea
              rows={2}
              disabled={prop.isReadOnly || busy}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                if (draft !== strVal) onCommit(draft, draft === '');
              }}
              className={`w-full ${FIELD_CLASS}`}
            />
            {prop.name === 'content' &&
              listValueOf(draft).map((part, i) => (
                <ExpressionField
                  key={i}
                  value={part.expression}
                  place={{ elementId, property: prop.name }}
                  label={`${t.exprValuePart} ${i + 1}`}
                  t={t}
                  javascriptOnly
                  disabled={prop.isReadOnly}
                  onChange={(text) => setDraft(replaceValueOf(draft, i, text))}
                  onCommit={() => {
                    if (draft !== strVal && !busy) onCommit(draft);
                  }}
                  onApply={(edit) => onApply({ ...edit, value: replaceValueOf(draft, i, edit.value) })}
                  className={FIELD_CLASS}
                />
              ))}
          </div>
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
            className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
          />
        )}
      </div>

      <div className="flex justify-end">
        {prop.isLocal && !prop.isReadOnly && (
          <button
            onClick={() => onCommit(null, true)}
            title={t.clearOverride}
            className="p-1 text-slate-400 hover:text-amber-500 rounded"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}

/** The fields of a list entry. A field that holds several expressions has one "name.part" key for each. */
function entryFields(members: RomStructMember[], entry: Record<string, string>): RomStructMember[] {
  return members.flatMap((m) => {
    const parts = Object.keys(entry).filter((key) => key.startsWith(`${m.name}.`));
    if (parts.length === 0) return m.type === 'struct' ? [] : [m];
    return parts.map((key) => ({ name: key, displayName: `${m.displayName} ${key.slice(m.name.length + 1)}`, type: 'expression' }));
  });
}

function StructPropertyRow({
  prop,
  elementId,
  t,
  onMutateStructure,
}: {
  prop: RomProperty;
  elementId: number;
  t: Messages;
  onMutateStructure: (
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
}) {
  const items = Array.isArray(prop.value) ? (prop.value as Record<string, string>[]) : [];
  const members = prop.structMembers || [];
  const [adding, setAdding] = useState(false);
  const [newItem, setNewItem] = useState<Record<string, string>>({});
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editItem, setEditItem] = useState<Record<string, string>>({});
  // The entry as the report has it, to tell what the form changed
  const [editBase, setEditBase] = useState<Record<string, string>>({});

  const current = editingIdx === null ? undefined : items[editingIdx];
  if (current && JSON.stringify(current) !== JSON.stringify(editBase)) {
    // Changed elsewhere (builder, undo): follow it, except for the text being typed
    setEditBase(current);
    setEditItem((prev) => ({
      ...current,
      ...Object.fromEntries(Object.entries(prev).filter(([key, val]) => val !== (editBase[key] ?? ''))),
    }));
  }

  async function handleAdd() {
    await onMutateStructure('add', { item: newItem });
    setNewItem({});
    setAdding(false);
  }

  async function handleSaveEdit() {
    if (editingIdx === null) return;
    // Only what changed: rewriting the other fields could alter them
    const changed = Object.fromEntries(Object.entries(editItem).filter(([key, val]) => val !== (editBase[key] ?? '')));
    if (Object.keys(changed).length > 0) await onMutateStructure('update', { index: editingIdx, item: changed });
    setEditingIdx(null);
    setEditItem({});
  }

  /** The builder writes its field at once in an existing entry, and fills the form of a new one. */
  async function applyExpression(member: string, edit: ExpressionEdit, index: number | null) {
    const setForm = index === null ? setNewItem : setEditItem;
    // Emptying one value of a list moves the next ones: leave it to the form, which saves them together
    const isListValue = /\.\d+$/.test(member);
    if (index !== null && !(isListValue && edit.value === '')) {
      await onMutateStructure('update', { index, item: { [member]: edit } });
    }
    setForm((prev) => ({ ...prev, [member]: edit.value }));
  }

  function renderMemberForm(
    values: Record<string, string>,
    setValues: React.Dispatch<React.SetStateAction<Record<string, string>>>,
    onSubmit: () => void,
    onCancel: () => void,
    submitLabel: string,
    index: number | null,
  ) {
    return (
      <div className="p-2 rounded bg-white dark:bg-slate-900 border border-blue-500/40 space-y-1.5">
        <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
          {entryFields(members, values).map((m) => (
            <div key={m.name} className="grid grid-cols-[120px_1fr] items-center gap-1.5">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate" title={`${m.displayName} (${m.name})`}>
                {m.displayName}
              </span>
              {m.type === 'choice' && m.choices?.length ? (
                <select
                  value={values[m.name] || ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [m.name]: e.target.value }))}
                  className="px-1.5 py-0.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200"
                >
                  <option value="">--</option>
                  {m.choices.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              ) : m.choices?.length || m.type === 'color' ? (
                <SuggestField
                  value={values[m.name] || ''}
                  choices={(m.choices || []).map((c) => ({ name: c, label: c }))}
                  isColor={m.type === 'color'}
                  placeholder={m.name}
                  inheritLabel={t.inheritDefault}
                  t={t}
                  onChange={(text) => setValues((prev) => ({ ...prev, [m.name]: text }))}
                />
              ) : m.type === 'expression' ? (
                <ExpressionField
                  value={values[m.name] || ''}
                  place={{ elementId, property: prop.name, member: m.name, index: index ?? undefined }}
                  label={`${prop.displayName} · ${m.displayName}`}
                  t={t}
                  javascriptOnly={index === null}
                  placeholder={m.name}
                  onChange={(text) => setValues((prev) => ({ ...prev, [m.name]: text }))}
                  onApply={(edit) => applyExpression(m.name, edit, index)}
                  className="px-1.5 py-0.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200"
                />
              ) : (
                <input
                  type="text"
                  value={values[m.name] || ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [m.name]: e.target.value }))}
                  placeholder={m.name}
                  className="px-1.5 py-0.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200"
                />
              )}
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
          <button onClick={onCancel} className="px-2 py-0.5 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            {t.cancel}
          </button>
          <button
            onClick={onSubmit}
            className="px-2 py-0.5 text-[11px] rounded bg-blue-600 hover:bg-blue-500 text-white"
          >
            {submitLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 py-2 text-xs bg-slate-50/70 dark:bg-slate-900/25">
      <div className="flex items-center justify-between mb-1.5">
        <div>
          <span className="font-medium text-slate-900 dark:text-slate-200">{prop.displayName}</span>
          <span className="ml-1.5 text-[10px] font-mono text-slate-500">
            {prop.name} ({items.length})
          </span>
        </div>
        <button
          onClick={() => {
            setEditingIdx(null);
            // Without an expression, BIRT ignores the rule: start from one that hides everywhere
            if (!adding && prop.structName === 'HideRule') setNewItem({ format: 'all', valueExpr: 'true' });
            setAdding((v) => !v);
          }}
          className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
        >
          <Plus className="w-3 h-3" />
          {t.add}
        </button>
      </div>

      {items.length > 0 && (
        <div className="space-y-1 mb-1.5">
          {items.map((row, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px]">
                <div className="truncate text-slate-700 dark:text-slate-300">
                  {Object.entries(row)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(' · ')}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => {
                      setAdding(false);
                      if (editingIdx === idx) {
                        setEditingIdx(null);
                      } else {
                        setEditingIdx(idx);
                        setEditItem(row);
                        setEditBase(row);
                      }
                    }}
                    className="text-slate-400 hover:text-blue-500"
                    title={t.editEntry}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => onMutateStructure('remove', { index: idx })}
                    className="text-slate-400 hover:text-red-500"
                    title={t.removeEntry}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {editingIdx === idx &&
                renderMemberForm(
                  editItem,
                  setEditItem,
                  handleSaveEdit,
                  () => setEditingIdx(null),
                  t.saveEntry,
                  idx,
                )}
            </div>
          ))}
        </div>
      )}

      {adding &&
        renderMemberForm(
          newItem,
          setNewItem,
          handleAdd,
          () => setAdding(false),
          t.addRule,
          null,
        )}
    </div>
  );
}
