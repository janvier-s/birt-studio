import { useEffect, useState } from 'react';
import { CircleCheck, Pencil, Plug, Plus, Trash2 } from 'lucide-react';
import { api, type ApiError, type SavedConnection, type SavedConnections } from '../api';
import { cn } from '../lib/cn';
import { CONNECTION_TEXT, driverOf } from '../lib/connection-text';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { SegmentedControl } from './ui/segmented-control';

export const connectionText = () => CONNECTION_TEXT[document.documentElement.lang === 'en' ? 'en' : 'fr'];
type Draft = Omit<SavedConnection, 'id' | 'hasPassword'> & { id?: string; hasPassword?: boolean; password?: string };
const EMPTY: Draft = { name: '', url: 'jdbc:postgresql://localhost:5432/', driver: 'org.postgresql.Driver', user: '', writes: 'ask', aiWrites: false };

/** Chooses the database of the open BIRT, and keeps the list. `onChange` gives the list after each change. */
export function ConnectionsDialog({ saved, onChange, onClose }: { saved: SavedConnections; onChange: (next: SavedConnections) => void; onClose: () => void }) {
  const text = connectionText();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState('');
  const [removing, setRemoving] = useState('');
  const [tried, setTried] = useState<'busy' | 'works' | { detail: string } | null>(null);
  const change = (part: Partial<Draft>) => { setDraft((d) => d && { ...d, ...part }); setTried(null); setProblem(''); };
  const go = async (work: () => Promise<unknown>) => {
    setProblem('');
    try {
      await work();
    } catch (e) {
      setProblem(text.problems[(e as ApiError).code ?? ''] ?? (e as Error).message);
    }
  };
  const start = (next: Draft | null) => { setDraft(next); setTried(null); setProblem(''); setRemoving(''); };
  // Enter in the form saves it
  const save = () => go(async () => {
    const { connection } = await api.saveConnection(draft!);
    // A new one is made to be used now
    onChange(draft!.id ? await api.connections() : await api.chooseConnection(connection.id).catch(() => api.connections()));
    start(null);
  });
  const test = () => go(async () => {
    setTried('busy');
    try {
      const got = await api.testSavedConnection(draft!);
      setTried(got.connected ? 'works' : { detail: got.detail || got.code });
    } catch (e) {
      setTried(null);
      throw e;
    }
  });

  if (draft) {
    return (
      <Dialog title={draft.id ? draft.name || text.edit : text.add} closeLabel={text.close} onClose={onClose} footer={
        <>
          <Button variant="outline" size="sm" className="mr-auto" tooltip={text.testHint} disabled={tried === 'busy'} onClick={() => void test()}><Plug aria-hidden />{tried === 'busy' ? text.testing : text.test}</Button>
          <Button variant="ghost" size="sm" onClick={() => start(null)}>{text.back}</Button>
          <Button variant="primary" size="sm" type="submit" form="connection-form">{text.save}</Button>
        </>
      }>
        <form id="connection-form" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label={text.name}>{(id) => <Input id={id} autoFocus value={draft.name} placeholder={text.namePlaceholder} onChange={(e) => change({ name: e.target.value })} />}</Field>
          <Field label={text.url}>
            {(id) => <Input id={id} className="font-mono" spellCheck={false} value={draft.url} onChange={(e) => change({ url: e.target.value, ...(driverOf(e.target.value) && { driver: driverOf(e.target.value) }) })} />}
          </Field>
          <Field label={text.driver}>{(id) => <Input id={id} className="font-mono" spellCheck={false} value={draft.driver} onChange={(e) => change({ driver: e.target.value })} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={text.user}>{(id) => <Input id={id} autoComplete="off" value={draft.user} onChange={(e) => change({ user: e.target.value })} />}</Field>
            <Field label={text.password} hint={draft.hasPassword && !draft.password ? text.kept : text.local}>
              {(id, hint) => <Input id={id} type="password" autoComplete="new-password" aria-describedby={hint} value={draft.password ?? ''} onChange={(e) => change({ password: e.target.value || undefined })} />}
            </Field>
          </div>
          <div className="flex flex-col items-start gap-1.5">
            <span className="text-dense font-medium">{text.writes}</span>
            <SegmentedControl label={text.writes} value={draft.writes} onValueChange={(writes) => change({ writes })}
              options={(['never', 'ask', 'allow'] as const).map((value) => ({ value, label: text[value] }))} />
            <span className="text-detail text-muted-foreground">{text[`${draft.writes}Hint`]}</span>
            {draft.writes === 'allow' && (
              <label className="flex cursor-pointer items-center gap-2 text-dense">
                <input type="checkbox" checked={draft.aiWrites} onChange={(e) => change({ aiWrites: e.target.checked })} />
                {text.ai}
              </label>
            )}
          </div>
          <div role="status" className="empty:hidden">
            {tried === 'works' && <p className="flex items-center gap-1.5 text-dense text-success"><CircleCheck aria-hidden className="size-4" />{text.works}</p>}
            {tried && typeof tried === 'object' && <InlineAlert title={text.fails}><span className="break-words font-mono text-detail">{tried.detail}</span></InlineAlert>}
          </div>
          {problem && <InlineAlert title={problem} />}
        </form>
      </Dialog>
    );
  }

  const option = (id: string | null, name: string, detail: string, buttons?: React.ReactNode) => (
    <div key={id ?? ''} className={cn('flex items-center gap-2 rounded-control px-2 py-1.5', saved.chosen === id ? 'bg-selected' : 'hover:bg-fill')}>
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
        <input type="radio" name="connection" checked={saved.chosen === id} onChange={() => void go(async () => onChange(await api.chooseConnection(id)))} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-dense font-medium">{name}</span>
          <span className="truncate text-detail text-muted-foreground" title={detail}>{detail}</span>
        </span>
      </label>
      {buttons}
    </div>
  );
  return (
    <Dialog title={text.title} closeLabel={text.close} onClose={onClose} footer={
      <>
        <Button variant="outline" size="sm" className="mr-auto" tooltip={text.addHint} onClick={() => start(EMPTY)}><Plus aria-hidden />{text.add}</Button>
        <Button variant="primary" size="sm" onClick={onClose}>{text.close}</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-dense text-muted-foreground">{text.intro}</p>
        <div role="radiogroup" aria-label={text.choose} className="flex flex-col gap-0.5">
          {option(null, text.own, text.ownHint)}
          {saved.connections.map((c) => option(c.id, c.name, `${c.url} · ${text[c.writes]}`, removing === c.id ? (
            <Button variant="outline" size="sm" autoFocus onBlur={() => setRemoving('')} onClick={() => void go(async () => onChange(await api.removeConnection(c.id)))}>{text.removeSure}</Button>
          ) : (
            <>
              <IconButton label={text.edit} onClick={() => start(c)}><Pencil aria-hidden /></IconButton>
              <IconButton label={text.remove} onClick={() => setRemoving(c.id)}><Trash2 aria-hidden /></IconButton>
            </>
          )))}
        </div>
        {problem && <InlineAlert title={problem} />}
      </div>
    </Dialog>
  );
}

/** The list, and the connection chosen for the open BIRT */
/** Why the chosen connection refused to run the SQL of the report, and where to change it */
export async function readOnlyMessage(): Promise<string> {
  const saved = await api.connections().catch(() => null);
  return connectionText().readOnly.replaceAll('{name}', () => saved?.connections.find((c) => c.id === saved.chosen)?.name ?? '?');
}

export function useConnections(reportPath: string | null | undefined) {
  const [saved, setSaved] = useState<SavedConnections>({ connections: [], chosen: null });
  useEffect(() => {
    let current = true;
    api.connections().then((next) => { if (current) setSaved(next); }, () => {});
    return () => { current = false; };
  }, [reportPath]);
  return [saved, setSaved] as const;
}
