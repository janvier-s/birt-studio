import { useEffect, useMemo, useRef, useState } from 'react';
import Editor, { useMonaco, type OnMount } from '@monaco-editor/react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Play, Search, X } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Messages } from '../i18n';
import { buildDeclarations, insertSnippet, isSingleReference } from '../lib/expression';
import type { ExpressionCheck, ExpressionContext, ExpressionType } from '../types';
import type { ExpressionRequest } from './ExpressionBuilder';
import { Modal } from './Modal';

interface Props extends ExpressionRequest {
  /** Path of the report the expression belongs to */
  report: string;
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
  note?: string;
  rows: Row[];
  startsClosed?: boolean;
}

type CodeEditor = Parameters<OnMount>[0];

function listSections(ctx: ExpressionContext, t: Messages): Section[] {
  const sections = new Map<string, Section>();
  const add = (title: string, row: Row, more?: Partial<Section>) => {
    if (!sections.has(title)) sections.set(title, { title, rows: [], ...more });
    sections.get(title)!.rows.push(row);
  };
  const detail = (item: { name: string; displayName?: string | null; dataType?: string | null }) =>
    [item.displayName !== item.name && item.displayName, item.dataType].filter(Boolean).join(' · ');

  for (const c of ctx.columns) {
    const prefix = c.insert.slice(0, c.insert.indexOf('['));
    add(
      `${c.origin} · ${prefix}`,
      { key: c.insert, name: c.name, detail: detail(c), title: c.insert, insert: c.insert, isColumn: true },
      // The nearest rows first, the enclosing ones on demand
      { startsClosed: sections.size > 0 },
    );
  }
  for (const p of ctx.parameters) add(t.exprParameters, { key: p.insert, name: p.name, detail: detail(p), title: p.insert, insert: p.insert });
  for (const v of ctx.variables) add(t.exprVariables, { key: v.insert, name: v.name, detail: detail(v), title: v.insert, insert: v.insert });
  for (const f of ctx.functions) {
    add(
      f.group,
      { key: f.insert, name: f.signature, detail: '', title: f.description || f.signature, insert: f.insert },
      { startsClosed: true, note: f.axelorOnly ? t.exprAxelorOnly : undefined },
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

export function ExpressionDialog({ value, place, label, report, t, javascriptOnly, onApply, onClose }: Props) {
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
  const editorRef = useRef<CodeEditor | null>(null);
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
    const lib = monaco.languages.typescript.javascriptDefaults.addExtraLib(buildDeclarations(context), 'ts:birt-expression.d.ts');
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

  const sections = useMemo(() => (context ? listSections(context, t) : []), [context, t]);
  const query = search.trim().toLowerCase();
  const shown = query
    ? sections
        .map((s) => ({ ...s, rows: s.rows.filter((r) => `${s.title} ${r.name} ${r.detail} ${r.title}`.toLowerCase().includes(query)) }))
        .filter((s) => s.rows.length > 0)
    : sections;

  function changeText(next: string) {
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

  return (
    <Modal label={t.exprTitle} onClose={onClose} onKey={onKey} closeOnBackdrop={false} className="z-[70] text-slate-900 dark:text-slate-100">
      <div ref={bodyRef} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-5xl h-[80vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="italic font-serif text-violet-700 dark:text-violet-300">fx</span>
            <span className="text-sm font-semibold shrink-0">{t.exprTitle}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
              #{place.elementId} · {label}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!javascriptOnly && (
              <select
                value={type}
                disabled={!context}
                onChange={(e) => {
                  setType(e.target.value as ExpressionType);
                  setResult(null);
                }}
                aria-label={t.exprType}
                title={t.exprTypeTip}
                className="px-2 py-1 text-xs rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              >
                <option value="javascript">JavaScript</option>
                <option value="constant">{t.exprConstant}</option>
              </select>
            )}
            <button type="button" onClick={onClose} aria-label={t.cancel} className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          <div className="w-72 shrink-0 flex flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <div className="relative p-2 shrink-0">
              <Search className="w-3 h-3 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.exprSearch}
                aria-label={t.exprSearch}
                className="w-full pl-6 pr-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex-1 overflow-y-auto pb-2 text-xs">
              {isConstant ? (
                <p className="px-3 py-2 text-slate-500 dark:text-slate-400">{t.exprConstantHint}</p>
              ) : (
                <>
                  {context && context.columns.length === 0 && !query && (
                    <p className="px-3 py-1.5 text-slate-500 dark:text-slate-400">{t.exprNoColumns}</p>
                  )}
                  {context && shown.length === 0 && <p className="px-3 py-1.5 text-slate-500">{t.exprNoMatch}</p>}
                  {shown.map((s) => {
                    const isOpen = query ? true : (toggled[s.title] ?? (!s.startsClosed || s.rows.some((r) => r.insert === initial)));
                    return (
                      <div key={s.title}>
                        <button
                          type="button"
                          onClick={() => setToggled((prev) => ({ ...prev, [s.title]: !isOpen }))}
                          className="w-full flex items-center gap-1 px-2 py-1 text-left font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                        >
                          {isOpen ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
                          <span className="truncate" title={s.title}>{s.title}</span>
                          <span className="font-normal opacity-60">{s.rows.length}</span>
                          {s.note && (
                            <span
                              title={t.exprAxelorTip}
                              className="ml-auto shrink-0 px-1 font-normal text-[10px] rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
                            >
                              {s.note}
                            </span>
                          )}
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
                              className={`w-full flex items-baseline gap-2 pl-6 pr-2 py-0.5 text-left hover:bg-blue-100 dark:hover:bg-blue-950/60 ${
                                r.insert === text.trim() ? 'bg-blue-50 dark:bg-blue-950/40 font-semibold' : ''
                              }`}
                            >
                              <span className="font-mono truncate">{r.name}</span>
                              <span className="ml-auto shrink-0 max-w-[50%] truncate text-[10px] text-slate-400">{r.detail}</span>
                            </button>
                          ))}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <Editor
              height="100%"
              language={isConstant ? 'plaintext' : 'javascript'}
              theme={document.documentElement.classList.contains('dark') ? 'vs-dark' : 'vs'}
              defaultValue={initial}
              onChange={(next) => changeText(next ?? '')}
              onMount={(editor) => {
                editorRef.current = editor;
                const model = editor.getModel()!;
                model.setEOL(0);
                // One click on a column then replaces the current one
                if (isSingleReference(initial)) editor.setSelection(model.getFullModelRange());
                else editor.setPosition(model.getPositionAt(initial.length));
                editor.focus();
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                wordWrap: 'on',
                scrollBeyondLastLine: false,
                automaticLayout: true,
                fixedOverflowWidgets: true,
                // Its timer throws when the editor closes right after typing (Cmd+Enter)
                occurrencesHighlight: 'off',
                quickSuggestions: { other: true, comments: false, strings: true },
              }}
            />
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2 text-xs">
          {error && <div role="alert" className="text-red-700 dark:text-red-300">{error}</div>}
          <div className="flex items-center gap-3 min-h-6">
            <div className="flex-1 min-w-0" role="status">
              {check && !check.valid ? (
                <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {t.exprSyntaxError.replace('{line}', String(check.line))} {check.message}
                </span>
              ) : result ? (
                <span className={`block max-h-16 overflow-y-auto break-words ${result.failed ? 'text-amber-700 dark:text-amber-300' : ''}`}>
                  {!result.failed && <span className="text-slate-500 dark:text-slate-400">{t.exprValue} </span>}
                  <span className={result.failed ? '' : 'font-mono font-semibold'}>{result.text}</span>
                </span>
              ) : check?.valid ? (
                <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  {t.exprSyntaxOk}
                </span>
              ) : null}
            </div>
            {!isConstant && context?.dataSetId != null && (
              <button
                type="button"
                disabled={computing || readsOuterRow || !text.trim() || check?.valid === false}
                onClick={compute}
                title={readsOuterRow ? t.exprOuterTip : t.exprComputeTip}
                className="shrink-0 flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Play className="w-3 h-3" />
                {computing ? t.exprComputing : t.exprCompute}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 px-3 py-1 rounded text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t.cancel} <span className="opacity-60">Esc</span>
            </button>
            <button
              type="button"
              disabled={busy || !context}
              onClick={() => apply()}
              className="shrink-0 px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-medium"
            >
              {t.exprApply} <span className="opacity-75">⌘↵</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
