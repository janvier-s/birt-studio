import { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlignLeft, ClipboardPaste, Copy, Replace, Scissors, Search, Sparkles, TextSelect, WholeWord } from 'lucide-react';
import type { Messages } from '../i18n';
import { PortalContext } from './ui/portal';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';

interface Props {
  editor: any;
  t: Messages;
  /** Present where the AI chat can be asked about the text */
  canAsk?: boolean;
  /** Opens the find bar of the app; without it, the one of the editor */
  onFind?: (replacing: boolean) => void;
}

/** The right-click menu of a code editor. The one of the editor itself exists in English only. */
export function CodeMenu({ editor, t, canAsk, onFind }: Props) {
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
  const items: ContextMenuItem[] = [
    ...(canAsk ? [{ label: t.sendToAi, icon: <Sparkles aria-hidden />, shortcut: 'Cmd+L', onClick: run('birt.ask-ai') }] : []),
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
    { label: t.codeFind, icon: <Search aria-hidden />, shortcut: 'Cmd+F', dividerBefore: true, onClick: onFind ? () => onFind(false) : run('actions.find') },
    { label: t.replace, icon: <Replace aria-hidden />, shortcut: 'Cmd+Alt+F', onClick: onFind ? () => onFind(true) : run('editor.action.startFindReplaceAction') },
    { label: t.codeChangeAll, icon: <WholeWord aria-hidden />, shortcut: 'Cmd+F2', onClick: run('editor.action.changeAll') },
    // The editor can lay out scripts only, not XML or SQL
    ...(editor.getModel()?.getLanguageId() === 'javascript'
      ? [
          { label: t.codeTidy, icon: <AlignLeft aria-hidden />, dividerBefore: true, onClick: run('editor.action.formatDocument') },
          { label: t.codeTidySelection, icon: <AlignLeft aria-hidden />, disabled: none, onClick: run('editor.action.formatSelection') },
        ]
      : []),
  ];

  return createPortal(<ContextMenu x={at.x} y={at.y} items={items} onClose={() => setAt(null)} />, dialog ?? document.body);
}
