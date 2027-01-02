// Layout adapted from Oleafly (commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { ExpressionEdit, RomProperty, RomStructMember } from '../../types';
import type { Messages } from '../../i18n';
import { ExpressionField } from '../ExpressionField';
import { HideWhen } from '../HideWhen';
import { hideSentence } from '../../lib/hide-text';
import { readFile } from '../ImagePicker';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/field';
import { IconButton } from '../ui/icon-button';
import { Select } from '../ui/select';
import { cn, FOCUS_RING } from '../../lib/cn';
import { reconcileStructEdit } from '../../lib/struct-edit';
import { romChoiceText } from '../../lib/rom-labels';

import { SuggestField, EXPRESSION_CLASS } from './SuggestField';
import { PropertyHelp } from './PropertyHelp';

/** What each kind of link uses */
const LINK_FIELDS: Record<string, string[]> = {
  none: ['linkType'],
  hyperlink: ['linkType', 'uri', 'targetWindow', 'toolTip'],
  'bookmark-link': ['linkType', 'targetBookmark', 'toolTip'],
};

/** The fields worth showing for this entry */
function usefulFields(structName: string | undefined, members: RomStructMember[], entry: Record<string, string>): RomStructMember[] {
  if (structName === 'EmbeddedImage') return members.filter((m) => m.name !== 'libReference');
  if (structName !== 'Action') return members;
  const wanted = LINK_FIELDS[entry.linkType || 'hyperlink'];
  const shown = wanted ? wanted.flatMap((name) => members.filter((m) => m.name === name)) : members;
  // A field that has a value is never hidden
  return [...shown, ...members.filter((m) => entry[m.name] && !shown.includes(m))];
}

/** The fields of a list entry. A field that holds several expressions has one "name.part" key for each. */
function entryFields(members: RomStructMember[], entry: Record<string, string>): RomStructMember[] {
  return members.flatMap((m) => {
    const parts = Object.keys(entry).filter((key) => key.startsWith(`${m.name}.`));
    if (parts.length === 0) return m.type === 'struct' ? [] : [m];
    return parts.map((key) => ({ name: key, displayName: `${m.displayName} ${key.slice(m.name.length + 1)}`, type: 'expression' }));
  });
}

export function StructPropertyRow({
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
  // The number of entries when editing started, to tell an in-place change from a removal above
  const [editCount, setEditCount] = useState(0);

  // Follow an in-place change to the same entry, but close rather than follow the wrong entry after a removal above
  const editing = editingIdx === null ? null : { index: editingIdx, base: editBase, item: editItem, count: editCount };
  const reconciled = reconcileStructEdit(items, editing);
  if (editing && !reconciled) {
    setEditingIdx(null);
    setEditItem({});
  } else if (reconciled && reconciled !== editing) {
    setEditBase(reconciled.base);
    setEditItem(reconciled.item);
  }

  function startEdit(idx: number, row: Record<string, string>) {
    setEditingIdx(idx);
    setEditItem(row);
    setEditBase(row);
    setEditCount(items.length);
  }

  async function handleAdd() {
    try {
      await onMutateStructure('add', { item: newItem });
    } catch {
      return; // The error is shown already; keep the form open and do not leave an unhandled rejection
    }
    setNewItem({});
    setAdding(false);
  }

  async function handleSaveEdit() {
    if (editingIdx === null) return;
    // Only what changed: rewriting the other fields could alter them
    const changed = Object.fromEntries(Object.entries(editItem).filter(([key, val]) => val !== (editBase[key] ?? '')));
    try {
      if (Object.keys(changed).length > 0) await onMutateStructure('update', { index: editingIdx, item: changed });
    } catch {
      return;
    }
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
    const memberExpression = (m: RomStructMember) => {
      const field = (
        <ExpressionField
          value={values[m.name] || ''}
          place={{ elementId, property: prop.name, member: m.name, index: index ?? undefined }}
          label={`${prop.displayName} · ${m.displayName}`}
          t={t}
          javascriptOnly={index === null}
          placeholder={m.name}
          onChange={(text) => setValues((prev) => ({ ...prev, [m.name]: text }))}
          onApply={(edit) => applyExpression(m.name, edit, index)}
          className={EXPRESSION_CLASS}
        />
      );
      if (prop.structName !== 'HideRule' || m.name !== 'valueExpr') return field;
      return (
        <HideWhen
          value={values[m.name] || ''}
          place={{ elementId, property: prop.name, member: m.name, index: index ?? undefined }}
          t={t}
          onChange={(text) => setValues((prev) => ({ ...prev, [m.name]: text }))}
        >
          {field}
        </HideWhen>
      );
    };
    return (
      <div className="space-y-2 rounded-card border border-border bg-raised p-2">
        <div className="max-h-56 space-y-1.5 overflow-y-auto p-0.5">
          {entryFields(usefulFields(prop.structName, members, values), values).map((m) => ({ ...m, displayName: t.data.fields[m.name] ?? m.displayName })).map((m) => (
            <div key={m.name} className={cn('grid grid-cols-[min(140px,38%)_minmax(0,1fr)] items-center gap-2', prop.structName === 'HideRule' && m.name === 'valueExpr' && 'items-start [&>span]:pt-1.5')}>
              <PropertyHelp t={t} name={m.name} type={m.type} context={prop.structName ?? prop.name} prefix={prop.name}>
                <span className="truncate text-dense text-muted-foreground">
                  {prop.structName === 'HideRule' && m.name === 'valueExpr' ? t.hide.when : m.displayName}
                </span>
              </PropertyHelp>
              <PropertyHelp t={t} name={m.name} type={m.type} context={prop.structName ?? prop.name} prefix={prop.name}>
                <div className="min-w-0">
                  {prop.structName === 'EmbeddedImage' && m.name === 'data' ? (
                    <input
                      type="file"
                      accept="image/*"
                      aria-label={t.data.imageFile}
                      className={cn('min-w-0 text-detail', FOCUS_RING)}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const data = await readFile(file);
                        setValues((prev) => ({ ...prev, data, type: file.type, name: prev.name || file.name }));
                      }}
                    />
                  ) : m.type === 'choice' && m.choices?.length ? (
                    <Select
                      value={values[m.name] || ''}
                      aria-label={m.displayName}
                      onChange={(e) => setValues((prev) => ({ ...prev, [m.name]: e.target.value }))}
                    >
                      <option value="">--</option>
                      {m.choices.map((c) => (
                        <option key={c} value={c}>
                          {prop.structName === 'HideRule' && c === 'all' ? t.hide.anywhere : romChoiceText(c, undefined, t.romChoices)}
                        </option>
                      ))}
                    </Select>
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
                    memberExpression(m)
                  ) : (
                    <Input
                      type="text"
                      value={values[m.name] || ''}
                      aria-label={m.displayName}
                      onChange={(e) => setValues((prev) => ({ ...prev, [m.name]: e.target.value }))}
                      placeholder={m.name}
                      className="font-mono"
                    />
                  )}
                </div>
              </PropertyHelp>
            </div>
          ))}
        </div>
        {prop.structName === 'HideRule' && (values.valueExpr ?? '').trim() === 'true' && (
          <p className="text-detail text-warning">{t.hideRuleAlways}</p>
        )}
        <div className="flex justify-end gap-1.5 border-t border-border-soft pt-2">
          <Button variant="ghost" size="sm" tooltip={t.cancelEntryHint} onClick={onCancel}>
            {t.cancel}
          </Button>
          <Button
            variant="primary"
            size="sm"
            tooltip={index === null ? t.addEntryHint : t.saveEntryHint}
            disabled={prop.structName === 'HideRule' && !(values.valueExpr ?? '').trim()}
            onClick={onSubmit}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-border-soft px-3 py-1.5 text-dense">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <PropertyHelp t={t} name={prop.name} type={prop.type}>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {items.length > 0 && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />}
              <span className="truncate font-medium">{prop.displayName}</span>
              <Badge>{items.length}</Badge>
            </div>
          </div>
        </PropertyHelp>
        {prop.canAdd !== false && (
          <PropertyHelp t={t} name={prop.name} type={prop.type}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditingIdx(null);
                if (!adding && prop.structName === 'Action') setNewItem({ linkType: 'hyperlink' });
                // Without an expression, BIRT ignores the rule: start from one that hides everywhere
                if (!adding && prop.structName === 'HideRule') setNewItem({ format: 'all', valueExpr: 'true' });
                setAdding((v) => !v);
              }}
            >
              <Plus aria-hidden />
              {t.add}
            </Button>
          </PropertyHelp>
        )}
      </div>

      {items.length > 0 && (
        <div className="my-1.5 space-y-1">
          {items.map((row, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex min-h-7 items-center justify-between gap-2 rounded-control border border-border bg-field pl-2 pr-0.5">
                {prop.structName === 'HideRule' ? (
                  <div className="truncate text-detail" title={row.valueExpr}>{hideSentence(row, t.hide)}</div>
                ) : (
                  <div className="truncate font-mono text-detail">
                    {Object.entries(row)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(' · ')}
                  </div>
                )}
                <div className="flex shrink-0 items-center">
                  <IconButton
                    label={t.editEntry}
                    pressed={editingIdx === idx}
                    className="size-6"
                    onClick={() => {
                      setAdding(false);
                      if (editingIdx === idx) setEditingIdx(null);
                      else startEdit(idx, row);
                    }}
                  >
                    <Pencil aria-hidden />
                  </IconButton>
                  <IconButton
                    label={t.removeEntry}
                    className="size-6 hover:text-destructive"
                    onClick={() => onMutateStructure('remove', { index: idx }).catch(() => {})}
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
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
          /Rule$/.test(prop.structName || '') ? t.addRule : t.add,
          null,
        )}
    </div>
  );
}
