import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Pencil, Sparkles, SquareMousePointer } from 'lucide-react';
import type { Messages } from '../i18n';
import { Button } from './ui/button';

/** Text selected in the rendered report; the box is in window coordinates */
export interface PickedText {
  text: string;
  /** The report element that printed it */
  id: number | null;
  box: { left: number; top: number; bottom: number; width: number };
}

interface Props {
  picked: PickedText;
  /** The whole text of the element, when it is written in the report itself */
  editable: string | null;
  t: Messages;
  onAsk: () => void;
  onSelect: () => void;
  onEdit: (text: string) => Promise<void>;
  onClose: () => void;
}

/** What can be done with the text selected in the preview. */
export function PreviewTextBar({ picked, editable, t, onAsk, onSelect, onEdit, onClose }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [place, setPlace] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = bar.current!;
    const { left, top, bottom, width } = picked.box;
    const below = bottom + 8;
    setPlace({
      left: Math.max(8, Math.min(window.innerWidth - w - 8, left + width / 2 - w / 2)),
      top: Math.max(8, below + h > window.innerHeight - 8 ? top - h - 8 : below),
    });
  }, [picked, draft === null, error]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => !bar.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  async function save() {
    if (draft === null || saving) return;
    if (draft === editable) return onClose();
    setSaving(true);
    try {
      await onEdit(draft);
      onClose();
    } catch (e: any) {
      setError(e.message);
      setSaving(false);
    }
  }

  const then = (action: () => void) => () => {
    onClose();
    action();
  };

  return createPortal(
    <div
      ref={bar}
      role="toolbar"
      aria-label={t.previewText}
      style={place}
      className="fixed z-50 rounded-card border border-border bg-raised p-1 text-foreground shadow-float"
    >
      {draft === null ? (
        <div className="flex items-center gap-0.5">
          <Button variant="ghost" size="sm" onClick={then(onAsk)}>
            <Sparkles aria-hidden />
            {t.sendToAi}
          </Button>
          {editable !== null && (
            <Button variant="ghost" size="sm" onClick={() => setDraft(editable)}>
              <Pencil aria-hidden />
              {t.previewEditText}
            </Button>
          )}
          {picked.id !== null && (
            <Button variant="ghost" size="sm" onClick={then(onSelect)}>
              <SquareMousePointer aria-hidden />
              {t.previewSelect}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={then(() => void navigator.clipboard.writeText(picked.text).catch(() => {}))}>
            <Copy aria-hidden />
            {t.copy}
          </Button>
        </div>
      ) : (
        <div className="w-80 p-1">
          <textarea
            autoFocus
            rows={2}
            value={draft}
            aria-label={t.previewEditText}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              void save();
            }}
            className="block max-h-40 w-full resize-none rounded-control border border-border bg-field px-2 py-1 text-dense outline-none [field-sizing:content] focus:border-ring"
          />
          {error && <p role="alert" className="pt-1 text-dense text-destructive">{error}</p>}
          <div className="flex justify-end gap-1 pt-1.5">
            <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
            <Button variant="primary" size="sm" disabled={saving} onClick={() => void save()}>{t.previewReplace}</Button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
