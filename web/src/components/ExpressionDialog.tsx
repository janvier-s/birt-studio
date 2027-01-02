import { useCodeOptions } from '../lib/code-options';
import { useCodeTheme } from '../lib/look';
import { useEffect, useMemo, useRef, useState } from 'react';
import { holdTyped } from '../lib/app-close';
import '../monacoSetup';
import Editor, { useMonaco, type OnMount } from '@monaco-editor/react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Play, Search, X } from 'lucide-react';
import { api, type ApiError } from '../api';
import { keysText } from '../lib/keys';
import { currentReportIdentity } from '../lib/page-key';
import { askTrust } from '../lib/trust';
import { valueTypeName } from '../lib/parameter-text';
import type { Messages } from '../i18n';
import { formText } from '../lib/form-text';
import { comfortText } from '../lib/data-comfort-text';
import { fill } from '../lib/data-text';
import { buildDeclarations, insertSnippet, isSingleReference, unknownNames } from '../lib/expression';
import type { ExpressionCheck, ExpressionContext, ExpressionType } from '../types';
import type { ExpressionRequest } from '../lib/expression-request';
import { CodeMenu } from './CodeMenu';
import { Modal } from './Modal';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { SegmentedControl } from './ui/segmented-control';
import { cn, FOCUS_RING } from '../lib/cn';

interface Props extends ExpressionRequest {
  /** Path of the report the expression belongs to */
  report: string;
  /** Without it, the functions of Axelor are not listed */
  axelor: boolean;
  t: Messages;
  onClose: () => void;
}

interface Row {
  key: string;
  name: string;
  detail: string;
  title: string;
  insert: string;
  isColumn?: boolean;
}

interface Section {
  title: string;
  /** A group of functions: listed by name under one common heading */
  isFunction?: boolean;
  note?: string;
  rows: Row[];
  startsClosed?: boolean;
}

type CodeEditor = Parameters<OnMount>[0];

function listSections(ctx: ExpressionContext, axelor: boolean, t: Messages): Section[] {
  const sections = new Map<string, Section>();
  const add = (title: string, row: Row, more?: Partial<Section>) => {
    if (!sections.has(title)) sections.set(title, { title, rows: [], ...more });
    sections.get(title)!.rows.push(row);
  };
  const detail = (item: { name: string; displayName?: string | null; dataType?: string | null }) =>
    [item.displayName !== item.name && item.displayName, valueTypeName(item.dataType)].filter(Boolean).join(' · ');

  for (const c of ctx.columns) {
    const prefix = c.insert.slice(0, c.insert.indexOf('['));
    add(
      `${t.exprColumnsOf.replace('{name}', () => c.origin)}${prefix === 'row' ? '' : ` (${prefix})`}`,
      { key: c.insert, name: c.name, detail: detail(c), title: c.insert, insert: c.insert, isColumn: true },
      // The nearest rows first, the enclosing ones on demand
      { startsClosed: sections.size > 0 },
    );
  }
  for (const p of ctx.parameters) add(t.exprParameters, { key: p.insert, name: p.name, detail: detail(p), title: p.insert, insert: p.insert });
  for (const v of ctx.variables) add(t.exprVariables, { key: v.insert, name: v.name, detail: v.dataType === 'page' || v.dataType === 'report' ? comfortText().variables[v.dataType] : detail(v), title: v.insert, insert: v.insert });
  for (const f of ctx.functions) {
    if (f.axelorOnly && !axelor) continue;
    add(
      t.exprGroups[f.group] ?? f.group,
      { key: f.insert, name: f.signature, detail: '', title: f.description || f.signature, insert: f.insert },
      { startsClosed: true, isFunction: true, note: f.axelorOnly ? t.exprAxelorOnly : undefined },
    );
  }
  return [...sections.values()];
}

/** What went wrong, in the language of the page when the daemon gives a code */
function describeError(e: unknown, t: Messages): string {
  const messages: Record<string, string> = {
    CHANGED: t.exprChanged,
    OTHER_REPORT: t.exprOtherReport,
    SCRIPT_STOPPED: t.exprStopped,
    STILL_RUNNING: t.exprStillRunning,
    BUSY: t.exprBusy,
  };
  return messages[(e as ApiError).code ?? ''] ?? (e instanceof Error ? e.message : String(e));
}

export function ExpressionDialog({ value, place, label, report, axelor: isAxelor, t, javascriptOnly, onApply, onClose }: Props) {
  const codeOptions = useCodeOptions();
  const codeThemeName = useCodeTheme();
  const initial = useMemo(() => value.replace(/\r\n?/g, '\n'), []);
  const [text, setText] = useState(initial);
  const [context, setContext] = useState<ExpressionContext | null>(null);
  const [type, setType] = useState<ExpressionType>('javascript');
  const [check, setCheck] = useState<ExpressionCheck | null>(null);
  const [search, setSearch] = useState('');
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; failed?: boolean } | null>(null);
  const [computing, setComputing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const editorRef = useRef<CodeEditor | null>(null);
  const [editorShown, setEditorShown] = useState<CodeEditor | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const textRef = useRef(initial);
  const monaco = useMonaco();
  const isConstant = type === 'constant';

  useEffect(() => {
    let current = true;
    api
      .expressionContext(place, report)
      .then((ctx) => {
        if (!current) return;
        setContext(ctx);
        if (!javascriptOnly) setType(ctx.type);
      })
      .catch((e) => current && setError(describeError(e, t)));
    return () => {
      current = false;
    };
  }, []);

  // Autocomplete: what this place of the report offers, only while the builder is open
  useEffect(() => {
    if (!monaco || !context) return;
    const lib = monaco.typescript.javascriptDefaults.addExtraLib(buildDeclarations(context), 'ts:birt-expression.d.ts');
    return () => lib.dispose();
  }, [monaco, context]);

  // The code is parsed by BIRT's own parser, never run
  useEffect(() => {
    setCheck(null);
    if (isConstant || !text.trim()) return;
    let current = true;
    const timer = setTimeout(() => {
      api
        .checkExpression(text)
        .then((res) => current && setCheck(res))
        .catch(() => {});
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text, isConstant]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    const line = Math.min(check?.line || 1, model.getLineCount());
    monaco.editor.setModelMarkers(
      model,
      'birt',
      check && !check.valid
        ? [{
            severity: monaco.MarkerSeverity.Error,
            message: check.message || '',
            startLineNumber: line,
            startColumn: 1,
            endLineNumber: line,
            endColumn: model.getLineMaxColumn(line),
          }]
        : [],
    );
  }, [monaco, check]);

  const sections = useMemo(() => (context ? listSections(context, isAxelor, t) : []), [context, isAxelor, t]);
  const query = search.trim().toLowerCase();
  const shown = query
    ? sections
        .map((s) => ({ ...s, rows: s.rows.filter((r) => `${s.title} ${r.name} ${r.detail} ${r.title}`.toLowerCase().includes(query)) }))
        .filter((s) => s.rows.length > 0)
    : sections;

  const unknown = context && !isConstant ? unknownNames(text, context) : [];

  // Neither must the desktop window when it closes
  const changed = text !== initial;
  useEffect(() => (changed ? holdTyped() : undefined), [changed]);

  /** Escape and the close buttons must not lose what was typed. */
  function requestClose() {
    if (textRef.current === initial || leaving) onClose();
    else setLeaving(true);
  }

  function changeText(next: string) {
    setLeaving(false);
    textRef.current = next;
    setText(next);
    setResult(null);
  }

  function insert(snippet: string) {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const selection = editor?.getSelection();
    if (!editor || !model || !selection) return;
    const next = insertSnippet(
      model.getValue(),
      model.getOffsetAt(selection.getStartPosition()),
      model.getOffsetAt(selection.getEndPosition()),
      snippet,
    );
    editor.pushUndoStop();
    editor.executeEdits('birt-insert', [{ range: model.getFullModelRange(), text: next.text }]);
    editor.pushUndoStop();
    editor.setPosition(model.getPositionAt(next.cursor));
    editor.focus();
  }

  async function apply(next = textRef.current) {
    if (busy || !context) return;
    const typeChanged = !javascriptOnly && type !== context.type;
    // Nothing to write: the file must not change
    if (next === initial && !typeChanged) {
      onClose();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Refused when another client changed this text meanwhile
      await onApply({ value: next, report, ...(typeChanged && { type }), was: context.value ?? '' });
      onClose();
    } catch (e) {
      setError(describeError(e, t));
      setBusy(false);
      editorRef.current?.focus();
    }
  }

  async function compute() {
    if (!context?.dataSetId) return;
    const expression = textRef.current;
    const trustOrigin = { ...currentReportIdentity(), reportPath: report };
    setComputing(true);
    // The button is disabled meanwhile and cannot keep the focus
    editorRef.current?.focus();
    setResult(null);
    let next: { text: string; failed?: boolean };
    try {
      const res = await api.previewDataSet(context.dataSetId, {
        mode: 'live',
        expression,
        elementId: place.elementId,
        property: place.property,
      });
      if (res.ddlBlocked) next = { text: t.exprDdlBlocked, failed: true };
      else if (!res.rowCount) next = { text: t.exprNoRow, failed: true };
      else next = { text: res.value === null ? 'null' : String(res.value) };
    } catch (e) {
      next = { text: describeError(e, t), failed: true };
      askTrust(e, () => void compute(), trustOrigin);
    }
    setComputing(false);
    // The text may have changed meanwhile
    if (textRef.current === expression) setResult(next);
  }

  function onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      e.stopPropagation();
      apply();
      return true;
    }
    // Escape first closes the editor's own popups
    return (
      e.key === 'Escape' &&
      bodyRef.current?.querySelector('.suggest-widget.visible, .find-widget.visible, .parameter-hints-widget.visible') != null
    );
  }

  const readsOuterRow = /\brow\._outer\b/.test(text);
  // Functions of BIRT first, then the helpers of Axelor, each under its own heading
  const columnsAndValues = shown.filter((s) => !s.isFunction);
  const functions = shown.filter((s) => s.isFunction && !s.note);
  const axelor = shown.filter((s) => s.isFunction && s.note);

  const renderSection = (s: Section) => {
    const isOpen = query ? true : (toggled[s.title] ?? (!s.startsClosed || s.rows.some((r) => r.insert === initial)));
    const Chevron = isOpen ? ChevronDown : ChevronRight;
    return (
      <div key={s.title}>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setToggled((prev) => ({ ...prev, [s.title]: !isOpen }))}
          className={cn(
            'flex w-full cursor-pointer items-center gap-2 text-left',
            s.isFunction
              ? 'mx-2 h-[30px] w-[calc(100%-1rem)] rounded-control px-2 text-dense hover:bg-selected'
              : 'px-4 pb-1 pt-3 text-detail font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground',
            FOCUS_RING,
            'focus-visible:-outline-offset-2',
          )}
        >
          <Chevron aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className={cn('truncate', s.isFunction && 'text-dense')} title={s.title}>{s.title}</span>
          <span className="ml-auto shrink-0 font-mono text-detail font-normal text-muted-foreground">{s.rows.length}</span>
        </button>
        {isOpen &&
          s.rows.map((r) => (
            <button
              key={r.key}
              type="button"
              data-insert={r.insert}
              title={r.title}
              // The second click of a double-click must not insert twice
              onClick={(e) => e.detail < 2 && insert(r.insert)}
              onDoubleClick={r.isColumn ? () => apply(r.insert) : undefined}
              className={cn(
                'mx-2 flex h-[30px] w-[calc(100%-1rem)] cursor-pointer items-center gap-2 rounded-control px-2 text-left text-dense hover:bg-selected',
                s.isFunction && 'pl-7',
                r.insert === text.trim() && 'bg-selected',
                FOCUS_RING,
                'focus-visible:-outline-offset-2',
              )}
            >
              <span className="truncate font-mono">{r.name}</span>
              <span className="ml-auto max-w-[50%] shrink-0 truncate font-mono text-detail text-muted-foreground">{r.detail}</span>
            </button>
          ))}
      </div>
    );
  };

  const heading = (title: string, tip?: string) => (
    <h3 title={tip} className="px-4 pb-1 pt-3 text-detail font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
  );

  return (
    <Modal label={t.exprTitle} onClose={leaving ? () => setLeaving(false) : requestClose} onKey={onKey} closeOnBackdrop={false} className="z-[70]">
      <div
        ref={bodyRef}
        className="flex h-[min(660px,calc(90*var(--vh)))] w-full max-w-[1040px] flex-col overflow-hidden rounded-dialog border border-border bg-raised text-foreground shadow-float"
      >
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border pl-5 pr-3">
          <span aria-hidden className="font-serif text-[17px] font-semibold italic text-link">fx</span>
          <h2 className="shrink-0 truncate text-ui font-semibold">{t.exprTitle}</h2>
          <Badge className="min-w-0 shrink font-mono">
            <span className="truncate">#{place.elementId} · {label}</span>
          </Badge>
          <span className="flex-1" />
          {!javascriptOnly && (
            <span title={t.exprTypeTip} className={cn('flex', !context && 'pointer-events-none opacity-50')}>
              <SegmentedControl<ExpressionType>
                label={t.exprType}
                value={type}
                onValueChange={(next) => {
                  if (!context) return;
                  setType(next);
                  setResult(null);
                }}
                options={[
                  { value: 'javascript', label: t.exprFormula },
                  { value: 'constant', label: t.exprConstant },
                ]}
              />
            </span>
          )}
          <IconButton label={t.closeDialog} onClick={requestClose}>
            <X aria-hidden />
          </IconButton>
        </div>

        <p className="shrink-0 border-b border-border px-5 py-2 text-dense text-muted-foreground">{formText().formulaWindow.intro}</p>
        <div className="flex min-h-0 flex-1">
          <div className="flex w-56 shrink-0 flex-col border-r border-border md:w-[290px]">
            <div className="relative shrink-0 px-3 pb-1 pt-3">
              <Search aria-hidden className="pointer-events-none absolute left-[22px] top-[26px] size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.exprSearch}
                aria-label={t.exprSearch}
                className="pl-8"
              />
            </div>
            <div className="flex-1 overflow-y-auto pb-2">
              {isConstant ? (
                <p className="px-4 py-2 text-dense text-muted-foreground">{t.exprConstantHint}</p>
              ) : (
                <>
                  {context && context.columns.length === 0 && !query && (
                    <p className="px-4 py-1.5 text-dense text-muted-foreground">{t.exprNoColumns}</p>
                  )}
                  {context && shown.length === 0 && <p className="px-4 py-1.5 text-dense text-muted-foreground">{t.exprNoMatch}</p>}
                  {columnsAndValues.map(renderSection)}
                  {functions.length > 0 && heading(t.exprFunctions)}
                  {functions.map(renderSection)}
                  {axelor.length > 0 && heading(t.exprAxelorOnly, t.exprAxelorTip)}
                  {axelor.map(renderSection)}
                </>
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1 bg-field pt-3">
            <Editor
              height="100%"
              language={isConstant ? 'plaintext' : 'javascript'}
              theme={codeThemeName}
              defaultValue={initial}
              onChange={(next) => changeText(next ?? '')}
              onMount={(editor) => {
                editorRef.current = editor;
                setEditorShown(editor);
                const model = editor.getModel()!;
                model.setEOL(0);
                // One click on a column then replaces the current one
                if (isSingleReference(initial)) editor.setSelection(model.getFullModelRange());
                else editor.setPosition(model.getPositionAt(initial.length));
                editor.focus();
              }}
              options={{
                ...codeOptions,
                ariaLabel: label,
                minimap: { enabled: false },
                stickyScroll: { enabled: false },
                wordWrap: 'on',
                scrollBeyondLastLine: false,
                automaticLayout: true,
                fixedOverflowWidgets: true,
                contextmenu: false,
                // Its timer throws when the editor closes right after typing (Cmd+Enter)
                occurrencesHighlight: 'off',
                quickSuggestions: { other: true, comments: false, strings: true },
              }}
            />
            {editorShown && <CodeMenu editor={editorShown} t={t} />}
          </div>
        </div>

        <div className="shrink-0 border-t border-border py-2.5 pl-5 pr-4 text-dense">
          {error && <div role="alert" className="pb-2 text-destructive">{error}</div>}
          {leaving && (
            <div role="alert" className="flex flex-wrap items-center gap-2 pb-2">
              <span className="font-medium">{t.data.discardText}</span>
              <Button variant="outline" size="sm" onClick={onClose}>{t.data.discard}</Button>
              <Button autoFocus variant="outline" size="sm" onClick={() => { setLeaving(false); editorRef.current?.focus(); }}>{t.data.keepEditing}</Button>
            </div>
          )}
          <div className="flex min-h-8 flex-wrap items-center justify-end gap-2">
            <div className="flex min-w-[280px] flex-1 items-center gap-2" role="status">
              {check && !check.valid ? (
                <span className="flex min-w-0 items-center gap-1.5 text-warning">
                  <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                  {t.exprSyntaxError.replace('{line}', String(check.line))} {check.message}
                </span>
              ) : (
                <>
                  {check?.valid && unknown.length > 0 && (
                    <span title={t.data.unknownNamesTip} className="flex min-w-0 items-center gap-1.5 text-warning">
                      <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                      {fill(t.data.unknownNames, { names: unknown.join(', ') })}
                    </span>
                  )}
                  {check?.valid && unknown.length === 0 && (
                    <Badge tone="success">
                      <Check aria-hidden className="size-3" />
                      {t.exprSyntaxOk}
                    </Badge>
                  )}
                  {result && (
                    <span className={cn('block max-h-16 min-w-0 overflow-y-auto break-words', result.failed && 'text-warning')}>
                      {!result.failed && <span className="text-muted-foreground">{t.exprValue} </span>}
                      <span className={result.failed ? '' : 'font-mono'}>{result.text}</span>
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {!isConstant && context?.dataSetId != null && (
                <Button
                  variant="outline"
                  disabled={computing || readsOuterRow || !text.trim() || check?.valid === false}
                  onClick={compute}
                  title={readsOuterRow ? t.exprOuterTip : t.exprComputeTip}
                >
                  <Play aria-hidden />
                  {computing ? t.exprComputing : t.exprCompute}
                </Button>
              )}
              <Button variant="ghost" onClick={requestClose}>
                {t.cancel} <kbd className="font-mono text-detail opacity-70">Esc</kbd>
              </Button>
              <Button variant="primary" disabled={busy || !context} onClick={() => apply()}>
                {t.exprApply} <kbd className="font-mono text-detail opacity-80">{keysText('Cmd+Enter')}</kbd>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
