import { useRef } from 'react';
import type { ElementNode } from '../types';
import type { Messages } from '../i18n';
import { api } from '../api';
import type { ContentType } from '../lib/rich-text';
import { Modal } from './Modal';
import { RichTextEditor } from './RichTextEditor';

/** The words of a Text block. A window, so that a click beside it cannot lose what was typed. */
export function TextBlockDialog({ node, run, onClose, t }: { node: ElementNode; run: (work: Promise<unknown>) => unknown; onClose: () => void; t: Messages }) {
  const box = useRef<HTMLDivElement>(null);
  const text = node.text ?? '';
  const type = (node.contentType ?? null) as ContentType;
  function save(next: string, nextType: ContentType) {
    onClose();
    const changes = [
      ...(next !== text ? [{ name: 'content', value: next }] : []),
      ...(nextType !== type && nextType ? [{ name: 'contentType', value: nextType }] : []),
    ];
    // One undo step for both
    if (changes.length) run(api.setProperties(node.id, changes));
  }
  /** Escape belongs to the editor, which asks before it loses something, also after a click beside it */
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return false;
    if (!box.current?.contains(e.target as Node)) {
      const field = box.current?.querySelector<HTMLElement>('[contenteditable="true"], textarea');
      field?.focus();
      field?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    }
    return true;
  }
  return (
    <Modal label={t.richText.editor} onClose={onClose} onKey={onKey} closeOnBackdrop={false}>
      <div ref={box} className="w-full max-w-xl">
        <RichTextEditor key={node.id} text={text} contentType={type} labels={t.richText} onSave={save} onCancel={onClose} className="w-full" />
      </div>
    </Modal>
  );
}
