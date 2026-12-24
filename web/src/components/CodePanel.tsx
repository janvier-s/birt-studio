import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Check, Code2, Database, FileCode, AlertCircle, RotateCcw } from 'lucide-react';
import { discardDraft, findDraft, isOutdated, keepDraft, rebaseDraft, type CodeDraft, type CodeDrafts } from '../lib/code-drafts';
import type { ElementInspector } from '../types';
import type { Messages } from '../i18n';
import { CodeDiff } from './CodeDiff';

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
  onApplyXml: (xml: string) => Promise<void>;
  /** Script and SQL text typed but not applied: it is kept when another element is selected */
  drafts: CodeDrafts;
  onDraftsChange: (change: (drafts: CodeDrafts) => CodeDrafts) => void;
  onApplyDraft: (draft: CodeDraft) => Promise<void>;
  /** XML typed but not applied */
  onDirtyChange?: (dirty: boolean) => void;
}

type CodeTab = 'xml' | 'script' | 'sql';

const UnsavedMark = ({ title }: { title: string }) => (
  <span title={title} className="font-bold text-red-600 dark:text-red-400">
    *
  </span>
);

export const CodePanel = forwardRef<CodePanelHandle, Props>(function CodePanel(
  { report, xml, selectedId, inspector, theme, t, onApplyXml, drafts, onDraftsChange, onApplyDraft, onDirtyChange },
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
  const monacoTheme = theme === 'dark' ? 'vs-dark' : 'vs';

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    setDraftXml(xml);
    setDirty(false);
    setError(null);
  }, [xml]);

  // Show the selected element: its line is centred and coloured
  function showSelected() {
    const editor = editorRef.current;
    const model = editor?.getModel?.();
    if (tab !== 'xml' || !model) return;
    const range = selectedId ? model.findMatches(`id="${selectedId}"`, false, false, true, null, false)[0]?.range : null;
    markRef.current?.clear();
    if (!range) return;
    markRef.current = editor.createDecorationsCollection([
      { range, options: { isWholeLine: true, className: 'xml-selected-line', linesDecorationsClassName: 'xml-selected-mark' } },
    ]);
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

  async function handleApplyXml(): Promise<boolean> {
    setApplying(true);
    setError(null);
    try {
      await onApplyXml(draftXml);
      setDirty(false);
      return true;
    } catch (e: any) {
      setError(e.message || 'Invalid BIRT XML');
      return false;
    } finally {
      setApplying(false);
    }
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
    flushPending: async () => (dirty ? handleApplyXml() : true),
  }));

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 shrink-0 gap-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setTab('xml')}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
              tab === 'xml'
                ? 'bg-blue-600/15 dark:bg-blue-600/25 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            XML
          </button>
          {scripts.length > 0 && (
            <button
              onClick={() => setTab('script')}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
                tab === 'script'
                  ? 'bg-amber-600/15 dark:bg-amber-600/25 text-amber-700 dark:text-amber-300 font-medium'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <FileCode className="w-3.5 h-3.5" />
              {t.scripts} ({scripts.filter((s) => s.isLocal).length}/{scripts.length})
              {scripts.some((s) => hasDraft(s.name)) && <UnsavedMark title={t.unsavedDraft} />}
            </button>
          )}
          {sqlProp && (
            <button
              onClick={() => setTab('sql')}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
                tab === 'sql'
                  ? 'bg-emerald-600/15 dark:bg-emerald-600/25 text-emerald-700 dark:text-emerald-300 font-medium'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              SQL
              {hasDraft('queryText') && <UnsavedMark title={t.unsavedDraft} />}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {tab === 'xml' && (
            <button
              disabled={!dirty || applying}
              onClick={handleApplyXml}
              className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded transition ${
                dirty
                  ? 'bg-blue-600 hover:bg-blue-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-default'
              }`}
            >
              <Check className="w-3 h-3" />
              {applying ? t.applying : t.applyXml}
            </button>
          )}
          {tab !== 'xml' && codeDraft && !outdated && (
            <button
              disabled={applying}
              onClick={() => onDraftsChange((prev) => discardDraft(prev, place))}
              title={t.discardDraft}
              aria-label={t.discardDraft}
              className="p-1 rounded text-slate-500 hover:text-amber-600"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          {tab === 'script' && (
            <button
              disabled={!codeDraft || outdated || applying}
              onClick={handleApplyCode}
              className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded transition ${
                codeDraft && !outdated
                  ? 'bg-amber-600 hover:bg-amber-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-default'
              }`}
            >
              <Check className="w-3 h-3" />
              {t.saveScript}
            </button>
          )}
          {tab === 'sql' && (
            <button
              disabled={!codeDraft || outdated || applying}
              onClick={handleApplyCode}
              className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded transition ${
                codeDraft && !outdated
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-default'
              }`}
            >
              <Check className="w-3 h-3" />
              {t.saveSql}
            </button>
          )}
        </div>
      </div>

      {tab === 'script' && scripts.length > 0 && (
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 overflow-x-auto shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            #{inspector?.id} {inspector?.type}:
          </span>
          {scripts.map((s) => (
            <button
              key={s.name}
              onClick={() => setActiveScript(s.name)}
              className={`px-2 py-0.5 text-[11px] rounded border shrink-0 ${
                activeScript === s.name
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {s.name}
              {s.isLocal && <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-amber-500" />}
              {hasDraft(s.name) && <UnsavedMark title={t.unsavedDraft} />}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-200 border-b border-red-200 dark:border-red-800 shrink-0">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{error}</span>
        </div>
      )}

      <div className="flex-1 min-h-0">
        {tab === 'xml' && (
          <Editor
            height="100%"
            language="xml"
            theme={monacoTheme}
            value={draftXml}
            onMount={(ed) => {
              editorRef.current = ed;
              showSelected();
            }}
            onChange={(val) => {
              setDraftXml(val ?? '');
              setDirty(true);
            }}
            options={{
              minimap: { enabled: false },
              fontSize: 12,
              lineNumbers: 'on',
              wordWrap: 'off',
              tabSize: 4,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        )}
        {tab !== 'xml' && inspector && outdated && codeDraft && (
          <div className="flex flex-col h-full">
            <div role="alert" className="flex items-center gap-2 px-3 py-1.5 text-xs bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-b border-amber-200 dark:border-amber-800 shrink-0">
              <span className="flex-1">{t.draftOutdated}</span>
              <button
                onClick={() => onDraftsChange((prev) => rebaseDraft(prev, place, savedCode))}
                className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white shrink-0"
              >
                {t.draftKeepMine}
              </button>
              <button
                onClick={() => onDraftsChange((prev) => discardDraft(prev, place))}
                className="px-2 py-0.5 rounded border border-red-400 dark:border-red-700 text-red-700 dark:text-red-300 shrink-0"
              >
                {t.draftTakeReport}
              </button>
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
            onChange={handleCodeChange}
            options={{
              minimap: { enabled: false },
              fontSize: 12,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        )}
      </div>
    </div>
  );
});
