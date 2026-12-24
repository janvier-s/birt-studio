import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Check, Code2, Database, FileCode, AlertCircle } from 'lucide-react';
import type { ElementInspector } from '../types';
import type { Messages } from '../i18n';

export interface CodePanelHandle {
  flushPending: () => Promise<boolean>;
}

interface Props {
  xml: string;
  selectedId: number | null;
  inspector: ElementInspector | null;
  theme: 'light' | 'dark';
  t: Messages;
  onApplyXml: (xml: string) => Promise<void>;
  onUpdateProperty: (id: number, name: string, value: unknown) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

type CodeTab = 'xml' | 'script' | 'sql';

export const CodePanel = forwardRef<CodePanelHandle, Props>(function CodePanel(
  { xml, selectedId, inspector, theme, t, onApplyXml, onUpdateProperty, onDirtyChange },
  ref,
) {
  const [tab, setTab] = useState<CodeTab>('xml');
  const [draftXml, setDraftXml] = useState(xml);
  const [dirty, setDirty] = useState(false);
  const [scriptDirty, setScriptDirty] = useState(false);
  const [sqlDirty, setSqlDirty] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeScript, setActiveScript] = useState<string>('');
  const [scriptDraft, setScriptDraft] = useState<string>('');
  const [sqlDraft, setSqlDraft] = useState<string>('');
  const editorRef = useRef<any>(null);
  const markRef = useRef<{ clear: () => void } | null>(null);

  const sqlProp = inspector?.properties.find((p) => p.name === 'queryText');
  const scripts = inspector?.scripts || [];
  const savedScript = String(scripts.find((s) => s.name === activeScript)?.value || '');
  const savedSql = String(sqlProp?.value || '');
  const monacoTheme = theme === 'dark' ? 'vs-dark' : 'vs';

  useEffect(() => {
    onDirtyChange?.(dirty || scriptDirty || sqlDirty);
  }, [dirty, scriptDirty, sqlDirty, onDirtyChange]);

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
    if (scripts.length) {
      const firstSet = scripts.find((s) => s.isLocal) || scripts[0];
      setActiveScript(firstSet.name);
      setScriptDraft(String(firstSet.value || ''));
    } else {
      setActiveScript('');
      setScriptDraft('');
    }
    setScriptDirty(false);
  }, [inspector?.id]);

  // Follow undo/redo and AI edits, unless the user is typing
  useEffect(() => {
    if (!scriptDirty) setScriptDraft(savedScript);
  }, [savedScript]);

  useEffect(() => {
    if (sqlProp) {
      setSqlDraft(String(sqlProp.value || ''));
    } else if (tab === 'sql') {
      setTab('xml');
    }
    setSqlDirty(false);
  }, [inspector?.id, sqlProp?.value]);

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

  async function handleApplyScript(): Promise<boolean> {
    if (!inspector || !activeScript) return true;
    setApplying(true);
    setError(null);
    try {
      await onUpdateProperty(inspector.id, activeScript, scriptDraft);
      setScriptDirty(false);
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    } finally {
      setApplying(false);
    }
  }

  async function handleApplySql(): Promise<boolean> {
    if (!inspector) return true;
    setApplying(true);
    setError(null);
    try {
      await onUpdateProperty(inspector.id, 'queryText', sqlDraft);
      setSqlDirty(false);
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    } finally {
      setApplying(false);
    }
  }

  useImperativeHandle(
    ref,
    () => ({
      flushPending: async () => {
        if (tab === 'xml' && dirty) return handleApplyXml();
        if (tab === 'script' && scriptDirty) return handleApplyScript();
        if (tab === 'sql' && sqlDirty) return handleApplySql();
        if (dirty) return handleApplyXml();
        if (scriptDirty) return handleApplyScript();
        if (sqlDirty) return handleApplySql();
        return true;
      },
    }),
  );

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
          {tab === 'script' && (
            <button
              disabled={!scriptDirty || applying}
              onClick={handleApplyScript}
              className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded transition ${
                scriptDirty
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
              disabled={!sqlDirty || applying}
              onClick={handleApplySql}
              className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded transition ${
                sqlDirty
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
              onClick={() => {
                setActiveScript(s.name);
                setScriptDraft(String(s.value || ''));
                setScriptDirty(false);
              }}
              className={`px-2 py-0.5 text-[11px] rounded border shrink-0 ${
                activeScript === s.name
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {s.name}
              {s.isLocal && <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-amber-500" />}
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
        {tab === 'script' && (
          <Editor
            height="100%"
            language="javascript"
            theme={monacoTheme}
            value={scriptDraft}
            onChange={(val) => {
              setScriptDraft(val ?? '');
              setScriptDirty((val ?? '') !== savedScript);
            }}
            options={{
              minimap: { enabled: false },
              fontSize: 12,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        )}
        {tab === 'sql' && (
          <Editor
            height="100%"
            language="sql"
            theme={monacoTheme}
            value={sqlDraft}
            onChange={(val) => {
              setSqlDraft(val ?? '');
              setSqlDirty((val ?? '') !== savedSql);
            }}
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
