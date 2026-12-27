import { useState } from 'react';
import { api, type ApiError } from '../api';
import type { Messages } from '../i18n';
import type { PageVariable, ReportSnapshot } from '../types';
import { comfortText } from '../lib/data-comfort-text';
import { fill } from '../lib/data-text';
import { ExpressionField } from './ExpressionField';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { InlineAlert } from './ui/inline-alert';
import { SegmentedControl } from './ui/segmented-control';

interface Props {
  t: Messages;
  onClose: () => void;
  onChanged: (report: ReportSnapshot) => void;
}

/** Creates a variable of the report, or changes one. */
export function PageVariablesDialog({ reportId, variable, t, onClose, onChanged }: Props & { reportId: number; variable?: PageVariable }) {
  const text = comfortText().variables;
  const [name, setName] = useState(variable?.name ?? '');
  const [type, setType] = useState<PageVariable['type']>(variable?.type ?? 'page');
  const [value, setValue] = useState(variable?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.changeVariable({ op: variable ? 'update' : 'add', oldName: variable?.name, name: name.trim(), type, value });
      onChanged(res.report);
      onClose();
    } catch (err) {
      setError((err as ApiError).code === 'NAME_TAKEN' ? comfortText().taken : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={variable ? text.edit : text.add}
      closeLabel={t.closeDialog}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="page-variable" disabled={busy || !name.trim()}>{variable ? text.save : text.create}</Button>
        </>
      }
    >
      <form id="page-variable" onSubmit={save} className="flex flex-col gap-3">
        <p className="text-muted-foreground">{text.intro}</p>
        <Field label={text.name} hint={variable && name.trim() !== variable.name ? text.renamed : undefined}>
          {(id, hint) => <Input id={id} aria-describedby={hint} autoFocus required className="font-mono" value={name} onChange={(e) => setName(e.target.value)} placeholder={text.nameExample} />}
        </Field>
        <div className="flex flex-col gap-1">
          <span className="font-medium">{text.scope}</span>
          <SegmentedControl
            label={text.scope}
            value={type}
            onValueChange={setType}
            className="self-start"
            options={[{ value: 'page', label: text.page }, { value: 'report', label: text.report }]}
          />
          <p className="text-detail text-muted-foreground">{type === 'page' ? text.pageHint : text.reportHint}</p>
        </div>
        <Field label={text.value} hint={text.valueHint}>
          {(id) => (
            <ExpressionField
              id={id} t={t} label={text.value} javascriptOnly className="font-mono" placeholder="0"
              place={{ elementId: reportId, property: variable ? `pageVariables.${variable.name}` : 'pageVariables' }}
              value={value} onChange={setValue} onApply={(edit) => setValue(edit.value)}
            />
          )}
        </Field>
        {error && <InlineAlert title={error} />}
      </form>
    </Dialog>
  );
}

/** Formulas still read this variable: only the user can decide to delete it. */
export function RemoveVariableDialog({ name, count, t, onClose, onChanged }: Props & { name: string; count: number }) {
  const text = comfortText().variables;
  const [error, setError] = useState('');
  return (
    <Dialog
      title={text.remove}
      closeLabel={t.closeDialog}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" autoFocus onClick={onClose}>{t.cancel}</Button>
          <Button
            variant="outline"
            size="sm"
            className="text-destructive"
            onClick={() => api.changeVariable({ op: 'remove', oldName: name, agreed: true }).then((res) => { onChanged(res.report); onClose(); }, (e: Error) => setError(e.message))}
          >
            {text.removeAnyway}
          </Button>
        </>
      }
    >
      <p>{fill(text.used, { name, places: count === 1 ? text.onePlace : fill(text.places, { count: String(count) }) })}</p>
      {error && <InlineAlert className="mt-3" title={error} />}
    </Dialog>
  );
}
