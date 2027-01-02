// Layout adapted from Oleafly (commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ListFilter, Sparkles, MoreHorizontal, Pencil, Plus, RotateCcw, Search, SlidersHorizontal, ChevronRight, MessageSquarePlus } from 'lucide-react';
import { listValueOf, replaceValueOf } from '../lib/expression';
import { ignoredInPdf } from '../lib/pdf-support';
import { shortSize } from '../lib/numbers';
import { colorHex, fontFamilyChoices, usedValues } from '../lib/format';
import { useFonts } from '../lib/fonts';
import type { ElementInspector, ExpressionEdit, RomProperty, ValueOrigin } from '../types';
import { NOT_RENAMED } from '../api';
import type { Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { originNote } from '../lib/style-form';
import { propertyGroup, sizeExamples } from '../lib/workbench-edit';
import { isValueFormat } from '../lib/value-format';
import { romChoiceText } from '../lib/rom-labels';
import { ExpressionField } from './ExpressionField';
import { FontWarning } from './FontWarning';
import { ConnectionTest } from './ConnectionTest';
import { ImagePicker, notAPicture } from './ImagePicker';
import { ValueFormatField } from './ValueFormatField';
import { Badge } from './ui/badge';
import { CONTROL_CLASS, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { Menu } from './ui/menu';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { SegmentedControl } from './ui/segmented-control';
import { Select } from './ui/select';
import { cn, FOCUS_RING } from '../lib/cn';
import { propertyTarget } from '../lib/annotations';
import { multiText } from '../lib/multi-annot-text';
import { Pin } from './PdfNotes';
import { useReportNotes } from './ReportNotes';
import { StructPropertyRow } from './rom/StructureListEditor';
import { SuggestField, EXPRESSION_CLASS } from './rom/SuggestField';
import { PropertyHelp } from './rom/PropertyHelp';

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
  /** The report XML, to offer the fonts it already uses */
  xml?: string;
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
const GROUP_KEY = 'birt-studio-properties-group';

const savedGroup = () => {
  try {
    return localStorage.getItem(GROUP_KEY) || 'General';
  } catch {
    return 'General';
  }
};

export function RomInspector({ inspector, kind, t, onSetProperty, onMutateStructure, onSendReference, open = true, onToggle, styles, canEditStyle, onEditStyle, onNewStyle, onSelectSource, xml }: Props) {
  const installedFonts = useFonts();
  const usedFonts = useMemo(() => usedValues(xml ?? '').fonts, [xml]);
  const [group, setGroup] = useState<string>(savedGroup);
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
    try {
      localStorage.setItem(GROUP_KEY, name);
    } catch {
      // Private browsing or storage full: the tab still works for this session
    }
    setSearch('');
  }

  // Names in the language of the interface, for the rows, the search and the labels of the fields
  const properties = useMemo(
    () =>
      (inspector?.properties ?? []).map((p) => ({
        ...p,
        displayName: t.romLabels[p.name] ?? p.displayName,
        group: propertyGroup(p),
        choices:
          p.name === 'fontFamily'
            ? fontFamilyChoices(p.choices ?? [], usedFonts, installedFonts)
            : p.choices,
      })),
    [inspector, t, usedFonts, installedFonts],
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

  /** False when a question about the new name is asked first: the field then shows the name the element still has */
  async function commit(propName: string, value: unknown, clear = false): Promise<boolean> {
    if (!inspector) return true;
    setBusyProp(propName);
    setError(null);
    try {
      await onSetProperty(inspector.id, propName, value, clear);
    } catch (e: any) {
      if (e.code === NOT_RENAMED) return false;
      setError(refusal(propName, e.message));
    } finally {
      setBusyProp(null);
    }
    return true;
  }

  /** A refused change of a list is shown here; the caller still gets the error, to keep its form open */
  async function mutate(propName: string, ...change: [action: 'add' | 'update' | 'remove', opts: { index?: number; item?: Record<string, unknown> }]) {
    setError(null);
    try {
      await onMutateStructure(inspector!.id, propName, ...change);
    } catch (e: any) {
      if (e.code === NOT_RENAMED) throw e;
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
                <StyleField value={String(prop.value ?? '')} styles={styles} label={prop.displayName} type={prop.type} disabled={prop.isReadOnly || busyProp === prop.name} canEdit={!!canEditStyle?.(String(prop.value ?? ''))} onEdit={onEditStyle} onNew={onNewStyle} onPick={(name) => commit('style', name, !name)} t={t} />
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

/** A text of several lines, in the look of the fields. */
const AREA_CLASS = cn(CONTROL_CLASS, 'h-auto py-1 font-mono');

const ROW_CLASS =
  'grid min-h-9 grid-cols-[min(210px,40%)_minmax(0,1fr)_28px] items-center gap-2.5 border-b border-border-soft px-3 py-1 text-dense @max-3xs:flex @max-3xs:flex-col @max-3xs:items-stretch @max-3xs:gap-1';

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
  onCommit: (val: unknown, clear?: boolean) => Promise<boolean>;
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
  const isColor = prop.type === 'color';
  const shownStr = isColor ? colorHex(strVal) : strVal;
  const [draft, setDraft] = useState(shownStr);
  const [lastPropVal, setLastPropVal] = useState(strVal);
  // A long size is shown rounded, and whole while it is edited
  const [editing, setEditing] = useState(false);

  if (strVal !== lastPropVal) {
    setLastPropVal(strVal);
    setDraft(isColor ? colorHex(strVal) : strVal);
  }

  async function commitText() {
    // Match the blur: an unchanged value must not be committed, which would make an inherited value local
    const value = isColor ? colorHex(draft) : draft;
    if (value !== shownStr && !(await onCommit(value, value === ''))) setDraft(shownStr);
  }

  if (prop.type === 'struct' && isValueFormat(prop.structName)) {
    const [entry] = Array.isArray(prop.value) ? (prop.value as Record<string, string>[]) : [];
    return (
      <div className={ROW_CLASS}>
        <PropertyHelp t={t} name={prop.name} type={prop.type}>
          <div className="flex min-w-0 items-center gap-1.5">
            {entry && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />}
            <span className={cn('truncate', entry && 'font-medium')}>{prop.displayName}</span>
          </div>
        </PropertyHelp>
        <PropertyHelp t={t} name={prop.name} type={prop.type}>
          <div className="min-w-0">
            <ValueFormatField
              structName={prop.structName!}
              label={prop.displayName}
              entry={entry}
              disabled={prop.isReadOnly || busy}
              t={t}
              onSet={(item) => onMutateStructure('add', { item })}
              onClear={() => onMutateStructure('remove', { index: 0 })}
            />
          </div>
        </PropertyHelp>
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

  const isBool = prop.type === 'boolean';
  const hasChoices = Array.isArray(prop.choices) && prop.choices.length > 0;
  const defaultChoice = hasChoices ? prop.choices!.find((c) => c.name === prop.defaultValue) : undefined;
  const inheritLabel = prop.defaultValue
    ? `${t.inheritDefault}: ${defaultChoice ? romChoiceText(defaultChoice.name, defaultChoice.label, t.romChoices) : prop.defaultValue}`
    : t.inheritDefault;
  const isMultiline = prop.name === 'content' || prop.name === 'text' || prop.name === 'queryText' || prop.type === 'html';

  return (
    <div className={ROW_CLASS}>
      <PropertyHelp t={t} name={prop.name} type={prop.type}>
        <div className="min-w-0 leading-4">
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
      </PropertyHelp>

      <div className="min-w-0">
        {styleField ? styleField : (
          <PropertyHelp t={t} name={prop.name} type={prop.type}>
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
                      {romChoiceText(c.name, c.label, t.romChoices)}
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
                    const value = isColor ? colorHex(text) : text;
                    if (value !== shownStr) onCommit(value, value === '');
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
                  placeholder={prop.type === 'dimension' ? t.sizeExample : prop.defaultValue || ''}
                  onFocus={() => setEditing(true)}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => {
                    setEditing(false);
                    void commitText();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commitText();
                  }}
                />
              )}
            </div>
          </PropertyHelp>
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
function StyleField({ value, styles, label, type, disabled, canEdit, onEdit, onNew, onPick, t }: {
  value: string;
  styles: string[];
  label: string;
  type: string;
  disabled: boolean;
  canEdit: boolean;
  onEdit?: (name: string) => void;
  onNew?: () => void;
  onPick: (name: string) => void;
  t: Messages;
}) {
  return (
    <span className="flex items-center gap-1">
      <PropertyHelp t={t} name="style" type={type}>
        <span className="min-w-0 flex-1">
          <Select aria-label={label} value={value} disabled={disabled} onChange={(e) => onPick(e.target.value)}>
            <option value="">{t.styling.noStyle}</option>
            {[...new Set([...styles, value])].filter(Boolean).map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
        </span>
      </PropertyHelp>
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
