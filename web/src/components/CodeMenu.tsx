import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlignLeft, BookPlus, SpellCheck, MessageSquarePlus, ArrowRight, ArrowRightToLine, ClipboardPaste, Copy, CopyPlus, Pencil, Replace, ScanSearch, Scissors, Search, Slash, Sparkles, TextSelect, Trash2, WholeWord } from 'lucide-react';
import type { Messages } from '../i18n';
import { multiText } from '../lib/multi-annot-text';
import { PortalContext } from './ui/portal';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { useSpellingMenu } from './CodeHints';
import { fill } from '../lib/code-hint-text';
import { actionFor, isFreedInCode, useKeys, type ShortcutId } from '../lib/shortcuts';

interface Props {
  editor: any;
  t: Messages;
  /** Present where the AI chat can be asked about the text */
  canAsk?: boolean;
  /** Present where the text can be annotated */
  onAnnotate?: () => void;
  /** Opens the find bar of the app; without it, the one of the editor */
  onFind?: (replacing: boolean) => void;
  /** Entries about the report element at the cursor, in the XML */
  report?: ReportActions;
}

export interface ReportActions {
  /** The element at the cursor */
  target: () => { id: number; fixed: boolean } | null;
  hasDefinition: () => boolean;
  goToDefinition: () => void;
  findUses: () => void;
  showPreview: () => void;
  rename: () => void;
  duplicate: () => void;
  remove: () => void;
}

const EDITOR_ACTIONS: Partial<Record<ShortcutId, string>> = {
  codeFind: 'actions.find',
  codeReplace: 'editor.action.startFindReplaceAction',
  codeChangeAll: 'editor.action.changeAll',
  codeComment: 'editor.action.commentLine',
  codeUnfoldAll: 'editor.unfoldAll',
  codeDefinition: 'birt.definition',
  codeUses: 'birt.uses',
  codeShowPreview: 'birt.preview',
  codeRename: 'birt.rename',
  sendToAi: 'birt.ask-ai',
};

/** The right-click menu of a code editor. The one of the editor itself exists in English only. */
export function CodeMenu({ editor, t, canAsk, onAnnotate, onFind, report }: Props) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [blocked, setBlocked] = useState(false);
  // Inside the open dialog, which keeps the focus to itself
  const dialog = useContext(PortalContext);

  useEffect(() => {
    const listener = editor.onContextMenu((e: any) => {
      e.event.preventDefault();
      e.event.stopPropagation();
      setBlocked(false);
      setAt({ x: e.event.browserEvent.clientX, y: e.event.browserEvent.clientY });
    });
    return () => listener.dispose();
  }, [editor]);

  const reportRef = useRef(report);
  reportRef.current = report;
  const inReport = !!report;
  useEffect(() => {
    if (!inReport) return;
    const add = (id: string, action: (r: ReportActions) => void) =>
      editor.addAction({ id, label: id, run: () => reportRef.current && action(reportRef.current) });
    const actions = [
      add('birt.definition', (r) => r.goToDefinition()),
      add('birt.uses', (r) => r.findUses()),
      add('birt.preview', (r) => r.showPreview()),
      add('birt.rename', (r) => r.target() && r.rename()),
    ];
    return () => actions.forEach((a) => a.dispose());
  }, [editor, inReport]);

  // The keys of the user, before those of the editor
  const keys = useKeys();
  const findRef = useRef(onFind);
  findRef.current = onFind;
  useEffect(() => {
    const listener = editor.onKeyDown((e: any) => {
      const id = actionFor(e.browserEvent, 'code');
      const finds = findRef.current && (id === 'codeFind' || id === 'codeReplace');
      const action = id && editor.getAction(EDITOR_ACTIONS[id] ?? '');
      if (!finds && !action && (id || !isFreedInCode(e.browserEvent))) return;
      e.preventDefault();
      e.stopPropagation();
      if (finds) findRef.current!(id === 'codeReplace');
      else void action?.run();
    });
    return () => listener.dispose();
  }, [editor]);

  const spelling = useSpellingMenu(editor, at !== null);
  if (!at) return null;

  const run = (action: string) => () => {
    editor.focus();
    void editor.getAction(action)?.run();
  };
  async function copy(remove: boolean) {
    const selection = editor.getSelection();
    try {
      await navigator.clipboard.writeText(editor.getModel().getValueInRange(selection));
      editor.focus();
      if (!remove) return;
      editor.pushUndoStop();
      editor.executeEdits('menu', [{ range: selection, text: '' }]);
      editor.pushUndoStop();
    } catch {
      // Refused by the browser: nothing is removed, and the editor tries its own way
      run(remove ? 'editor.action.clipboardCutAction' : 'editor.action.clipboardCopyAction')();
    }
  }
  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      editor.focus();
      if (text) editor.trigger('menu', 'paste', { text });
    } catch {
      // The browser refused: the menu says which keys work
      setBlocked(true);
      setAt(at);
    }
  }

  const none = editor.getSelection()?.isEmpty() ?? true;
  const target = report?.target() ?? null;
  const items: ContextMenuItem[] = [
    ...(spelling
      ? [
          ...(spelling.suggestions ?? []).map((word) => ({ label: word, icon: <SpellCheck aria-hidden />, onClick: () => spelling.replace(word) })),
          ...(spelling.suggestions?.length === 0 && !spelling.own ? [{ label: fill(t.codeHints.noSuggestion, { word: spelling.word }), icon: <SpellCheck aria-hidden />, disabled: true, onClick: () => {} }] : []),
          { label: fill(spelling.own ? t.codeHints.removeWord : t.codeHints.addWord, { word: spelling.word }), icon: <BookPlus aria-hidden />, onClick: spelling.toggle },
        ]
      : []),
    ...(canAsk ? [{ label: t.sendToAi, icon: <Sparkles aria-hidden />, shortcut: keys('sendToAi'), dividerBefore: !!spelling, onClick: run('birt.ask-ai') }] : []),
    ...(onAnnotate ? [{ label: multiText().notes.selection, icon: <MessageSquarePlus aria-hidden />, onClick: onAnnotate }] : []),
    { label: t.cut, icon: <Scissors aria-hidden />, shortcut: 'Cmd+X', disabled: none, dividerBefore: canAsk, onClick: () => void copy(true) },
    { label: t.copy, icon: <Copy aria-hidden />, shortcut: 'Cmd+C', disabled: none, onClick: () => void copy(false) },
    { label: blocked ? t.pasteBlocked : t.paste, icon: <ClipboardPaste aria-hidden />, shortcut: 'Cmd+V', disabled: blocked, onClick: () => void paste() },
    {
      label: t.selectAll,
      icon: <TextSelect aria-hidden />,
      shortcut: 'Cmd+A',
      onClick: () => {
        editor.focus();
        editor.setSelection(editor.getModel().getFullModelRange());
      },
    },
    { label: t.codeFind, icon: <Search aria-hidden />, shortcut: keys('codeFind'), dividerBefore: true, onClick: onFind ? () => onFind(false) : run('actions.find') },
    { label: t.replace, icon: <Replace aria-hidden />, shortcut: keys('codeReplace'), onClick: onFind ? () => onFind(true) : run('editor.action.startFindReplaceAction') },
    { label: t.codeChangeAll, icon: <WholeWord aria-hidden />, shortcut: keys('codeChangeAll'), onClick: run('editor.action.changeAll') },
    ...(report
      ? [
          { label: t.codeShowPreview, icon: <ArrowRight aria-hidden />, shortcut: keys('codeShowPreview'), disabled: !target, dividerBefore: true, onClick: report.showPreview },
          { label: t.codeDefinition, icon: <ArrowRightToLine aria-hidden />, shortcut: keys('codeDefinition'), disabled: !report.hasDefinition(), onClick: report.goToDefinition },
          { label: t.codeUses, icon: <ScanSearch aria-hidden />, shortcut: keys('codeUses'), onClick: report.findUses },
          { label: t.codeRename, icon: <Pencil aria-hidden />, shortcut: keys('codeRename'), disabled: !target, dividerBefore: true, onClick: report.rename },
          { label: t.codeDuplicate, icon: <CopyPlus aria-hidden />, disabled: !target || target.fixed, onClick: report.duplicate },
          { label: t.codeDelete, icon: <Trash2 aria-hidden />, danger: true, disabled: !target || target.fixed, onClick: report.remove },
        ]
      : [{ label: t.codeComment, icon: <Slash aria-hidden />, shortcut: keys('codeComment'), dividerBefore: true, onClick: run('editor.action.commentLine') }]),
    // The editor can lay out scripts only, not XML or SQL
    ...(editor.getModel()?.getLanguageId() === 'javascript'
      ? [
          { label: t.codeTidy, icon: <AlignLeft aria-hidden />, onClick: run('editor.action.formatDocument') },
          { label: t.codeTidySelection, icon: <AlignLeft aria-hidden />, disabled: none, onClick: run('editor.action.formatSelection') },
        ]
      : []),
  ];

  return createPortal(<ContextMenu x={at.x} y={at.y} items={items} onClose={() => setAt(null)} />, dialog ?? document.body);
}
