import { forwardRef, Fragment, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import Editor from '@monaco-editor/react';
import { ChevronsDownUp, ChevronsUpDown, AlertCircle, Check, CheckCircle2, ChevronDown, ChevronRight, MessageSquarePlus, MessageSquareText, RotateCcw, Search, Settings, Table2, WrapText, Zap } from 'lucide-react';
import { discardDraft, elementAt, elementData, elementRange, findDraft, isOutdated, keepDraft, lineInView, rebaseDraft, type CodeDraft, type CodeDrafts } from '../lib/code-drafts';
import type { ElementInspector, ElementNode } from '../types';
import type { Messages } from '../i18n';
import { mergeText } from '../lib/merge-text';
import type { SetAside } from '../lib/report-session';
import { checkXml } from '../lib/xml-problem';
import { xmlMistake } from '../lib/code-hints';
import { scriptMistakeText, xmlMistakeText } from '../lib/code-hint-text';
import { CodeHints } from './CodeHints';
import { CodeDiff } from './CodeDiff';
import { DbSchemaBrowser } from './DbSchemaBrowser';
import { comfortText } from '../lib/data-comfort-text';
import { apart, openQuery } from '../lib/sql-names';
import { CodeFind } from './CodeFind';
import { AskAi } from './AskAi';
import { CodeMenu, type ReportActions } from './CodeMenu';
import { ScriptList } from './ScriptList';
import { openCount, ReportNotesPanel, useReportNotes } from './ReportNotes';
import { codePlace, codeTarget, type Note } from '../lib/annotations';
import { multiText } from '../lib/multi-annot-text';
import { definitionAt, nameAt } from '../lib/code-links';
import type { CodeSelection } from '../lib/chat-refs';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { SegmentedControl } from './ui/segmented-control';
import { Toolbar } from './ui/toolbar';
import { codeBarFold } from '../lib/toolbar-fold';
import { Menu, withKeys, type MenuEntry } from './ui/menu';
import { actionFor, PAGE_ACTION, useKeys } from '../lib/shortcuts';
import { cn, FOCUS_RING } from '../lib/cn';
import { EDITOR_OPTIONS } from '../monacoSetup';
import { shouldAutoApply } from '../lib/auto-apply';
import { typeName } from '../lib/element-name';
import { codeFirst, hasCode, scriptOwner } from '../lib/script-events';
import { CODE_FONT, codeFontSize } from '../lib/code-font';
import { useCodeTheme } from '../lib/look';
import { useCodeOptions } from '../lib/code-options';
import { useSetting } from '../lib/settings';

export interface CodePanelHandle {
  /** Applies the XML typed in the panel */
  flushPending: () => Promise<boolean>;
  typedXml: () => string;
}

interface Props {
  /** The name shown for an element, when it has one */
  nameOf?: (id: number) => string | null | undefined;
  /** Path of the report */
  report: string;
  xml: string;
  /** The JDBC sources of the report: their tables can be shown beside a query */
  databases: ElementNode[];
  selectedId: number | null;
  inspector: ElementInspector | null;
  t: Messages;
  /** `onSnapshot` gets the XML and revision as BIRT writes it back, before the panel receives it */
  onApplyXml: (xml: string, onSnapshot?: (xml: string, revision?: string) => void, baseRevision?: string) => Promise<void>;
  /** Script and SQL text typed but not applied: it is kept when another element is selected */
  drafts: CodeDrafts;
  onDraftsChange: (change: (drafts: CodeDrafts) => CodeDrafts) => void;
  onApplyDraft: (draft: CodeDraft) => Promise<void>;
  /** XML typed but not applied */
  /** Typed XML that changes made elsewhere have replaced, until the user takes it back or drops it */
  aside: SetAside[];
  onTyped: (change: { xmlTyped?: boolean; aside?: SetAside[] }) => void;
  /** Applied, set aside or dropped: nothing new was typed */
  onMoved: (change: { xmlTyped?: boolean; aside?: SetAside[] }) => void;
  /** The typed XML gave way to a change made elsewhere: the panel offers it back */
  onReplaced?: () => void;
  /** The status of the window, in the footer when no other bar shows it */
  status?: ReactNode;
  version?: ReactNode;
  /** Selects the element clicked in the XML */
  onSelect?: (id: number) => void;
  /** The element whose script the user asked to open, until it is on screen */
  scriptAsked: number | null;
  /** The script to show, and its line. Without it, the first one */
  scriptPlace?: { name: string; line: number } | null;
  onScriptShown: () => void;
  /** The line of the XML the user asked to see, until it is on screen */
  xmlLineAsked?: number | null;
  onXmlLineShown?: () => void;
  onSettings: () => void;
  /** Points the AI chat at the selected text */
  onAskAi: (selection: CodeSelection) => void;
  /** What the right-click menu of the XML does with the element at the cursor */
  element: {
    /** A cell, row, column or page: neither copied nor deleted alone. Null when the report does not have it (yet) */
    isFixed: (id: number) => boolean | null;
    show: (id: number) => void;
    rename: (id: number) => void;
    duplicate: (id: number) => void;
    remove: (id: number) => void;
  };
}

type CodeTab = 'xml' | 'script' | 'sql';

/** The selected element and its parents, from the outside in */
type PathStep = { id: number; type: string; extension: string | null };
function pathTo(xml: string, id: number): PathStep[] {
  let el: Element | null = new DOMParser().parseFromString(xml, 'application/xml').querySelector(`[id="${id}"]`);
  const path: PathStep[] = [];
  for (; el; el = el.parentElement) {
    const own = el.getAttribute('id');
    // "text-data" is the TextData of the app; the report itself is not a step
    if (own && el.tagName !== 'report') {
      path.unshift({ id: Number(own), type: el.tagName.replace(/(^|-)(\w)/g, (_, __, letter) => letter.toUpperCase()), extension: el.getAttribute('extensionName') });
    }
  }
  return path;
}

const TextSizeIcon = ({ sign }: { sign: string }) => (
  <span aria-hidden className="text-[13px] font-semibold leading-none">A{sign}</span>
);

export const CodePanel = forwardRef<CodePanelHandle, Props>(function CodePanel(
  { report, xml, databases, selectedId, inspector, t, onApplyXml, drafts, onDraftsChange, onApplyDraft, aside, onTyped, onMoved, onReplaced, status, version, onSelect, scriptAsked, scriptPlace, onScriptShown, xmlLineAsked, onXmlLineShown, onSettings, onAskAi, element, nameOf },
  ref,
) {
  const [tab, setTab] = useState<CodeTab>('xml');
  const [typed, drawTyped] = useState({ text: xml, dirty: false, base: xml });
  const { text: draftXml, dirty } = typed;
  // Read and told at once: a change elsewhere, a save or a close can come before the next drawing
  const typedRef = useRef(typed);
  /** `base`: the text the typing started from. Without it, the one shown before the first key */
  function showText(text: string, dirty: boolean, base = typedRef.current.dirty ? typedRef.current.base : typedRef.current.text) {
    typedRef.current = { text, dirty, base };
    drawTyped(typedRef.current);
  }
  // The text to take back and the report changed the same lines: which one stays is asked
  const [clashing, setClashing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeScript, setActiveScript] = useState<string>('');
  // Reached once the editor shows the script
  const [lineAsked, setLineAsked] = useState<number | null>(null);
  const [scriptListOpen, setScriptListOpen] = useState(true);
  const editorRef = useRef<any>(null);
  // The editor on screen, for the find bar
  const [editor, setEditor] = useState<any>(null);
  const [finding, setFinding] = useState<'find' | 'replace' | null>(null);
  // After Escape, Tab leaves the editor
  const [tabLeaves, setTabLeaves] = useState(false);
  const markRef = useRef<{ clear: () => void; getRange: (index: number) => { startLineNumber: number; endLineNumber: number } | null } | null>(null);
  // The line of the selected element that is on screen, and the width of the editor it was seen at
  const inView = useRef<number | null>(null);
  const seenWidth = useRef(0);

  const sqlProp = inspector?.properties.find((p) => p.name === 'queryText');
  const scripts = codeFirst(inspector?.scripts || []);
  // The script or SQL shown in the editor
  const codeName = tab === 'sql' ? 'queryText' : activeScript;
  const codeKey = `${inspector?.id}/${codeName}`;
  const place = { report, id: inspector?.id ?? 0, type: inspector?.type ?? '', name: codeName };
  const savedCode = String((tab === 'sql' ? sqlProp : scripts.find((s) => s.name === activeScript))?.value || '');
  const codeDraft = findDraft(drafts, place);
  const outdated = codeDraft !== undefined && isOutdated(codeDraft, place.type, savedCode);
  // The first mistake the editor sees in the script on screen, and whether applying it waits for an answer
  const [mistake, setMistake] = useState<{ key: string; line: number; column: number; message: string; code: string } | null>(null);
  const [warned, setWarned] = useState(false);
  const scriptProblem = tab === 'script' && !outdated && mistake?.key === codeKey ? mistake : null;
  useEffect(() => setWarned(false), [codeKey, codeDraft?.text]);
  function showPlace({ line, column }: { line: number; column: number }) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column });
    editor.focus();
  }
  const hasDraft = (name: string) => findDraft(drafts, { ...place, name }) !== undefined;
  const monacoTheme = useCodeTheme();
  const [cursor, setCursor] = useState({ lineNumber: 1, column: 1 });
  const path = useMemo(() => {
    const steps = selectedId ? pathTo(xml, selectedId) : [];
    // The inner boxes of a crosstab have no name in the app: only what they hold is shown
    return steps.filter((step) => step.id === selectedId || !step.extension || t.canvasTypes[step.extension]);
  }, [xml, selectedId, t]);
  const xmlProblem = useMemo(() => {
    const seen = checkXml(draftXml);
    if (!seen) return null;
    const found = xmlMistake(draftXml);
    if (!found) return { ...seen, message: t.codeHints.other };
    const before = draftXml.slice(0, found.offset);
    return { line: before.split('\n').length, column: found.offset - before.lastIndexOf('\n'), message: xmlMistakeText(found, t.codeHints) };
  }, [draftXml, t]);
  const wellFormed = xmlProblem === null;

  const keys = useKeys();
  const [autoSetting, setAutoSetting] = useSetting('autoApply');
  const [toolbarLabels] = useSetting('toolbarLabels');
  const autoApply = autoSetting === 'on';
  const [applyDelay] = useSetting('autoApplyDelay');
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  useEffect(() => {
    const el = root.current!;
    const observer = new ResizeObserver(() => el.clientWidth && setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // What the report holds now, also while an apply is on its way
  const xmlRef = useRef(xml);
  xmlRef.current = xml;
  const inFlight = useRef<Promise<boolean> | null>(null);
  const inFlightTextRef = useRef<string | null>(null);
  const ackRevisionRef = useRef<string | undefined>(undefined);
  const failedRef = useRef<string | null>(null);
  // The report XML that comes from this text: the typed text stays, so the cursor does not move
  const keepRef = useRef<string | null>(null);

  useEffect(() => {
    const own = keepRef.current === xml;
    keepRef.current = null;
    if (own) return;
    ackRevisionRef.current = undefined;
    // Cmd+Z then brings back typed text that was not applied, instead of undoing the typing with it
    if (tab === 'xml') editorRef.current?.pushUndoStop();
    const now = typedRef.current;
    showText(xml, false);
    setClashing(false);
    if (now.dirty) onMoved({ xmlTyped: false, ...(now.text !== xml && { aside: [...aside, { base: now.base, text: now.text }] }) });
    if (now.dirty && now.text !== xml) onReplaced?.();
    setError(null);
  }, [xml]);

  const toApply = () => shouldAutoApply({ enabled: autoApply, dirty, wellFormed, applying, text: draftXml, failed: failedRef.current });
  // Before an edit made elsewhere, which would replace the typed text
  const blurRef = useRef(() => {});
  blurRef.current = () => {
    if (tab === 'xml' && toApply()) void handleApplyXml(true);
  };

  useEffect(() => {
    if (!toApply()) return;
    const timer = setTimeout(() => void handleApplyXml(true), Number(applyDelay));
    return () => clearTimeout(timer);
  }, [autoApply, applyDelay, dirty, wellFormed, applying, draftXml, xml]);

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

  const [wrapSetting, setWrap] = useSetting('codeWrap');
  const wrap = wrapSetting === 'on';
  const codeOptions = useCodeOptions();
  const applyRef = useRef(() => {});
  const [fontSize, setFontSize] = useSetting('codeFontSize');
  const resizeText = (step: number) => setFontSize(codeFontSize(fontSize + step));
  const layout = { ariaLabel: t.codeEditorLabel };

  function selectAtCursor() {
    const editor = editorRef.current;
    const model = editor?.getModel?.();
    if (!model) return;
    const id = elementAt(model.getValue(), model.getOffsetAt(editor.getPosition()));
    if (id != null) onSelect?.(id);
  }

  const clickRef = useRef(selectAtCursor);
  clickRef.current = () => {
    // A drag that selects text is not a click
    if (tab === 'xml' && editorRef.current?.getSelection()?.isEmpty()) selectAtCursor();
  };

  function onMount(ed: any) {
    editorRef.current = ed;
    setEditor(ed);
    // The Tab key writes in the editor. Without the mouse, Escape gives it back to the page.
    let leaves = false;
    const leaveWithTab = (on: boolean) => {
      leaves = on;
      setTabLeaves(on);
    };
    ed.onDidBlurEditorText(() => leaveWithTab(false));
    ed.onMouseDown(() => leaveWithTab(false));
    // Cmd+Enter in the editor applies the text; it does not render
    ed.onKeyDown((e: any) => {
      const { key } = e.browserEvent;
      // The first Escape closes the suggestions, when there are some
      if (key === 'Escape') {
        if (!document.querySelector('.suggest-widget.visible')) leaveWithTab(true);
      } else if (key === 'Tab' && leaves) {
        // Hidden from the editor, the key does what it does in a page
        e.stopPropagation();
        return;
      } else if (key !== 'Tab' && key !== 'Shift') leaveWithTab(false);
      // `CodeMenu` has the other ones
      const action = actionFor(e.browserEvent, 'code');
      if (action !== 'codeApply' && action !== 'save' && action !== 'render' && action !== 'searchAll') return;
      e.preventDefault();
      e.stopPropagation();
      if (action === 'codeApply') applyRef.current();
      else window.dispatchEvent(new CustomEvent(PAGE_ACTION, { detail: action }));
    });
    setCursor(ed.getPosition() ?? { lineNumber: 1, column: 1 });
    ed.onMouseUp((e: any) => e.target.position && clickRef.current());
    ed.onDidBlurEditorText(() => blurRef.current());
    ed.onDidChangeCursorPosition((e: any) => setCursor(e.position));
  }

  // Show the selected element: a bar beside its block, its ID and its data marked, all scrolled into view
  function showSelected() {
    const editor = editorRef.current;
    const model = editor?.getModel?.();
    if (tab !== 'xml' || !model) return;
    const block = selectedId ? elementRange(model.getValue(), selectedId) : null;
    markRef.current?.clear();
    if (!block) return;
    const from = model.getPositionAt(block.start);
    const to = model.getPositionAt(block.end);
    const range = { startLineNumber: from.lineNumber, startColumn: 1, endLineNumber: to.lineNumber, endColumn: 1 };
    const marks = elementData(model.getValue(), selectedId!);
    const span = ({ start, end }: { start: number; end: number }) => {
      const a = model.getPositionAt(start);
      const b = model.getPositionAt(end);
      return { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column };
    };
    markRef.current = editor.createDecorationsCollection([
      { range, options: { isWholeLine: true, className: 'xml-selected-line', linesDecorationsClassName: 'xml-selected-mark' } },
      ...marks.data.map((part) => ({ range: span(part), options: { isWholeLine: true, className: 'xml-data-line', linesDecorationsClassName: 'xml-data-mark' } })),
      ...(marks.id ? [{ range: span(marks.id), options: { inlineClassName: 'xml-selected-id' } }] : []),
    ]);
    // Never move the cursor of someone who is typing
    if (editor.hasTextFocus()) return;
    editor.revealRangeInCenterIfOutsideViewport(range);
    // A block taller than the editor shows from its opening tag
    const seen = editor.getVisibleRanges()[0];
    if (seen && (from.lineNumber < seen.startLineNumber || from.lineNumber > seen.endLineNumber)) editor.revealLineNearTop(from.lineNumber);
    // In a tall block the data may still be below the view. A data set starts with its name, source and columns: it stays there.
    if (marks.data.length && !/^<[\w-]*data-set\b/.test(model.getValue().slice(block.start, block.start + 40))) {
      const line = model.getPositionAt(marks.data[0].start).lineNumber;
      if (!editor.getVisibleRanges().some((r: any) => line >= r.startLineNumber && line <= r.endLineNumber)) editor.revealLineInCenter(line);
    }
    editor.setPosition(from);
  }

  function noteView() {
    const block = markRef.current?.getRange(0);
    inView.current = block ? lineInView(block, editorRef.current.getVisibleRanges()) : null;
  }

  /** A new width wraps the lines anew, and the same scroll shows others: the selected element comes back when it was in view */
  function keepInView(ed: any) {
    let waiting = 0;
    seenWidth.current = ed.getLayoutInfo().width;
    const isResized = () => ed.getLayoutInfo().width !== seenWidth.current;
    ed.onDidScrollChange((e: any) => e.scrollTopChanged && !isResized() && noteView());
    ed.onDidLayoutChange(() => {
      if (!isResized() || waiting) return;
      waiting = requestAnimationFrame(() => {
        waiting = 0;
        const { width } = ed.getLayoutInfo();
        // The editor is gone, or its panel is hidden: its line waits
        if (editorRef.current !== ed || !ed.getModel() || width < 40) return;
        seenWidth.current = width;
        if (inView.current !== null) ed.revealLineInCenterIfOutsideViewport(inView.current);
        noteView();
      });
    });
  }

  useEffect(() => {
    showSelected();
    if (tab === 'xml' && editorRef.current?.getModel?.()) noteView();
    // The editor gets the new text one render after `xml`
  }, [selectedId, tab, xml, draftXml]);

  useEffect(() => {
    const first = scripts.find((s) => hasDraft(s.name)) || scripts[0];
    setActiveScript(first?.name || '');
    if ((tab === 'script' && !first) || (tab === 'sql' && !sqlProp)) setTab('xml');
  }, [inspector?.id]);

  // After the effect above, which picks the script of a newly selected element
  useEffect(() => {
    if (scriptAsked === null) return;
    // Another element was selected meanwhile
    if (scriptAsked !== selectedId) return onScriptShown();
    if (inspector?.id !== scriptAsked) return;
    if (scripts.length > 0) {
      setTab('script');
      const wanted = scripts.find((s) => s.name === scriptPlace?.name);
      setActiveScript((wanted ?? scripts[0]).name);
      if (wanted) setLineAsked(scriptPlace!.line);
    }
    onScriptShown();
  }, [scriptAsked, selectedId, inspector]);
  useEffect(() => {
    // The editor of the script before may still be there
    if (lineAsked === null || tab !== 'script' || editor?.getModel()?.getValue() !== (codeDraft?.text ?? savedCode)) return;
    setLineAsked(null);
    showPlace({ line: lineAsked, column: 1 });
  }, [lineAsked, tab, editor, codeKey]);
  // Last: the element selected at the same time scrolls the XML too
  useEffect(() => {
    if (xmlLineAsked == null) return;
    if (tab !== 'xml') return setTab('xml');
    // The editor of a script may still be there
    if (editor?.getModel()?.getLanguageId() !== 'xml') return;
    showPlace({ line: xmlLineAsked, column: 1 });
    onXmlLineShown?.();
  }, [xmlLineAsked, tab, editor]);

  function handleApplyXml(auto = false): Promise<boolean> {
    const sent = typedRef.current.text;
    inFlightTextRef.current = sent;
    const run = (async () => {
      setApplying(true);
      setError(null);
      try {
        await onApplyXml(
          sent,
          (next, nextRevision) => {
            const typing = auto || typedRef.current.text !== sent;
            if (typing && next !== xmlRef.current) keepRef.current = next;
            if (nextRevision) ackRevisionRef.current = nextRevision;
          },
          ackRevisionRef.current,
        );
        failedRef.current = null;
        // What was typed meanwhile is still to be applied
        const { text } = typedRef.current;
        const more = text !== sent && text !== xmlRef.current;
        showText(text, more, sent);
        onMoved({ xmlTyped: more });
        return true;
      } catch (e: any) {
        failedRef.current = sent;
        setError(e.message || 'Invalid BIRT XML');
        return false;
      } finally {
        setApplying(false);
        inFlight.current = null;
        inFlightTextRef.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }

  async function handleApplyCode(anyway = false) {
    if (!codeDraft) return;
    if (scriptProblem && !anyway) return setWarned(true);
    setWarned(false);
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
    typedXml: () => typedRef.current.text,
    flushPending: async () => {
      while (inFlight.current) {
        const appliedText = inFlightTextRef.current;
        // Refused: the report may have changed elsewhere, and the text is about to be set aside. It must not go a second time
        if (!(await inFlight.current)) return false;
        if (!typedRef.current.dirty && typedRef.current.text === appliedText) return true;
      }
      return typedRef.current.dirty ? handleApplyXml() : true;
    },
  }));

  // The last text set aside, in the report as it is now
  const clash = useMemo(() => (clashing && aside.length > 0 ? mergeText(aside.at(-1)!.base, aside.at(-1)!.text, xml) : null), [clashing, aside, xml]);
  /** Puts the typed text back in the report as it is now, with what was changed elsewhere */
  function takeBack(keep?: 'mine' | 'theirs') {
    const now = typedRef.current;
    const { base, text } = aside.at(-1)!;
    const merged = mergeText(base, text, xml);
    if (merged.clashes.length > 0 && !keep) return setClashing(true);
    setClashing(false);
    const back = merged[keep ?? 'mine'];
    // Not applied by itself: the user sees it first
    failedRef.current = back;
    setTab('xml');
    showText(back, back !== xml, xml);
    // What is typed now takes the last turn: each text can be reached again
    onTyped({ xmlTyped: back !== xml, aside: [...(now.dirty ? [{ base: now.base, text: now.text }] : []), ...aside.slice(0, -1)] });
  }

  const querySource = tab === 'sql' && !outdated ? String(inspector?.properties.find((p) => p.name === 'dataSource')?.value ?? '') : '';
  const database = databases.find((d) => d.name === querySource);
  const [tablesOpen, setTablesOpen] = useState(false);
  // The tables chosen here or in the Data panel are written at the cursor of this query
  useEffect(() => {
    if (!querySource || !editor) return;
    return openQuery(querySource, (text) => {
      const ed = editorRef.current;
      const model = ed.getModel();
      const range = ed.getSelection();
      const all: string = model.getValue();
      const [start, end] = [range.getStartPosition(), range.getEndPosition()].map((at) => model.getOffsetAt(at));
      ed.pushUndoStop();
      ed.executeEdits('tables', [{ range, text: apart(all.slice(0, start), text, all.slice(end)), forceMoveMarkers: true }]);
      ed.pushUndoStop();
      ed.focus();
    });
  }, [querySource, editor]);

  // ---- Notes on the code ----

  const { notes, write, edit, writing, asked, taken } = useReportNotes();
  const [listing, setListing] = useState(false);
  const shownCode = tab === 'xml' ? draftXml : codeDraft?.text ?? savedCode;
  /** The note is about the text on screen */
  const isOnScreen = (note: Note) =>
    note.surface === 'code' && note.codeKind === tab && (tab === 'xml' || note.elementId === inspector?.id) && (tab !== 'script' || note.scriptName === activeScript);
  /** The notes about the text on screen, at the lines where that text is now */
  const codeNotes = notes.flatMap((note) => {
    if (note.surface !== 'code' || note.state === 'done' || !isOnScreen(note)) return [];
    const place = codePlace(note, shownCode);
    return place ? [{ note, ...place }] : [];
  });
  const notesRef = useRef(codeNotes);
  notesRef.current = codeNotes;
  const notesKey = codeNotes.map(({ note, startLine, endLine }) => `${note.id} ${note.n} ${note.state} ${startLine}-${endLine}`).join();

  /** Where a line of the editor is in the window */
  function lineAnchor(lineNumber: number, column = 1) {
    const at = editorRef.current.getScrolledVisiblePosition({ lineNumber, column });
    const box = editorRef.current.getDomNode().getBoundingClientRect();
    const top = box.top + Math.max(0, Math.min(at?.top ?? 0, box.height - 24));
    return { left: box.left + Math.max(0, at?.left ?? 40), top, bottom: top + (at?.height ?? 21) };
  }

  function annotateSelection() {
    const ed = editorRef.current;
    const model = ed?.getModel();
    const range = ed?.getSelection();
    if (!model || !range || writing) return;
    const startLine = range.startLineNumber;
    // A selection of whole lines ends at the start of the next one
    const endLine = range.endColumn === 1 && range.endLineNumber > startLine ? range.endLineNumber - 1 : range.endLineNumber;
    const wholeLines = model.getValueInRange({ startLineNumber: startLine, startColumn: 1, endLineNumber: endLine, endColumn: model.getLineMaxColumn(endLine) });
    // A part of a password could not be told from other text: its whole line can
    const text = range.isEmpty() || /encrypted-property/.test(wholeLines) ? wholeLines : model.getValueInRange({ ...range, startLineNumber: startLine, startColumn: range.startColumn, endLineNumber: endLine, endColumn: endLine === range.endLineNumber ? range.endColumn : model.getLineMaxColumn(endLine) });
    if (!text.trim()) return;
    const elementId = tab === 'xml' ? elementAt(model.getValue(), model.getOffsetAt({ lineNumber: startLine, column: Math.max(range.isEmpty() ? model.getLineFirstNonWhitespaceColumn(startLine) : range.startColumn, 1) })) : inspector?.id;
    write(
      codeTarget({ codeKind: tab, ...(tab === 'script' && { scriptName: activeScript }), startLine, endLine, text: text.replace(/\r\n/g, '\n'), ...(elementId != null && { elementId }) }),
      lineAnchor(endLine, range.startColumn),
    );
  }

  // A mark beside the lines of each note, and its number at the end of the first one
  useEffect(() => {
    const model = editor?.getModel?.();
    if (!model || !codeNotes.length) return;
    const last = model.getLineCount();
    const marks = editor.createDecorationsCollection(
      notesRef.current.filter(({ startLine }) => startLine <= last).flatMap(({ note, startLine, endLine }) => {
        const end = model.getLineMaxColumn(startLine);
        return [
          { range: { startLineNumber: startLine, startColumn: 1, endLineNumber: Math.min(endLine, last), endColumn: 1 }, options: { isWholeLine: true, className: 'code-note-line', linesDecorationsClassName: 'code-note-mark', hoverMessage: { value: `${note.n}. ${note.text.replace(/[\\`*_{}[\]()#+\-.!<>|]/g, '\\$&')}` } } },
          { range: { startLineNumber: startLine, startColumn: end, endLineNumber: startLine, endColumn: end }, options: { showIfCollapsed: true, after: { content: `\u00a0${note.n}\u00a0`, inlineClassName: 'code-note-pin', inlineClassNameAffectsLetterSpacing: true } } },
        ];
      }),
    );
    const click = editor.onMouseDown((e: any) => {
      const hit = e.target.element?.closest?.('.code-note-pin, .code-note-mark');
      if (!hit || !e.target.position) return;
      const line = e.target.position.lineNumber;
      const found = notesRef.current.filter((one) => line >= one.startLine && line <= one.endLine);
      const one = found.find(({ note }) => hit.textContent?.trim() === String(note.n)) ?? found[0];
      if (one) edit(one.note, lineAnchor(line));
    });
    return () => {
      marks.clear();
      click.dispose();
    };
  }, [editor, notesKey, tab, codeKey]);

  // Asked from the list of the notes: its tab, then its line once the editor has the text
  useEffect(() => {
    if (asked?.surface !== 'code') return;
    if (asked.codeKind !== 'xml' && inspector?.id !== asked.elementId) return;
    if (tab !== asked.codeKind) {
      const there = asked.codeKind === 'xml' || (asked.codeKind === 'sql' ? sqlProp : scripts.length > 0);
      return there ? setTab(asked.codeKind) : taken();
    }
    if (tab === 'script' && asked.scriptName && activeScript !== asked.scriptName) {
      return scripts.some((s) => s.name === asked.scriptName) ? setActiveScript(asked.scriptName) : taken();
    }
    if (editor?.getModel?.()?.getValue().replace(/\r\n/g, '\n') !== shownCode.replace(/\r\n/g, '\n')) return;
    taken();
    showPlace({ line: codePlace(asked, shownCode)?.startLine ?? Math.min(asked.startLine, editor.getModel().getLineCount()), column: 1 });
  }, [asked, tab, activeScript, inspector, editor, shownCode]);

  const hasEditor = tab === 'xml' || (!!inspector && !outdated);
  const find = () => setFinding((open) => (open ? null : 'find'));
  const run = (action: string) => () => {
    editorRef.current?.focus();
    editorRef.current?.getAction(action)?.run();
  };
  // An outline of the report: sections open, their elements folded. Monaco skips the block
  // holding the cursor, so it goes to the top first
  const foldOutline = () => {
    editorRef.current?.setPosition({ lineNumber: 1, column: 1 });
    run('editor.unfoldAll')();
    run('editor.foldLevel3')();
    editorRef.current?.setScrollTop(0);
  };
  const cursorAt = () => editorRef.current.getModel().getOffsetAt(editorRef.current.getPosition());
  const targetId = () => elementAt(editorRef.current.getModel().getValue(), cursorAt());
  const onTarget = (action: (id: number) => void) => () => {
    const id = targetId();
    if (id != null && element.isFixed(id) !== null) action(id);
  };
  const reportActions: ReportActions = {
    target: () => {
      const id = targetId();
      const fixed = id == null ? null : element.isFixed(id);
      return id == null || fixed === null ? null : { id, fixed };
    },
    hasDefinition: () => definitionAt(editorRef.current.getModel().getValue(), cursorAt()) !== null,
    goToDefinition: () => {
      const model = editorRef.current.getModel();
      const span = definitionAt(model.getValue(), cursorAt());
      if (!span) return;
      const from = model.getPositionAt(span.start);
      const to = model.getPositionAt(span.end);
      const range = { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column };
      editorRef.current.focus();
      editorRef.current.setSelection(range);
      editorRef.current.revealRangeInCenter(range);
    },
    // The find bar starts from the selected text
    findUses: () => {
      const ed = editorRef.current;
      const model = ed.getModel();
      const at = ed.getPosition();
      const name = nameAt(model.getValue(), cursorAt());
      const before = name === null ? -1 : model.getLineContent(at.lineNumber).lastIndexOf(name, at.column - 1);
      if (ed.getSelection().isEmpty() && name !== null && before >= 0) {
        ed.setSelection({ startLineNumber: at.lineNumber, startColumn: before + 1, endLineNumber: at.lineNumber, endColumn: before + 1 + name.length });
      }
      setFinding(null);
      // Opened anew, to read this name
      requestAnimationFrame(() => setFinding('find'));
    },
    showPreview: onTarget(element.show),
    rename: onTarget(element.rename),
    duplicate: onTarget(element.duplicate),
    remove: onTarget(element.remove),
  };
  const tools = [
    ...(database ? [{ id: 'tables', label: comfortText().schema.drawer, icon: <Table2 aria-hidden />, pressed: tablesOpen, onSelect: () => setTablesOpen(!tablesOpen) }] : []),
    { id: 'find', label: t.codeFind, shortcut: keys('codeFind'), icon: <Search aria-hidden />, pressed: finding !== null, disabled: !hasEditor, onSelect: find },
    {
      id: 'wrap',
      label: t.codeWrap,
      icon: <WrapText aria-hidden />,
      pressed: wrap,
      dividerBefore: true,
      onSelect: () => setWrap(wrap ? 'off' : 'on'),
    },
    { id: 'fold', label: t.codeFoldAll, icon: <ChevronsDownUp aria-hidden />, disabled: !hasEditor, onSelect: foldOutline },
    { id: 'unfold', label: t.codeUnfoldAll, shortcut: keys('codeUnfoldAll'), icon: <ChevronsUpDown aria-hidden />, disabled: !hasEditor, onSelect: run('editor.unfoldAll') },
    { id: 'annotate', label: multiText().notes.selection, icon: <MessageSquarePlus aria-hidden />, disabled: !hasEditor, dividerBefore: true, onSelect: annotateSelection },
    { id: 'notes', label: multiText().notes.list(openCount(notes)), icon: <MessageSquareText aria-hidden />, pressed: listing, onSelect: () => setListing((v) => !v) },
    { id: 'smaller', label: t.codeSmaller, icon: <TextSizeIcon sign="−" />, disabled: fontSize <= CODE_FONT.min, dividerBefore: true, onSelect: () => resizeText(-1) },
    { id: 'larger', label: t.codeLarger, icon: <TextSizeIcon sign="+" />, disabled: fontSize >= CODE_FONT.max, onSelect: () => resizeText(1) },
  ];
  const written = scripts.filter(hasCode).length;
  const tabs: { value: CodeTab; label: string; tooltip?: string }[] = [{ value: 'xml', label: 'XML' }];
  if (scripts.length > 0) {
    const unsaved = scripts.some((s) => hasDraft(s.name));
    tabs.push({
      value: 'script',
      label: `${t.scripts} ${written}/${scripts.length}${unsaved ? ' *' : ''}`,
      tooltip: unsaved ? t.unsavedDraft : undefined,
    });
  }
  if (sqlProp) {
    const unsaved = hasDraft('queryText');
    tabs.push({ value: 'sql', label: `SQL${unsaved ? ' *' : ''}`, tooltip: unsaved ? t.unsavedDraft : undefined });
  }

  const canSave = tab === 'xml' ? dirty : !!codeDraft && !outdated;
  const saveLabel = withKeys({ label: applying ? t.applying : t.codeApply, shortcut: keys('codeApply') });
  const scriptName = tab === 'script' && scripts.length > 0;
  const { tabsAsMenu, endInMenu } = codeBarFold(width, tabs.length, scriptName, toolbarLabels === 'on');
  const scriptEntries = scripts.map((sc) => ({
    id: sc.name,
    label: `${sc.name}${hasCode(sc) ? ' •' : ''}${hasDraft(sc.name) ? ' *' : ''}`,
    checked: activeScript === sc.name,
    onSelect: () => setActiveScript(sc.name),
  }));
  const scriptNotes: Record<string, string> = t.scriptNotes[scriptOwner(inspector?.type ?? '')];
  const toggleAuto = () => setAutoSetting(autoApply ? 'off' : 'on');
  const discard = () => {
    if (tab !== 'xml') return onDraftsChange((prev) => discardDraft(prev, place));
    failedRef.current = null;
    showText(xml, false);
    onMoved({ xmlTyped: false });
    setError(null);
  };
  applyRef.current = () => {
    if (canSave && !applying) void (tab === 'xml' ? handleApplyXml() : handleApplyCode());
  };

  const menu: MenuEntry[] = [
    ...(endInMenu && canSave ? [{ id: 'discard', label: t.discardDraft, icon: <RotateCcw aria-hidden />, disabled: applying, onSelect: () => discard() }] : []),
    ...(endInMenu && tab === 'xml' ? [{ id: 'auto', label: t.codeAutoApply, icon: <Zap aria-hidden />, checked: autoApply, onSelect: toggleAuto }] : []),
    { id: 'settings', label: t.settings.openCode, icon: <Settings aria-hidden />, dividerBefore: endInMenu, onSelect: onSettings },
  ];

  return (
    <div ref={root} className="@container flex h-full flex-col border-r border-border bg-background">
      <Toolbar
        label={t.codeToolbar}
        moreLabel={t.codeMore}
        className="[&>div]:justify-start"
        start={
          <>
            {tabsAsMenu ? (
              <Menu
                align="start"
                entries={[
                  ...tabs.map((x) => ({ id: x.value, label: x.label, checked: tab === x.value, onSelect: () => setTab(x.value) })),
                  ...(scriptName ? scriptEntries.map((e, i) => ({ ...e, dividerBefore: i === 0 })) : []),
                  ...(scriptName ? [{ id: 'script-list', label: t.scriptEvents, checked: scriptListOpen, dividerBefore: true, onSelect: () => setScriptListOpen(!scriptListOpen) }] : []),
                ]}
                trigger={
                  <Button variant="ghost" size="sm" className="min-w-0 max-w-32 px-1.5">
                    <span className="truncate">{scriptName ? `${tabs.find((x) => x.value === tab)?.label} · ${activeScript}` : tabs.find((x) => x.value === tab)?.label}</span>
                    <ChevronDown aria-hidden />
                  </Button>
                }
              />
            ) : (
              <SegmentedControl label={t.codeToolbar} value={tab} onValueChange={setTab} options={tabs} />
            )}
            {scriptName && !tabsAsMenu && (
              <Button
                variant="ghost"
                size="sm"
                className="min-w-0 px-1.5 font-mono"
                title={t.scriptEvents}
                aria-expanded={scriptListOpen}
                onClick={() => setScriptListOpen(!scriptListOpen)}
              >
                <span className="max-w-28 truncate">{activeScript}</span>
                <ChevronDown aria-hidden className={cn(scriptListOpen && 'rotate-180')} />
              </Button>
            )}
            <span aria-hidden className="hidden h-4 w-px shrink-0 bg-border @xs:block" />
          </>
        }
        items={tools}
        menu={menu}
        end={
          <>
            {canSave && !endInMenu && (
              <IconButton label={t.discardDraft} caption={t.draftDrop} disabled={applying} onClick={discard}>
                <RotateCcw aria-hidden />
              </IconButton>
            )}
            {tab === 'xml' && !endInMenu && (
              <IconButton label={t.codeAutoHint} caption={t.codeAutoApply} pressed={autoApply} className={cn(autoApply && 'text-primary')} onClick={toggleAuto}>
                <Zap aria-hidden />
              </IconButton>
            )}
            <Button
              size="sm"
              variant={canSave ? 'primary' : 'outline'}
              className="h-[26px] px-1.5 @md:px-3"
              disabled={!canSave || applying}
              onClick={() => applyRef.current()}
              aria-label={saveLabel}
              title={saveLabel}
            >
              <Check aria-hidden className="@md:hidden" />
              <span className="hidden @md:inline">{applying ? t.applying : t.codeApply}</span>
            </Button>
          </>
        }
      />

      {tab === 'xml' && path.length > 0 && (
        <nav aria-label={t.codePath} className="flex h-7 shrink-0 items-center gap-1 overflow-hidden border-b border-border px-2 text-[12.5px] text-muted-foreground">
          {path.map((step, i) => {
            const last = i === path.length - 1;
            const named = nameOf?.(step.id);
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
                  {named || `${typeName(t, step.type, step.extension)} #${step.id}`}
                </button>
              </Fragment>
            );
          })}
        </nav>
      )}

      {error && (
        <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-border bg-destructive/10 px-3 py-1.5 text-dense text-destructive">
          <AlertCircle aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate" title={error}>{error}</span>
        </div>
      )}

      {warned && scriptProblem && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-warning/10 px-3 py-1.5 text-dense text-warning">
          <span className="min-w-40 flex-1">{t.scriptMistake.replace('{n}', String(scriptProblem.line))}</span>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setWarned(false);
              showPlace(scriptProblem);
            }}
          >
            {t.scriptMistakeShow}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void handleApplyCode(true)}>
            {t.scriptMistakeApply}
          </Button>
        </div>
      )}

      {aside.length > 0 && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-warning/10 px-3 py-1.5 text-dense text-warning">
          <span className={clash ? 'w-full' : 'min-w-40 flex-1'}>{clash ? t.xmlClash : t.xmlReplaced}{aside.length > 1 && ` (${aside.length})`}</span>
          {clash && (
            <ul className="order-last max-h-32 w-full overflow-auto text-foreground">
              {clash.clashes.map((c) => (
                <li key={c.line} className="grid grid-cols-[auto_1fr] gap-x-2 py-0.5">
                  <span className="col-span-2 text-muted-foreground">{t.xmlClashLine.replace('{n}', String(c.line))}</span>
                  {([[t.xmlClashMine, c.mine], [t.xmlClashTheirs, c.theirs]] as const).map(([who, lines]) => (
                    <Fragment key={who}>
                      <span>{who}</span>
                      <span className="line-clamp-3 whitespace-pre-wrap break-all font-mono">{lines.trim() || t.xmlClashNothing}</span>
                    </Fragment>
                  ))}
                </li>
              ))}
            </ul>
          )}
          <Button size="sm" variant="primary" onClick={() => takeBack(clash ? 'mine' : undefined)}>
            {clash ? t.xmlKeepMine : t.xmlRestore}
          </Button>
          {clash && <Button size="sm" variant="outline" onClick={() => takeBack('theirs')}>{t.xmlKeepTheirs}</Button>}
          <Button size="sm" variant="outline" onClick={() => {
            setClashing(false);
            onMoved({ aside: aside.slice(0, -1) });
          }}>
            {t.xmlForget}
          </Button>
        </div>
      )}

      {scriptName && scriptListOpen && (
        <ScriptList
          t={t}
          active={activeScript}
          onPick={setActiveScript}
          rows={scripts.map(({ name, value }) => {
            const draft = findDraft(drafts, { ...place, name });
            return { name, note: scriptNotes[name], code: draft?.text ?? String(value ?? ''), unsaved: draft !== undefined };
          })}
        />
      )}

      <div className="flex min-h-0 flex-1">
      <div className="relative min-h-0 min-w-0 flex-1">
        {listing && <ReportNotesPanel codeOf={(note) => (isOnScreen(note) ? shownCode : undefined)} onClose={() => setListing(false)} t={t} />}
        {finding && editor && hasEditor && (
          <CodeFind
            editor={editor}
            replacing={finding === 'replace'}
            onReplacing={(open) => setFinding(open ? 'replace' : 'find')}
            onClose={() => {
              setFinding(null);
              editorRef.current?.focus();
            }}
            t={t}
          />
        )}
        {editor && hasEditor && (
          <CodeHints
            editor={editor}
            problem={tab === 'xml' ? xmlProblem : scriptProblem && { line: scriptProblem.line, message: scriptMistakeText(scriptProblem.code, scriptProblem.message, t.codeHints) }}
            xml={xml}
            t={t.codeHints}
          />
        )}
        {editor && hasEditor && <CodeMenu editor={editor} t={t} canAsk onAnnotate={annotateSelection} onFind={(replacing) => setFinding(replacing ? 'replace' : 'find')} report={tab === 'xml' ? reportActions : undefined} />}
        {editor && hasEditor && (
          <AskAi
            editor={editor}
            label={t.sendToAi}
            onAsk={(selection) =>
              onAskAi({
                ...selection,
                report,
                language: tab === 'script' ? 'javascript' : tab,
                ...(tab !== 'xml' && { name: codeName, elementId: inspector?.id }),
              })
            }
          />
        )}
        {tab === 'xml' && (
          <Editor
            height="100%"
            language="xml"
            theme={monacoTheme}
            value={draftXml}
            onMount={(ed) => {
              onMount(ed);
              showSelected();
              noteView();
              keepInView(ed);
            }}
            onChange={(val) => {
              showText(val ?? '', true);
              onTyped({ xmlTyped: true });
            }}
            options={{ ...EDITOR_OPTIONS, ...codeOptions, ...layout, wordBasedSuggestions: 'off' }}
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
            <CodeDiff original={savedCode} modified={codeDraft.text} language={tab === 'sql' ? 'sql' : 'javascript'} theme={monacoTheme} options={codeOptions} />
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
            onValidate={(markers) => {
              // 8: an error, not a hint
              const first = markers.filter((m) => m.severity === 8).sort((a, b) => a.startLineNumber - b.startLineNumber)[0];
              setMistake(first ? { key: codeKey, line: first.startLineNumber, column: first.startColumn, message: first.message, code: String(typeof first.code === 'object' ? first.code.value : first.code ?? '') } : null);
            }}
            options={{ ...EDITOR_OPTIONS, ...codeOptions, ...layout }}
          />
        )}
      </div>
      {database && tablesOpen && (
        <aside aria-label={comfortText().schema.drawer} className="flex w-1/2 max-w-72 shrink-0 flex-col border-l border-border">
          <DbSchemaBrowser key={database.id} source={database} t={t} className="flex-1" />
        </aside>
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
            {xmlProblem ? (
              <button
                type="button"
                className={cn('cursor-pointer rounded underline underline-offset-2 hover:text-foreground', FOCUS_RING)}
                onClick={() => showPlace(xmlProblem)}
              >
                {t.codeXmlBadAt.replace('{n}', String(xmlProblem.line))}
              </button>
            ) : (
              t.codeXmlOk
            )}
          </span>
        )}
        {scriptProblem && (
          <button
            type="button"
            title={scriptProblem.message}
            className={cn('flex cursor-pointer items-center gap-1.5 rounded underline underline-offset-2 hover:text-foreground', FOCUS_RING)}
            onClick={() => showPlace(scriptProblem)}
          >
            <AlertCircle aria-hidden className="size-3.5 text-destructive" />
            {t.codeScriptBadAt.replace('{n}', String(scriptProblem.line))}
          </button>
        )}
        {tabLeaves && <span role="status">{t.codeTabLeaves}</span>}
        {status}
        <span className="ml-auto">{tab === 'xml' ? 'XML' : tab === 'sql' ? 'SQL' : 'JavaScript'}</span>
        {version}
      </div>
    </div>
  );
});
