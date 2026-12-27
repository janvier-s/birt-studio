// Layout adapted from Oleafly (commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ListFilter, Sparkles, MoreHorizontal, Pencil, Plus, RotateCcw, Search, Trash2, SlidersHorizontal, ChevronRight, MessageSquarePlus } from 'lucide-react';
import { listValueOf, replaceValueOf } from '../lib/expression';
import { ignoredInPdf } from '../lib/pdf-support';
import { shortSize } from '../lib/numbers';
import type { ElementInspector, ExpressionEdit, RomChoice, RomProperty, RomStructMember, ValueOrigin } from '../types';
import type { Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { originNote } from '../lib/style-form';
import { propertyGroup, sizeExamples } from '../lib/workbench-edit';
import { isValueFormat } from '../lib/value-format';
import { ExpressionField } from './ExpressionField';
import { FontWarning } from './FontWarning';
import { ConnectionTest } from './ConnectionTest';
import { HideWhen } from './HideWhen';
import { hideSentence } from '../lib/hide-text';
import { ImagePicker, notAPicture, readFile } from './ImagePicker';
import { ValueFormatField } from './ValueFormatField';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { CONTROL_CLASS, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { Menu } from './ui/menu';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { SegmentedControl } from './ui/segmented-control';
import { Select } from './ui/select';
import { cn, FOCUS_RING } from '../lib/cn';
import { reconcileStructEdit } from '../lib/struct-edit';
import { propertyTarget } from '../lib/annotations';
import { multiText } from '../lib/multi-annot-text';
import { Pin } from './PdfNotes';
import { useReportNotes } from './ReportNotes';

interface Props {
  /** False: only the title line is shown */
  open?: boolean;
  onToggle?: () => void;
  inspector: ElementInspector | null;
  /** What the element is, in the language of the interface */
  kind: string;
  t: Messages;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  onMutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
  onSendReference: (id: number) => void;
  /** The names an element can take as its style, and what can be done with them */
  styles?: string[];
  canEditStyle?: (name: string) => boolean;
  onEditStyle?: (name: string) => void;
  onNewStyle?: () => void;
  onSelectSource?: (id: number) => void;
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

export function RomInspector({ inspector, kind, t, onSetProperty, onMutateStructure, onSendReference, open = true, onToggle, styles, canEditStyle, onEditStyle, onNewStyle, onSelectSource }: Props) {
  const [group, setGroup] = useState<string>('General');
  const [search, setSearch] = useState('');
  // In a narrow panel the search is an icon that opens the field
  const [searching, setSearching] = useState(false);
  const [onlyLocal, setOnlyLocal] = useState(false);
  const [busyProp, setBusyProp] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The search and the error belong to the element they were made on
  const [shownId, setShownId] = useState(inspector?.id);
  if (inspector?.id !== shownId) {
    setShownId(inspector?.id);
    setSearch('');
    setSearching(false);
    setError(null);
  }
  function pickGroup(name: string) {
    setGroup(name);
    setSearch('');
  }

  // Names in the language of the interface, for the rows, the search and the labels of the fields
  const properties = useMemo(
    () =>
      (inspector?.properties ?? []).map((p) => ({
        ...p,
        displayName: t.romLabels[p.name] ?? p.displayName,
        group: propertyGroup(p),
      })),
    [inspector, t],
  );

  const groups = useMemo(() => {
    if (!properties.length) return [];
    const counts = new Map<string, number>();
    for (const p of properties) {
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
    return [{ name: 'All', count: properties.length }, ...list.map((name) => ({ name, count: counts.get(name)! }))];
  }, [properties]);

  const effectiveGroup = useMemo(() => {
    if (group === 'All' || groups.some((g) => g.name === group)) return group;
    return groups[1]?.name || 'All';
  }, [group, groups]);

  const filtered = useMemo(() => {
    if (!inspector) return [];
    const q = search.trim().toLowerCase();
    return properties.filter((p) => {
      if (onlyLocal && !p.isLocal) return false;
      if (!q && effectiveGroup !== 'All' && p.group !== effectiveGroup) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.displayName.toLowerCase().includes(q) ||
          (t.groups[p.group] || p.group).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inspector, properties, effectiveGroup, search, onlyLocal, t]);

  // A note asked from the list: its property is brought into view
  const { notes, asked, taken, write, edit, dismiss } = useReportNotes();
  useEffect(() => dismiss(inspector?.id ?? -1), [inspector?.id]);
  const rows = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asked?.surface !== 'property' || inspector?.id !== asked.elementId || !open) return;
    const property = properties.find((p) => p.name === asked.propertyName);
    if (!property) return taken();
    setSearch('');
    setOnlyLocal(false);
    setGroup(property.group);
    // Once its group is drawn, and the panel open
    const timer = setTimeout(() => {
      taken();
      const row = rows.current?.querySelector(`[data-property="${CSS.escape(asked.propertyName)}"]`);
      row?.scrollIntoView({ block: 'center' });
      if (row) edit(notes.find((note) => note.id === asked.id) ?? asked, row.getBoundingClientRect());
    }, 60);
    return () => clearTimeout(timer);
  }, [asked, inspector, open]);

  /** The answer of BIRT to a bad size is in English and names an internal field */
  function refusal(propName: string, message: string): string {
    const property = properties.find((p) => p.name === propName);
    if (property?.type !== 'dimension') return `${property?.displayName ?? propName}: ${message}`;
    const text = t.romBadSize;
    return fill(text, { label: property.displayName, examples: sizeExamples(property.units) });
  }

  async function commit(propName: string, value: unknown, clear = false) {
    if (!inspector) return;
    setBusyProp(propName);
    setError(null);
    try {
      await onSetProperty(inspector.id, propName, value, clear);
    } catch (e: any) {
      setError(refusal(propName, e.message));
    } finally {
      setBusyProp(null);
    }
  }

  /** A refused change of a list is shown here; the caller still gets the error, to keep its form open */
  async function mutate(propName: string, ...change: [action: 'add' | 'update' | 'remove', opts: { index?: number; item?: Record<string, unknown> }]) {
    setError(null);
    try {
      await onMutateStructure(inspector!.id, propName, ...change);
    } catch (e: any) {
      const known = {
        FIELD_REQUIRED: t.data.fieldRequired,
        FILE_NOT_FOUND: t.data.fileNotFound,
        IMAGE_TYPE: notAPicture(t),
      }[String(e.code)];
      setError(`${t.romLabels[propName] ?? propName}: ${known ? fill(known, { detail: e.detail || '' }) : e.message}`);
      throw e;
    }
  }

  /** Puts the picture into the BIRT and shows it here. A refusal is shown by `mutate`. */
  async function pickImage(picture: { name: string; data: string }) {
    setBusyProp('images');
    await mutate('images', 'add', { item: picture }).catch(() => {});
    setBusyProp(null);
  }

  if (!inspector) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 bg-background p-4 text-dense text-muted-foreground">
        <SlidersHorizontal aria-hidden className="size-5 opacity-60" />
        <span className="text-center">{t.selectElementHint}</span>
      </div>
    );
  }

  const name = inspector.displayLabel || inspector.name;
  const title = `${kind}${name ? ` · ${name}` : ''}`;

  return (
    <div data-tour="properties" className={cn('@container flex h-full flex-col overflow-y-auto bg-background text-foreground', !open && '[&>*:not(:first-child)]:hidden')}>
      <div className="flex h-9 shrink-0 items-center gap-x-1.5 border-b border-border px-2">
        <IconButton label={t.romProperties} aria-expanded={open} onClick={onToggle}>
          {open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
        </IconButton>
        <h3 className={cn('m-0 hidden @min-[560px]:block', SECTION_TITLE_CLASS)}>{t.romProperties}</h3>
        <Badge className={cn('min-w-0 shrink truncate font-mono', searching && '@max-[560px]:hidden')} title={`${title} · ${inspector.properties.length} ${t.romFields}`}>
          {kind} #{inspector.id}
        </Badge>
        <div className={cn('flex shrink-0 items-center', searching && '@max-[560px]:hidden')}>
          <IconButton label={t.sendToAi} onClick={() => onSendReference(inspector.id)}>
            <Sparkles aria-hidden />
          </IconButton>
        </div>
        <span className={cn('min-w-0 flex-1 truncate text-detail text-muted-foreground', searching && '@max-[560px]:hidden')} title={title}>
          {name}
        </span>
        <IconButton
          label={t.searchFields.replace('{n}', String(inspector.properties.length))}
          aria-expanded={searching}
          className="@min-[560px]:hidden"
          onClick={() => {
            setSearching((v) => !v);
            setSearch('');
          }}
        >
          <Search aria-hidden />
        </IconButton>
        <div data-tour="properties-search" className={cn('relative w-48 min-w-28 shrink @max-[560px]:order-1 @max-[560px]:w-auto @max-[560px]:flex-1', !searching && !search && '@max-[560px]:hidden')}>
          <Search aria-hidden className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            key={String(searching)}
            autoFocus={searching}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              setSearch('');
              setSearching(false);
            }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t.searchFields.replace('{n}', String(inspector.properties.length))}
            placeholder={t.searchFields.replace('{n}', String(inspector.properties.length))}
            className="pl-7"
          />
        </div>
      </div>

      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-2">
        <GroupBar groups={groups} value={search ? '' : effectiveGroup} onChange={pickGroup} t={t} />
        <IconButton label={t.modifiedOnly} pressed={onlyLocal} onClick={() => setOnlyLocal((v) => !v)} className={cn(onlyLocal && 'text-primary')}>
          <ListFilter aria-hidden />
        </IconButton>
      </div>

      {error && (
        <div role="alert" className="shrink-0 border-b border-border bg-destructive/10 px-3 py-1 text-detail text-destructive">
          {error}
        </div>
      )}

      <div ref={rows} className="min-h-24 flex-1 overflow-y-auto">
        {inspector.type === 'Image' && !search && !onlyLocal && ['General', 'All'].includes(effectiveGroup) && (
          <div className="flex min-h-9 items-center gap-2 border-b border-border px-3 py-1">
            <ImagePicker t={t} disabled={!!busyProp} onPick={pickImage} />
            <span className="min-w-0 truncate text-dense text-muted-foreground">
              {properties.find((p) => p.name === 'source')?.value === 'embed' && String(properties.find((p) => p.name === 'imageName')?.value ?? '')}
            </span>
          </div>
        )}
        {inspector.type === 'OdaDataSource' && properties.some((p) => p.name === 'odaURL') && !search && !onlyLocal && ['General', 'All'].includes(effectiveGroup) && (
          <div className="flex min-h-9 items-center border-b border-border px-3 py-1.5">
            <ConnectionTest t={t} source={{ id: inspector.id }} watch={`${inspector.id} ${properties.map((p) => p.value).join('\n')}`} />
          </div>
        )}
        {filtered.map((prop) => (
          <div key={`${inspector.id}.${prop.name}`} data-property={prop.name} className="group/note relative">
          <PropertyRow
            prop={prop}
            elementId={inspector.id}
            elementType={inspector.type}
            busy={busyProp === prop.name}
            t={t}
            onCommit={(val, clear) => commit(prop.name, val, clear)}
            onApply={(edit) => onSetProperty(inspector.id, prop.name, edit)}
            onMutateStructure={(action, opts) => mutate(prop.name, action, opts)}
            styleField={
              prop.name === 'style' && styles ? (
                <StyleField value={String(prop.value ?? '')} styles={styles} label={prop.displayName} disabled={prop.isReadOnly || busyProp === prop.name} canEdit={!!canEditStyle?.(String(prop.value ?? ''))} onEdit={onEditStyle} onNew={onNewStyle} onPick={(name) => commit('style', name, !name)} t={t} />
              ) : undefined
            }
            onSelectSource={onSelectSource}
          />
          {/* Over the end of the name, whatever the field beside it */}
          <span className="absolute left-[calc(12px+min(210px,40%))] top-1.5 flex -translate-x-full items-center gap-0.5 rounded-control group-hover/note:bg-background @max-3xs:left-full @max-3xs:pr-3">
            <IconButton
              label={multiText().notes.property}
              className="size-6 opacity-0 focus-visible:opacity-100 group-hover/note:opacity-100"
              onClick={(e) => write(propertyTarget(inspector.id, prop.name, prop.displayName, prop.value), e.currentTarget.getBoundingClientRect())}
            >
              <MessageSquarePlus aria-hidden />
            </IconButton>
            {notes.map((note) => note.surface === 'property' && note.elementId === inspector.id && note.propertyName === prop.name && note.state !== 'done' && (
              <button key={note.id} type="button" title={note.text} aria-label={multiText().notes.editing(note.n)} onClick={(e) => edit(note, e.currentTarget.getBoundingClientRect())} className={cn('cursor-pointer rounded-full', FOCUS_RING)}>
                <Pin n={note.n} state={note.state} by={note.by} />
              </button>
            ))}
          </span>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="p-4 text-center text-dense text-muted-foreground">{t.noMatchingProps}</div>
        )}
      </div>
    </div>
  );
}

/** The property groups on one line: those that do not fit go into the "..." menu. */
function GroupBar({
  groups,
  value,
  onChange,
  t,
}: {
  groups: { name: string; count: number }[];
  value: string;
  onChange: (group: string) => void;
  t: Messages;
}) {
  const room = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ room: number; items: number[] }>({ room: 0, items: [] });

  // The ruler also changes size when the font arrives or the language changes
  useLayoutEffect(() => {
    const measure = () =>
      setSize({
        room: room.current!.clientWidth,
        items: Array.from(ruler.current!.children, (c) => (c as HTMLElement).offsetWidth),
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(room.current!);
    observer.observe(ruler.current!);
    return () => observer.disconnect();
  }, [groups, t]);

  const label = (name: string) => t.groups[name] || name;
  // 4px of padding in the control, 2px between options, 30px for the "..." button
  const total = size.items.reduce((sum, w) => sum + w + 2, 2);
  let visible = groups;
  // Too narrow even for the chosen group and the "..." button: everything goes into the menu
  function chosenAlone() {
    const w = size.items[groups.findIndex((g) => g.name === value)];
    return w === undefined ? 0 : w + 40;
  }
  if (chosenAlone() > size.room) {
    visible = [];
  } else if (total > size.room) {
    let free = size.room - 34;
    const chosen = groups.findIndex((g) => g.name === value);
    if (chosen >= 0) free -= size.items[chosen] + 2;
    let fits = true;
    visible = groups.filter((_, i) => {
      if (i === chosen) return true;
      fits = fits && size.items[i] + 2 <= free;
      if (fits) free -= size.items[i] + 2;
      return fits;
    });
  }
  const hidden = groups.filter((g) => !visible.includes(g));

  return (
    <div ref={room} className="relative flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden py-1">
      <div ref={ruler} aria-hidden className="invisible absolute left-0 top-0 flex w-max">
        {groups.map((g) => (
          <span key={g.name} className="whitespace-nowrap px-2.5 text-dense font-medium">
            {label(g.name)}
          </span>
        ))}
      </div>
      {visible.length > 0 && (
        <SegmentedControl
          label={t.romGroups}
          value={value}
          onValueChange={onChange}
          options={visible.map((g) => ({ value: g.name, label: label(g.name), tooltip: `${g.count} ${t.romFields}` }))}
          className="whitespace-nowrap"
        />
      )}
      {hidden.length > 0 && (
        <Menu
          entries={hidden.map((g) => ({ id: g.name, label: label(g.name), shortcut: String(g.count), onSelect: () => onChange(g.name) }))}
          trigger={
            <IconButton label={t.moreGroups}>
              <MoreHorizontal aria-hidden />
            </IconButton>
          }
        />
      )}
    </div>
  );
}

const EXPRESSION_CLASS = cn(CONTROL_CLASS, 'font-mono');

/** A text of several lines, in the look of the fields. */
const AREA_CLASS = cn(CONTROL_CLASS, 'h-auto py-1 font-mono');

/** An invisible native control laid over an icon or a swatch, which shows the focus for it. */
const OVERLAY_HOST =
  'absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded has-focus-visible:outline-2 has-focus-visible:outline-solid has-focus-visible:outline-ring';

const ROW_CLASS =
  'grid min-h-9 grid-cols-[min(210px,40%)_minmax(0,1fr)_28px] items-center gap-2.5 border-b border-border-soft px-3 py-1 text-dense @max-3xs:flex @max-3xs:flex-col @max-3xs:items-stretch @max-3xs:gap-1';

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
  warning,
  onChange,
  onCommit,
}: {
  warning?: React.ReactNode;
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
  const [editing, setEditing] = useState(false);
  const colorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const named = COLOR_NAMES[value.toLowerCase()];
  const known = /^#[0-9a-fA-F]{6}$/.test(value) ? value : named;
  const pick = (text: string) => {
    onChange(text);
    onCommit?.(text);
  };

  return (
    <div className="min-w-0"><div className="relative min-w-0">
      {isColor && (
        <span className={cn(OVERLAY_HOST, 'left-2 size-3.5 border border-border')} style={{ background: known }}>
          <input
            type="color"
            disabled={disabled}
            value={known ?? '#000000'}
            aria-label={t.pickColor}
            title={t.pickColor}
            onChange={(e) => {
              const color = e.target.value;
              onChange(color);
              // Dragging in the picker sends dozens of colours: keep one change, one undo step
              clearTimeout(colorTimer.current);
              colorTimer.current = setTimeout(() => onCommit?.(color), 350);
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </span>
      )}
      <Input
        type="text"
        disabled={disabled}
        value={editing ? value : shortSize(value, document.documentElement.lang)}
        placeholder={placeholder}
        onFocus={() => setEditing(true)}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          setEditing(false);
          onCommit?.(value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onCommit?.(value);
        }}
        className={cn('pr-8', isColor && 'pl-7.5')}
      />
      {/* Not a datalist: it would only propose what matches the value already there */}
      <span className={cn(OVERLAY_HOST, 'right-1 size-5 text-muted-foreground')}>
        <ChevronDown aria-hidden className="size-3.5" />
        <select
          disabled={disabled}
          value="?"
          onChange={(e) => pick(e.target.value)}
          aria-label={t.suggestedValues}
          title={t.suggestedValues}
          className="absolute inset-0 w-full cursor-pointer bg-field text-foreground opacity-0"
        >
          <option value="?" hidden />
          <option value="">{inheritLabel}</option>
          {choices.map((c) => (
            <option key={c.name} value={c.name}>
              {(t.romChoices[c.name] ?? c.label) === c.name ? c.name : `${t.romChoices[c.name] ?? c.label} (${c.name})`}
            </option>
          ))}
        </select>
      </span>
    </div>{warning}</div>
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
  styleField,
  onSelectSource,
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
  /** Drawn instead of the usual field */
  styleField?: ReactNode;
  onSelectSource?: (id: number) => void;
}) {
  const strVal = prop.value == null ? '' : typeof prop.value === 'string' ? prop.value : '';
  const [draft, setDraft] = useState(strVal);
  const [lastPropVal, setLastPropVal] = useState(strVal);
  // A long size is shown rounded, and whole while it is edited
  const [editing, setEditing] = useState(false);

  if (strVal !== lastPropVal) {
    setLastPropVal(strVal);
    setDraft(strVal);
  }

  if (prop.type === 'struct' && isValueFormat(prop.structName)) {
    const [entry] = Array.isArray(prop.value) ? (prop.value as Record<string, string>[]) : [];
    return (
      <div className={ROW_CLASS}>
        <div className="flex min-w-0 items-center gap-1.5" title={`${prop.displayName} (${prop.name})`}>
          {entry && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />}
          <span className={cn('truncate', entry && 'font-medium')}>{prop.displayName}</span>
        </div>
        <ValueFormatField
          structName={prop.structName!}
          label={prop.displayName}
          entry={entry}
          disabled={prop.isReadOnly || busy}
          t={t}
          onSet={(item) => onMutateStructure('add', { item })}
          onClear={() => onMutateStructure('remove', { index: 0 })}
        />
        <div className="flex justify-end">
          {entry && prop.isLocal && (
            <IconButton label={t.clearOverride} onClick={() => onMutateStructure('remove', { index: 0 }).catch(() => {})}>
              <RotateCcw aria-hidden />
            </IconButton>
          )}
        </div>
      </div>
    );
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
    <div className={ROW_CLASS}>
      <div className="min-w-0 leading-4" title={`${prop.displayName} (${prop.name} · ${prop.type})`}>
        <div className="flex items-center gap-1.5">
          {prop.isLocal && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />}
          <span className={cn('truncate', prop.isLocal && 'font-medium')}>{prop.displayName}</span>
          {ignoredInPdf(elementType, prop.name) && (
            <Badge tone="warning" title={t.romNotInPdfTip}>
              {t.romNotInPdf}
            </Badge>
          )}
        </div>
      </div>

      <div className="min-w-0">
        {styleField ? styleField : prop.type === 'expression' ? (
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
            className={EXPRESSION_CLASS}
          />
        ) : isBool ? (
          <label className="inline-flex h-7 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              disabled={prop.isReadOnly || busy}
              checked={strVal === 'true'}
              onChange={(e) => onCommit(e.target.checked)}
              aria-label={prop.displayName}
              className={cn('size-4 cursor-pointer accent-primary', FOCUS_RING)}
            />
            <span className="font-mono text-detail text-muted-foreground">{strVal === 'true' ? 'true' : 'false'}</span>
          </label>
        ) : prop.type === 'choice' && hasChoices ? (
          <Select
            disabled={prop.isReadOnly || busy}
            value={strVal}
            aria-label={prop.displayName}
            className={cn(strVal === '' && '[&>select]:text-muted-foreground')}
            onChange={(e) => onCommit(e.target.value, e.target.value === '')}
          >
            <option value="">{inheritLabel}</option>
            {prop.choices!.map((c) => (
              <option key={c.name} value={c.name}>
                {t.romChoices[c.name] ?? c.label} ({c.name})
              </option>
            ))}
          </Select>
        ) : hasChoices || isColor ? (
          <SuggestField
            value={draft}
            choices={prop.choices || []}
            isColor={isColor}
            disabled={prop.isReadOnly || busy}
            placeholder={isColor ? prop.defaultValue || '#RRGGBB' : inheritLabel}
            inheritLabel={inheritLabel}
            t={t}
            onChange={setDraft}
            onCommit={(text) => {
              if (text !== strVal) onCommit(text, text === '');
            }}
            warning={prop.name === 'fontFamily' && <FontWarning value={strVal} t={t} />}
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
              aria-label={prop.displayName}
              className={AREA_CLASS}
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
                  className={EXPRESSION_CLASS}
                />
              ))}
          </div>
        ) : (
          <Input
            type={prop.name === 'odaPassword' ? 'password' : 'text'}
            autoComplete="off"
            aria-label={prop.displayName}
            disabled={prop.isReadOnly || busy}
            value={editing ? draft : shortSize(draft, document.documentElement.lang)}
            title={prop.name === 'odaPassword' ? undefined : draft || undefined}
            placeholder={prop.type === 'dimension' ? t.sizeExample : prop.defaultValue || ''}
            onFocus={() => setEditing(true)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              setEditing(false);
              if (draft !== strVal) onCommit(draft, draft === '');
            }}
            onKeyDown={(e) => {
              // Match the blur: an unchanged value must not be committed, which would make an inherited value local
              if (e.key === 'Enter' && draft !== strVal) onCommit(draft, draft === '');
            }}
          />
        )}
        <OriginNote origin={prop.origin} onSelect={onSelectSource} t={t} />
      </div>

      <div className="flex justify-end">
        {prop.isLocal && !prop.isReadOnly && (
          <IconButton label={t.clearOverride} onClick={() => onCommit(null, true)}>
            <RotateCcw aria-hidden />
          </IconButton>
        )}
      </div>
    </div>
  );
}

/** The style of an element, chosen by its name, with a way to change it or to make one */
function StyleField({ value, styles, label, disabled, canEdit, onEdit, onNew, onPick, t }: {
  value: string;
  styles: string[];
  label: string;
  disabled: boolean;
  canEdit: boolean;
  onEdit?: (name: string) => void;
  onNew?: () => void;
  onPick: (name: string) => void;
  t: Messages;
}) {
  return (
    <span className="flex items-center gap-1">
      <Select aria-label={label} value={value} disabled={disabled} onChange={(e) => onPick(e.target.value)}>
        <option value="">{t.styling.noStyle}</option>
        {[...new Set([...styles, value])].filter(Boolean).map((name) => <option key={name} value={name}>{name}</option>)}
      </Select>
      {canEdit && <IconButton label={t.styling.editStyle} onClick={() => onEdit?.(value)}><Pencil aria-hidden /></IconButton>}
      <IconButton label={t.styling.newStyle} onClick={() => onNew?.()}><Plus aria-hidden /></IconButton>
    </span>
  );
}

/** Where a value comes from, or what it replaces. A click selects the source. */
function OriginNote({ origin, onSelect, t }: { origin?: ValueOrigin; onSelect?: (id: number) => void; t: Messages }) {
  const note = originNote(origin);
  if (!note) return null;
  const { source } = note;
  const what = `${source.type ? (t.canvasTypes[source.type] ?? source.type) : ''}${source.name ? ` « ${source.name} »` : ''}${source.id != null ? ` #${source.id}` : ''}`.trim();
  const text = fill(t.styling[note.kind][source.from] ?? '', { name: source.name ?? '', what, value: source.value ? (t.romChoices[source.value] ?? source.value) : '' });
  const className = cn('block max-w-full truncate text-left text-detail', note.kind === 'over' ? 'text-warning' : 'text-muted-foreground');
  return source.id != null && onSelect ? (
    <button type="button" data-origin={source.from} title={`${text}\n${t.styling.goTo}`} onClick={() => onSelect(source.id!)} className={cn(className, FOCUS_RING, 'cursor-pointer rounded-sm hover:underline')}>{text}</button>
  ) : (
    <span data-origin={source.from} title={text} className={className}>{text}</span>
  );
}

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
              <span className="truncate text-dense text-muted-foreground" title={`${m.displayName} (${m.name})`}>
                {prop.structName === 'HideRule' && m.name === 'valueExpr' ? t.hide.when : m.displayName}
              </span>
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
                      {prop.structName === 'HideRule' && c === 'all' ? t.hide.anywhere : t.romChoices[c] ? `${t.romChoices[c]} (${c})` : c}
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
          ))}
        </div>
        {prop.structName === 'HideRule' && (values.valueExpr ?? '').trim() === 'true' && (
          <p className="text-detail text-warning">{t.hideRuleAlways}</p>
        )}
        <div className="flex justify-end gap-1.5 border-t border-border-soft pt-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>
            {t.cancel}
          </Button>
          <Button variant="primary" size="sm" disabled={prop.structName === 'HideRule' && !(values.valueExpr ?? '').trim()} onClick={onSubmit}>
            {submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-border-soft px-3 py-1.5 text-dense">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <div className="min-w-0" title={`${prop.displayName} (${prop.name})`}>
          <div className="flex items-center gap-1.5">
            {items.length > 0 && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />}
            <span className="truncate font-medium">{prop.displayName}</span>
            <Badge>{items.length}</Badge>
          </div>
        </div>
        {prop.canAdd !== false && <Button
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
        </Button>}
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
