import { useState } from 'react';
import type { Messages } from '../i18n';
import { extraText } from '../lib/extra-text';
import { freeName } from '../lib/form-text';
import type { ElementNode } from '../types';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { SegmentedControl } from './ui/segmented-control';

export interface NewPage {
  name: string;
  orientation: 'portrait' | 'landscape';
  like?: number;
  from?: number;
}

/** Creates a master page like the one on screen, and starts it at an element of the body */
export function NewPageDialog({ pages, like, from, onCreate, onClose, t }: {
  pages: ElementNode[];
  like?: number;
  /** The selected element of the body, and its name on screen */
  from?: { id: number; label: string };
  onCreate: (page: NewPage) => Promise<void>;
  onClose: () => void;
  t: Messages;
}) {
  const text = extraText().page;
  const taken = pages.map((p) => p.name || '');
  const [orientation, setOrientation] = useState<NewPage['orientation']>('landscape');
  const [own, setOwn] = useState<string | null>(null);
  const [start, setStart] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = (own ?? freeName(orientation === 'landscape' ? text.landscapeName : text.portrait, taken)).trim();
  const used = taken.includes(name);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name || used || busy) return;
    setBusy(true);
    try {
      await onCreate({ name, orientation, ...(like != null && { like }), ...(from && start && { from: from.id }) });
      onClose();
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={text.title}
      closeLabel={t.closeDialog}
      onClose={onClose}
      className="max-w-md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="new-page" disabled={!name || used || busy}>{text.create}</Button>
        </>
      }
    >
      <form id="new-page" onSubmit={(e) => void submit(e)} className="space-y-3">
        <p className="text-muted-foreground">{text.intro}</p>
        <SegmentedControl label={text.orientation} value={orientation} onValueChange={setOrientation} className="w-fit" options={[{ value: 'portrait', label: text.portrait }, { value: 'landscape', label: text.landscape }]} />
        <Field label={text.name}>
          {(id) => <Input id={id} autoFocus value={own ?? name} onChange={(e) => setOwn(e.target.value)} />}
        </Field>
        {used && <p role="alert" className="text-destructive">{text.taken}</p>}
        {from ? (
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" checked={start} onChange={(e) => setStart(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>
              {text.from} <span className="font-medium">({from.label})</span>
              <span className="block text-detail text-muted-foreground">{text.fromHint}</span>
            </span>
          </label>
        ) : (
          <p className="text-detail text-muted-foreground">{text.noFrom}</p>
        )}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </form>
    </Dialog>
  );
}
