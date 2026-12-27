import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BookmarkPlus, FilePlus2, FileText, Trash2 } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Messages } from '../i18n';
import { cn, FOCUS_RING } from '../lib/cn';
import { fill } from '../lib/data-text';
import { saveAsPathOf } from '../lib/report-path';
import { firstPagePicture, type TemplateCheck, type TemplateList } from '../lib/templates';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { EmptyState, LoadingState } from './ui/empty';
import { Field, Input } from './ui/field';
import { InlineAlert } from './ui/inline-alert';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { SettingHeading } from './settings/SettingRow';

interface Card {
  id: string;
  name: string;
  about: string;
  picture: boolean;
  own: boolean;
}

function problemText(e: unknown, t: Messages): string {
  const { code, detail, message } = e as ApiError;
  return fill(t.templates.problems[code ?? ''] ?? '{message}', { detail: detail ?? '', message });
}

function useTemplates(t: Messages) {
  const [list, setList] = useState<TemplateList | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => void api.templates().then(setList, (e) => setFailed(e.message)), []);
  const ours: Card[] = (list?.ours ?? []).flatMap((id) => (t.templates.ours[id] ? [{ id, own: false, picture: true, ...t.templates.ours[id] }] : []));
  const own: Card[] = (list?.own ?? []).map((one) => ({ id: one.id, name: one.name, about: one.description, picture: one.picture, own: true }));
  return { list, setList, failed, setFailed, ours, own };
}

/** `actions`: buttons under the text. Without them, the whole card is one button. */
function TemplateCard({ card, chosen, onChoose, actions, t }: { card: Card; chosen?: boolean; onChoose?: () => void; actions?: ReactNode; t: Messages }) {
  const inside = (
    <>
      <span className="flex h-40 w-full items-start justify-center overflow-hidden rounded-control border border-border bg-desk pt-2">
        {card.picture ? (
          <img src={`/api/templates/picture/${card.id}`} alt={onChoose ? '' : fill(t.templates.previewOf, { name: card.name })} className="w-[72%] bg-white shadow-sm" />
        ) : (
          <FileText aria-hidden className="mt-12 size-8 text-muted-foreground" />
        )}
      </span>
      <span className="mt-2 block break-words text-dense font-medium text-foreground">{card.name}</span>
      {card.about && <span className="block break-words text-detail text-muted-foreground">{card.about}</span>}
    </>
  );
  const look = 'flex w-full flex-col rounded-card border bg-background p-2 text-left';
  return onChoose ? (
    <button type="button" aria-pressed={chosen} onClick={onChoose} className={cn(look, 'h-full cursor-pointer', chosen ? 'border-primary ring-1 ring-primary' : 'border-border hover:bg-fill', FOCUS_RING)}>{inside}</button>
  ) : (
    <div className={cn(look, 'h-full border-border')}>
      {inside}
      <div className="mt-auto flex flex-wrap gap-1.5 pt-2">{actions}</div>
    </div>
  );
}

const Grid = ({ children }: { children: ReactNode }) => <ul className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-2.5">{children}</ul>;
const Title = ({ children }: { children: ReactNode }) => <h3 className={cn(SECTION_TITLE_CLASS, 'text-muted-foreground')}>{children}</h3>;

/** Choose a template, a name and a folder. The file is only written with the button. */
export function NewBirtDialog({ template, folders, onCreated, onClose, t }: { template?: string; folders: string[]; onCreated: (path: string) => void; onClose: () => void; t: Messages }) {
  const own = t.templates;
  const { list, failed, ours, own: mine } = useTemplates(t);
  const [chosen, setChosen] = useState(template ?? 'vide');
  const [typed, setTyped] = useState<string | null>(null);
  const [folder, setFolder] = useState(folders[0] ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const card = [...ours, ...mine].find((one) => one.id === chosen);
  const name = typed ?? own.ours[chosen]?.file ?? card?.name.replace(/[\\/:*?"<>|]/g, ' ').trim() ?? '';
  const file = saveAsPathOf(folder, name);

  async function create() {
    if (!file || !card || busy) return;
    setBusy(true);
    setProblem('');
    try {
      onCreated((await api.createFromTemplate(chosen, file)).path);
    } catch (e) {
      setProblem(problemText(e, t));
      setBusy(false);
    }
  }
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') void create();
  };
  const choice = (one: Card) => (
    <li key={one.id}>
      <TemplateCard card={one} chosen={chosen === one.id} t={t} onChoose={() => {
        setChosen(one.id);
        setProblem('');
      }} />
    </li>
  );

  return (
    <Dialog
      title={own.newBirt}
      closeLabel={t.closeDialog}
      onClose={onClose}
      className="max-w-4xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{own.cancel}</Button>
          <Button variant="primary" size="sm" disabled={!file || !card || busy} onClick={() => void create()}>{busy ? own.creating : own.create}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {failed && <InlineAlert title={failed} />}
        {!list && !failed && <LoadingState label={own.choose} />}
        {list && (
          <section aria-label={own.choose} className="flex flex-col gap-2">
            <Title>{own.oursTitle}</Title>
            <Grid>{ours.map(choice)}</Grid>
          </section>
        )}
        {mine.length > 0 && (
          <section className="flex flex-col gap-2">
            <Title>{own.ownTitle}</Title>
            <Grid>{mine.map(choice)}</Grid>
          </section>
        )}
        <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-col gap-2 border-t border-border bg-raised px-4 py-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={own.name}>{(id) => <Input id={id} value={name} onChange={(e) => setTyped(e.target.value)} onKeyDown={onEnter} />}</Field>
            <Field label={own.folder}>
              {(id) => (
                <>
                  <Input id={id} list="new-birt-folders" value={folder} onChange={(e) => setFolder(e.target.value)} onKeyDown={onEnter} />
                  <datalist id="new-birt-folders">{folders.map((dir) => <option key={dir} value={dir} />)}</datalist>
                </>
              )}
            </Field>
          </div>
          {card && !card.own && chosen !== 'vide' && <p className="text-detail text-muted-foreground">{own.sampleData}</p>}
          {problem && <p role="alert" className="text-dense text-destructive">{problem}</p>}
        </div>
      </div>
    </Dialog>
  );
}

/** The page of the settings. `reportName`: the open report, if there is one */
export function TemplatesPage({ reportName, onNewBirt, t }: { reportName?: string; onNewBirt: (template: string) => void; t: Messages }) {
  const own = t.templates;
  const { list, setList, failed, setFailed, ours, own: mine } = useTemplates(t);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState('');
  const [notice, setNotice] = useState('');
  const use = (card: Card) => (
    <Button variant="outline" size="sm" className="h-auto min-h-7 whitespace-normal py-1" aria-label={fill(own.useOne, { name: card.name })} onClick={() => onNewBirt(card.id)}>
      <FilePlus2 aria-hidden />{own.newBirt}
    </Button>
  );
  return (
    <>
      {failed && <p role="alert" className="text-dense text-destructive">{failed}</p>}
      <section className="flex shrink-0 flex-col gap-2.5">
        <SettingHeading
          hint={mine.length > 0 && own.ownOrigin}
          aside={reportName && <Button variant="outline" size="sm" onClick={() => setSaving(true)}><BookmarkPlus aria-hidden />{own.saveOpen}</Button>}
        >
          {own.ownTitle}
        </SettingHeading>
        <div role="status">{notice && <p className="text-dense text-success">{notice}</p>}</div>
        {list && mine.length === 0 && <EmptyState compact icon={<BookmarkPlus />} title={own.ownNone} className="rounded-card border border-dashed border-border" />}
        {mine.length > 0 && (
            <Grid>
              {mine.map((card) => {
                const ask = asking === card.id;
                return (
                  <li key={card.id}>
                    <TemplateCard card={card} t={t} actions={
                      <>
                        {use(card)}
                        <Button
                          variant={ask ? 'destructive' : 'outline'}
                          size="sm"
                          aria-label={fill(ask ? own.removeOneAsk : own.removeOne, { name: card.name })}
                          onBlur={() => setAsking('')}
                          onClick={() => {
                            setAsking(ask ? '' : card.id);
                            setNotice('');
                            if (ask) void api.removeTemplate(card.id).then(setList, (e) => setFailed(problemText(e, t)));
                          }}
                        >
                          <Trash2 aria-hidden />{ask ? own.removeAsk : own.remove}
                        </Button>
                      </>
                    } />
                  </li>
                );
              })}
            </Grid>
        )}
      </section>
      <section className="flex shrink-0 flex-col gap-2.5">
        <SettingHeading hint={own.oursOrigin}>{own.oursTitle}</SettingHeading>
        {list && <Grid>{ours.map((card) => <li key={card.id}><TemplateCard card={card} t={t} actions={use(card)} /></li>)}</Grid>}
        <p className="text-detail text-muted-foreground">{own.outside}</p>
      </section>
      {saving && reportName && (
        <SaveTemplateDialog
          reportName={reportName}
          t={t}
          onClose={() => setSaving(false)}
          onSaved={(next, text) => {
            setList(next);
            setNotice(text);
            setSaving(false);
          }}
        />
      )}
    </>
  );
}

function SaveTemplateDialog({ reportName, onSaved, onClose, t }: { reportName: string; onSaved: (list: TemplateList, notice: string) => void; onClose: () => void; t: Messages }) {
  const own = t.templates;
  const [name, setName] = useState(reportName.replace(/\.[^.]+$/, ''));
  const [about, setAbout] = useState('');
  const picture = useRef(firstPagePicture()).current;
  const [withPicture, setWithPicture] = useState(true);
  const [check, setCheck] = useState<TemplateCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => void api.checkTemplate().then(setCheck, (e) => setProblem(problemText(e, t))), []);

  async function save() {
    // The warning about the password is read first
    if (!name.trim() || !check || busy) return;
    setBusy(true);
    try {
      const { removed, ...list } = await api.saveTemplate({ name, description: about, picture: withPicture ? picture : null });
      onSaved(list, fill(removed.length ? own.savedClean : own.saved, { name: name.trim() }));
    } catch (e) {
      setProblem(problemText(e, t));
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={own.saveTitle}
      closeLabel={t.closeDialog}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{own.cancel}</Button>
          <Button variant="primary" size="sm" disabled={!name.trim() || !check || busy} onClick={() => void save()}>{own.save}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={own.templateName}>
          {(id) => <Input id={id} autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} />}
        </Field>
        <Field label={own.about} hint={own.aboutHint}>
          {(id, hint) => <Input id={id} aria-describedby={hint} maxLength={200} value={about} onChange={(e) => setAbout(e.target.value)} />}
        </Field>
        {picture ? (
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" checked={withPicture} onChange={(e) => setWithPicture(e.target.checked)} className={cn('mt-0.5 size-4 accent-primary', FOCUS_RING)} />
            <span className="flex-1">
              <span className="block font-medium">{own.picture}</span>
              <span className="block text-detail text-muted-foreground">{own.pictureHint}</span>
            </span>
            <img src={picture} alt="" className={cn('h-24 border border-border bg-white', !withPicture && 'opacity-30')} />
          </label>
        ) : (
          <p className="text-detail text-muted-foreground">{own.noPicture}</p>
        )}
        {check && check.secrets.length > 0 && (
          <InlineAlert tone="warning" title={own.secretsTitle}>{fill(own.secretsText, { list: check.secrets.map((where) => where || own.secretsRest).join(', ') })}</InlineAlert>
        )}
        {check && check.files.length > 0 && <InlineAlert tone="warning" title={own.filesTitle}>{fill(own.filesText, { list: check.files.join(', ') })}</InlineAlert>}
        {problem && <InlineAlert title={problem} />}
      </div>
    </Dialog>
  );
}
