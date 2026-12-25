import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { KeyCode, KeyMod } from 'monaco-editor';
import { Sparkles } from 'lucide-react';
import { cn, FOCUS_RING } from '../lib/cn';

export interface EditorSelection {
  from: number;
  to: number;
  text: string;
}

/** The button that floats above the text selected in a code editor. */
export function AskAi({ editor, label, onAsk }: { editor: any; label: string; onAsk: (selection: EditorSelection) => void }) {
  const [node] = useState(() => document.createElement('div'));
  const [shown, setShown] = useState(false);

  function ask() {
    const model = editor.getModel();
    let range = editor.getSelection();
    if (!model || !range) return;
    // Nothing selected: the line of the cursor
    if (range.isEmpty()) range = range.setStartPosition(range.startLineNumber, 1).setEndPosition(range.startLineNumber, model.getLineMaxColumn(range.startLineNumber));
    const text = model.getValueInRange(range);
    if (!text.trim()) return;
    // A selection of whole lines ends at the start of the next one
    const to = range.endColumn === 1 && range.endLineNumber > range.startLineNumber ? range.endLineNumber - 1 : range.endLineNumber;
    setShown(false);
    onAsk({ from: range.startLineNumber, to, text });
  }
  const askRef = useRef(ask);
  askRef.current = ask;

  useEffect(() => {
    let dragging = false;
    let at: { lineNumber: number; column: number } | null = null;
    const widget = {
      getId: () => 'birt.ask-ai',
      getDomNode: () => node,
      // 1: above the text, 2: below it when there is no room
      getPosition: () => at && { position: at, preference: [1, 2] },
    };
    const update = () => {
      const range = editor.getSelection();
      const text = !dragging && range && !range.isEmpty() ? editor.getModel()?.getValueInRange(range) : '';
      at = text?.trim() ? range.getStartPosition() : null;
      setShown(at !== null);
      editor.layoutContentWidget(widget);
    };
    editor.addContentWidget(widget);
    const listeners = [
      editor.onMouseDown((e: any) => {
        dragging = e.event.leftButton;
      }),
      editor.onDidChangeCursorSelection(update),
      // The menu has the same entry
      editor.onContextMenu(() => setShown(false)),
      // For the keyboard and the right-click menu
      editor.addAction({
        id: 'birt.ask-ai',
        label,
        keybindings: [KeyMod.CtrlCmd | KeyCode.KeyL],
        run: () => askRef.current(),
      }),
    ];
    // The button of the mouse may be released outside the editor
    const release = () => {
      if (!dragging) return;
      dragging = false;
      // Once the editor has its final selection
      requestAnimationFrame(update);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('mouseup', release);
    update();
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('mouseup', release);
      listeners.forEach((l) => l.dispose());
      editor.removeContentWidget(widget);
    };
  }, [editor, label, node]);

  return createPortal(
    shown && (
      <button
        type="button"
        // The editor keeps its selection
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={ask}
        className={cn(
          'my-1 flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-raised px-3 font-sans text-dense font-medium text-foreground shadow-md hover:bg-fill',
          FOCUS_RING,
        )}
      >
        <Sparkles aria-hidden className="size-3.5 text-primary" />
        {label}
      </button>
    ),
    node,
  );
}
