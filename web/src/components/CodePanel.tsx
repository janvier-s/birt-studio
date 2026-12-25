import { forwardRef, Fragment, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import Editor from '@monaco-editor/react';
import { AlertCircle, Check, CheckCircle2, ChevronRight, Redo2, RotateCcw, Search, Undo2 } from 'lucide-react';
import { discardDraft, findDraft, isOutdated, keepDraft, rebaseDraft, type CodeDraft, type CodeDrafts } from '../lib/code-drafts';
import type { ElementInspector, ReportHistory } from '../types';
import type { Messages } from '../i18n';
import { CodeDiff } from './CodeDiff';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { SegmentedControl } from './ui/segmented-control';
import { Toolbar } from './ui/toolbar';
import { cn, FOCUS_RING } from '../lib/cn';
import { EDITOR_OPTIONS } from '../monacoSetup';
import { AUTO_APPLY_DELAY, shouldAutoApply } from '../lib/auto-apply';

const AUTO_APPLY_KEY = 'birt-studio-auto-apply';

export interface CodePanelHandle {
  /** Applies the XML typed in the panel */
  flushPending: () => Promise<boolean>;
}

interface Props {
  /** Path of the report */
  report: string;
  xml: string;
  selectedId: number | null;
  inspector: ElementInspector | null;
  theme: 'light' | 'dark';
  t: Messages;
  /** `onSnapshot` gets the XML as BIRT writes it back, before the panel receives it */
  onApplyXml: (xml: string, onSnapshot?: (xml: string) => void) => Promise<void>;
  /** Script and SQL text typed but not applied: it is kept when another element is selected */
  drafts: CodeDrafts;
  onDraftsChange: (change: (drafts: CodeDrafts) => CodeDrafts) => void;
  onApplyDraft: (draft: CodeDraft) => Promise<void>;
  /** XML typed but not applied */
  onDirtyChange?: (dirty: boolean) => void;
  history: ReportHistory;
  /** The status of the window, in the footer when no other bar shows it */
  status?: ReactNode;
  version?: ReactNode;
}

type CodeTab = 'xml' | 'script' | 'sql';

/** The selected element and its parents, from the outside in */
function pathTo(xml: string, id: number): { id: number; type: string }[] {
  let el: Element | null = new DOMParser().parseFromString(xml, 'application/xml').querySelector(`[id="${id}"]`);
  const path: { id: number; type: string }[] = [];
  for (; el; el = el.parentElement) {
    const own = el.getAttribute('id');
    // "text-data" is the TextData of the app; the report itself is not a step
    if (own && el.tagName !== 'report') {
      path.unshift({ id: Number(own), type: el.tagName.replace(/(^|-)(\w)/g, (_, __, letter) => letter.toUpperCase()) });
    }
  }
  return path;
}

export const CodePanel = forwardRef<CodePanelHandle, Props>(function CodePanel(
  { report, xml, selectedId, inspector, theme, t, onApplyXml, drafts, onDraftsChange, onApplyDraft, onDirtyChange, history, status, version },
  ref,
) {
  const [tab, setTab] = useState<CodeTab>('xml');
  const [draftXml, setDraftXml] = useState(xml);
  const [dirty, setDirty] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeScript, setActiveScript] = useState<string>('');
  const editorRef = useRef<any>(null);
  const markRef = useRef<{ clear: () => void } | null>(null);

  const sqlProp = inspector?.properties.find((p) => p.name === 'queryText');
  const scripts = inspector?.scripts || [];
  // The script or SQL shown in the editor
  const codeName = tab === 'sql' ? 'queryText' : activeScript;
  const codeKey = `${inspector?.id}/${codeName}`;
  const place = { report, id: inspector?.id ?? 0, type: inspector?.type ?? '', name: codeName };
  const savedCode = String((tab === 'sql' ? sqlProp : scripts.find((s) => s.name === activeScript))?.value || '');
  const codeDraft = findDraft(drafts, place);
  const outdated = codeDraft !== undefined && isOutdated(codeDraft, place.type, savedCode);
  const hasDraft = (name: string) => findDraft(drafts, { ...place, name }) !== undefined;
  const monacoTheme = theme === 'dark' ? 'birt-dark' : 'birt-light';
  const [cursor, setCursor] = useState({ lineNumber: 1, column: 1 });
  const path = useMemo(() => (selectedId ? pathTo(xml, selectedId) : []), [xml, selectedId]);
  const wellFormed = useMemo(
    () => new DOMParser().parseFromString(draftXml, 'application/xml').getElementsByTagName('parsererror').length === 0,
    [draftXml],
  );

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const [autoApply, setAutoApply] = useState(() => localStorage.getItem(AUTO_APPLY_KEY) !== 'off');
  // What the editor holds now, also while an apply is on its way
  const textRef = useRef(draftXml);
  textRef.current = draftXml;
  const inFlight = useRef<Promise<boolean> | null>(null);
  const failedRef = useRef<string | null>(null);
  // The report XML that comes from an auto-apply: the typed text stays, so the cursor does not move
  const keepRef = useRef<string | null>(null);

  useEffect(() => {
    const own = keepRef.current === xml;
    keepRef.current = null;
    if (own) return;
    setDraftXml(xml);
    setDirty(false);
    setError(null);
  }, [xml]);

  useEffect(() => {
    if (!shouldAutoApply({ enabled: autoApply, dirty, wellFormed, applying, text: draftXml, failed: failedRef.current })) return;
    const timer = setTimeout(() => void handleApplyXml(true), AUTO_APPLY_DELAY);
    return () => clearTimeout(timer);
  }, [autoApply, dirty, wellFormed, applying, draftXml, xml]);

  function findId(id: number) {
    return editorRef.current?.getModel?.()?.findMatches(`id="${id}"`, false, false, true, null, false)[0]?.range;
  }

  function goTo(id: number) {
    const range = findId(id);
    if (!range) return;
    editorRef.current.revealLineInCenter(range.startLineNumber);
    editorRef.current.setPosition({ lineNumber: range.startLineNumber, column: range.startColumn });
    editorRef.current.focus();
  }

  function onMount(ed: any) {
    editorRef.current = ed;
    setCursor(ed.getPosition() ?? { lineNumber: 1, column: 1 });
    ed.onDidChangeCursorPosition((e: any) => setCursor(e.position));
  }

  // Show the selected element: its line is centred and coloured
  function showSelected() {
    const editor = editorRef.current;
    const model = editor?.getModel?.();
    if (tab !== 'xml' || !model) return;
    const range = selectedId ? findId(selectedId) : null;
    markRef.current?.clear();
    if (!range) return;
    markRef.current = editor.createDecorationsCollection([
      { range, options: { isWholeLine: true, className: 'xml-selected-line', linesDecorationsClassName: 'xml-selected-mark' } },
    ]);
    // Never move the cursor of someone who is typing
    if (editor.hasTextFocus()) return;
    editor.revealLineInCenterIfOutsideViewport(range.startLineNumber);
    editor.setPosition({ lineNumber: range.startLineNumber, column: range.startColumn });
  }

  useEffect(() => {
    showSelected();
  }, [selectedId, tab, xml]);

  useEffect(() => {
    const first = scripts.find((s) => hasDraft(s.name)) || scripts.find((s) => s.isLocal) || scripts[0];
    setActiveScript(first?.name || '');
    if ((tab === 'script' && !first) || (tab === 'sql' && !sqlProp)) setTab('xml');
  }, [inspector?.id]);

  function handleApplyXml(auto = false): Promise<boolean> {
    const sent = textRef.current;
    const run = (async () => {
      setApplying(true);
      setError(null);
      try {
        await onApplyXml(
          sent,
          auto
            ? (next) => {
                if (next !== xml) keepRef.current = next;
              }
            : undefined,
        );
        failedRef.current = null;
        // What was typed meanwhile is still to be applied
        setDirty(textRef.current !== sent);
        return true;
      } catch (e: any) {
        failedRef.current = sent;
        setError(e.message || 'Invalid BIRT XML');
        return false;
      } finally {
        setApplying(false);
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }

  async function handleApplyCode() {
    if (!codeDraft) return;
    setApplying(true);
    setError(null);
    try {
      await onApplyDraft(codeDraft);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setApplying(false);
    }
  }

  function handleCodeChange(val: string | undefined) {
    onDraftsChange((prev) => keepDraft(prev, place, val ?? '', savedCode));
  }

  useImperativeHandle(ref, () => ({
    flushPending: async () => {
      const sent = textRef.current;
      // An apply on its way may already cover what is typed
      if (inFlight.current && (await inFlight.current) && textRef.current === sent) return true;
      return dirty ? handleApplyXml() : true;
    },
  }));

  const typeName = (type: string) => (t.canvasTypes as Record<string, string>)[type] || type;
  const hasEditor = tab === 'xml' || (!!inspector && !outdated);
  // Text not applied yet is undone in the editor; otherwise undo and redo act on the report
  const editing = tab === 'xml' ? dirty : !!codeDraft;
  const run = (action: 'undo' | 'redo' | 'find') => {
    if (!editing && action === 'undo') return history.onUndo();
    if (!editing && action === 'redo') return history.onRedo();
    const ed = editorRef.current;
    if (!ed) return;
    ed.focus();
    if (action === 'find') ed.getAction('actions.find')?.run();
    else ed.trigger('toolbar', action, null);
  };
  const tools = [
    { id: 'undo', label: editing ? t.codeUndo : history.undoLabel, icon: <Undo2 aria-hidden />, disabled: editing ? !hasEditor : !history.canUndo, onSelect: () => run('undo') },
    { id: 'redo', label: editing ? t.codeRedo : history.redoLabel, icon: <Redo2 aria-hidden />, disabled: editing ? !hasEditor : !history.canRedo, onSelect: () => run('redo') },
    { id: 'find', label: t.codeFind, icon: <Search aria-hidden />, disabled: !hasEditor, onSelect: () => run('find') },
  ];
  const localScripts = scripts.filter((s) => s.isLocal).length;
  const tabs: { value: CodeTab; label: string; tooltip?: string }[] = [{ value: 'xml', label: 'XML' }];
  if (scripts.length > 0) {
    const unsaved = scripts.some((s) => hasDraft(s.name));
    tabs.push({
      value: 'script',
      label: `${t.scripts} ${localScripts}/${scripts.length}${unsaved ? ' *' : ''}`,
      tooltip: unsaved ? t.unsavedDraft : undefined,
    });
  }
  if (sqlProp) {
    const unsaved = hasDraft('queryText');
    tabs.push({ value: 'sql', label: `SQL${unsaved ? ' *' : ''}`, tooltip: unsaved ? t.unsavedDraft : undefined });
  }

  const canSave = tab === 'xml' ? dirty : !!codeDraft && !outdated;
  const saveLabel = tab === 'xml' ? (applying ? t.applying : t.applyXml) : tab === 'script' ? t.saveScript : t.saveSql;

  return (
    <div className="@container flex h-full flex-col border-r border-border bg-background">
      <Toolbar
        label={t.codeToolbar}
        moreLabel={t.codeMore}
        className="[&>div]:justify-start"
        start={
          <>
            <SegmentedControl label={t.codeToolbar} value={tab} onValueChange={setTab} options={tabs} />
            <span aria-hidden className="hidden h-4 w-px shrink-0 bg-border @xs:block" />
          </>
        }
        items={tools}
        end={
          <>
            {tab !== 'xml' && codeDraft && !outdated && (
              <IconButton
                label={t.discardDraft}
                disabled={applying}
                onClick={() => onDraftsChange((prev) => discardDraft(prev, place))}
              >
                <RotateCcw aria-hidden />
              </IconButton>
            )}
            {tab === 'xml' && (
              <label title={t.codeAutoHint} className="flex shrink-0 cursor-pointer items-center gap-1 text-detail text-muted-foreground">
                <input
                  type="checkbox"
                  aria-label={t.codeAuto}
                  className="accent-primary"
                  checked={autoApply}
                  onChange={(e) => {
                    setAutoApply(e.target.checked);
                    localStorage.setItem(AUTO_APPLY_KEY, e.target.checked ? 'on' : 'off');
                  }}
                />
                <span className="hidden @sm:inline">{t.codeAuto}</span>
              </label>
            )}
            <Button
              size="sm"
              variant={canSave ? 'primary' : 'outline'}
              className="h-[26px] px-1.5 @md:px-3"
              disabled={!canSave || applying}
              onClick={() => void (tab === 'xml' ? handleApplyXml() : handleApplyCode())}
              aria-label={saveLabel}
              title={saveLabel}
            >
              <Check aria-hidden className="@md:hidden" />
              <span className="hidden @md:inline">{tab === 'xml' && !applying ? t.codeApply : saveLabel}</span>
            </Button>
          </>
        }
      />

      {tab === 'xml' && path.length > 0 && (
        <nav aria-label={t.codePath} className="flex h-7 shrink-0 items-center gap-1 overflow-hidden border-b border-border px-2 text-[12.5px] text-muted-foreground">
          {path.map((step, i) => {
            const last = i === path.length - 1;
            const named = last && step.id === inspector?.id ? inspector.displayLabel || inspector.name : '';
            return (
              <Fragment key={step.id}>
                {i > 0 && <ChevronRight aria-hidden className="size-3 shrink-0" />}
                <button
                  type="button"
                  onClick={() => goTo(step.id)}
                  className={cn(
                    'cursor-pointer truncate rounded-control px-1 hover:bg-fill hover:text-foreground',
                    last ? 'min-w-16 font-medium text-foreground' : 'shrink-[3] min-w-6',
                    FOCUS_RING,
                  )}
                >
                  {named || `${typeName(step.type)} #${step.id}`}
                </button>
              </Fragment>
            );
          })}
        </nav>
      )}

      {tab === 'script' && scripts.length > 0 && (
        <div className="flex h-8 shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-3">
          <span className="mr-1 shrink-0 text-[12.5px] text-muted-foreground">
            {typeName(inspector?.type ?? '')} #{inspector?.id}
          </span>
          {scripts.map((s) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setActiveScript(s.name)}
              aria-pressed={activeScript === s.name}
              className={cn(
                'flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-2 font-mono text-detail',
                activeScript === s.name ? 'bg-selected text-foreground' : 'text-muted-foreground hover:bg-fill hover:text-foreground',
                FOCUS_RING,
              )}
            >
              {s.name}
              {s.isLocal && <span aria-hidden className="size-1.5 rounded-full bg-primary" />}
              {hasDraft(s.name) && (
                <span title={t.unsavedDraft} className="font-bold text-warning">
                  *
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-border bg-destructive/10 px-3 py-1.5 text-dense text-destructive">
          <AlertCircle aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate" title={error}>{error}</span>
        </div>
      )}

      <div className="min-h-0 flex-1">
        {tab === 'xml' && (
          <Editor
            height="100%"
            language="xml"
            theme={monacoTheme}
            value={draftXml}
            onMount={(ed) => {
              onMount(ed);
              showSelected();
            }}
            onChange={(val) => {
              setDraftXml(val ?? '');
              setDirty(true);
            }}
            options={{ ...EDITOR_OPTIONS, lineNumbers: 'on', wordWrap: 'off', tabSize: 4 }}
          />
        )}
        {tab !== 'xml' && inspector && outdated && codeDraft && (
          <div className="flex h-full flex-col">
            <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-warning/10 px-3 py-1.5 text-dense text-warning">
              <span className="min-w-40 flex-1">{t.draftOutdated}</span>
              <Button size="sm" variant="primary" onClick={() => onDraftsChange((prev) => rebaseDraft(prev, place, savedCode))}>
                {t.draftKeepMine}
              </Button>
              <Button size="sm" variant="outline" className="text-destructive" onClick={() => onDraftsChange((prev) => discardDraft(prev, place))}>
                {t.draftTakeReport}
              </Button>
            </div>
            <CodeDiff original={savedCode} modified={codeDraft.text} language={tab === 'sql' ? 'sql' : 'javascript'} theme={monacoTheme} />
          </div>
        )}
        {tab !== 'xml' && inspector && !outdated && (
          <Editor
            // One editor per script: Cmd+Z never brings back the text of another one
            key={codeKey}
            height="100%"
            language={tab === 'sql' ? 'sql' : 'javascript'}
            theme={monacoTheme}
            value={codeDraft?.text ?? savedCode}
            onMount={onMount}
            onChange={handleCodeChange}
            options={EDITOR_OPTIONS}
          />
        )}
      </div>

      <div className="flex h-[26px] shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t border-border px-3 text-[12px] text-muted-foreground">
        {hasEditor && <span>{t.codeCursor.replace('{l}', String(cursor.lineNumber)).replace('{c}', String(cursor.column))}</span>}
        {tab === 'xml' && (
          <span className="flex items-center gap-1.5">
            {wellFormed ? (
              <CheckCircle2 aria-hidden className="size-3.5 text-success" />
            ) : (
              <AlertCircle aria-hidden className="size-3.5 text-destructive" />
            )}
            {wellFormed ? t.codeXmlOk : t.codeXmlBad}
          </span>
        )}
        {status}
        <span className="ml-auto">{tab === 'xml' ? 'XML' : tab === 'sql' ? 'SQL' : 'JavaScript'}</span>
        {version}
      </div>
    </div>
  );
});
