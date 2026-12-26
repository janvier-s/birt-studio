// Adapted from Oleafly (src/components/ai/turns/TurnChangesCard.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { lazy, Suspense, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, FileDiff, GitCompareArrows, RotateCcw } from 'lucide-react';
import type { ApiError } from '../api';
import type { Lang, Messages } from '../i18n';
import type { TurnChange, TurnChanges, TurnProperty } from '../types';
import { cn, FOCUS_RING } from '../lib/cn';
import { typeName } from '../lib/element-name';
import { FR_ROM_CHOICES, FR_ROM_LABELS } from '../lib/rom-labels';
import { revertProblem } from '../lib/turn-work';
import { UiActions, UiChip } from './UiChip';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Spinner } from './ui/spinner';

const TurnDiff = lazy(() => import('./TurnDiff'));
const OPEN_BY_DEFAULT = 5;

/** "font size": the English names of BIRT are only known to the daemon, for the element on screen */
function propertyName(name: string, script: boolean | undefined, lang: Lang): string {
  if (script) return name;
  return (lang === 'fr' && FR_ROM_LABELS[name]) || name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase();
}

function PropertyLine({ property: p, lang, t }: { property: TurnProperty; lang: Lang; t: Messages }) {
  const value = (text: string | undefined) => (text === undefined ? t.turn.notSet : (lang === 'fr' && Object.hasOwn(FR_ROM_CHOICES, text) && FR_ROM_CHOICES[text]) || text);
  const name = [p.name, p.part].filter((x): x is string => Boolean(x)).map((x) => propertyName(x, p.script, lang)).join(', ');
  return (
    <span className="[overflow-wrap:anywhere]">
      <span className="text-muted-foreground">{name}{lang === 'fr' ? '\u00a0' : ''}: </span>
      {p.hidden ? t.turn.hidden : p.long ? t.turn.changed : <><span className={cn('text-muted-foreground', p.from !== undefined && 'line-through decoration-muted-foreground/50')}>{value(p.from)}</span> <span aria-label="→">→</span> <span className="font-medium">{value(p.to)}</span></>}
    </span>
  );
}

function ChangeRow({ change: c, lang, t }: { change: TurnChange; lang: Lang; t: Messages }) {
  const actions = useContext(UiActions);
  const kind = c.type === 'ReportDesign' ? t.versions.reportItself : typeName(t, c.type, c.extension);
  const here = c.what !== 'removed' && c.type !== 'ReportDesign' && actions?.elementName(c.id) != null;
  const what = c.what === 'changed' ? '' : t.turn[c.what];
  return (
    <li className="flex min-w-0 gap-2 px-3 py-1.5">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="[overflow-wrap:anywhere]">
          {what && <span className="text-muted-foreground">{what} </span>}
          {here ? <UiChip kind="el" id={String(c.id)} /> : <span className="font-medium">{kind}{c.name && ` “${c.name}”`}</span>}
          {c.slot && <span className="text-muted-foreground"> ({t.turn.slots[c.slot] ?? c.slot})</span>}
        </div>
        {c.properties?.map((p) => <div key={p.name} className="pl-1"><PropertyLine property={p} lang={lang} t={t} /></div>)}
        {c.what === 'changed' && !c.properties?.length && <div className="pl-1 text-muted-foreground">{t.turn.changed}</div>}
        {c.more && <div className="pl-1 text-muted-foreground">{t.turn.more(c.more)}</div>}
      </div>
    </li>
  );
}

interface Props {
  changes: TurnChanges;
  /** The report on screen, and the name Git gives to its text */
  path: string;
  current: string;
  /** An answer is being written: nothing may be taken back meanwhile */
  busy: boolean;
  latest: boolean;
  onRevert: () => Promise<void>;
  /** Undo has brought its changes back */
  onBack: () => void;
  lang: Lang;
  t: Messages;
}

/** What an answer changed in the BIRT, under it. */
export function TurnChangesCard({ changes, path, current, busy, latest, onRevert, onBack, lang, t }: Props) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [comparing, setComparing] = useState(false);
  const [reverting, setReverting] = useState(false);
  const [failed, setFailed] = useState('');
  const listId = useId();
  const noteId = useId();
  const total = changes.items.length + changes.more;
  const open = chosen ?? total <= OPEN_BY_DEFAULT;
  // Once taken back it stays so while older answers are taken back too, until Undo brings its changes back
  const reverted = changes.path === path && (current === changes.before || (changes.reverted === true && current !== changes.after));
  const seen = useRef(current);
  useEffect(() => {
    if (changes.reverted && seen.current !== current && current === changes.after) onBack();
    seen.current = current;
  }, [current]);
  const problem = reverted ? null : revertProblem(changes, path, current);
  const why = busy ? t.turn.busy : problem && t.turn.problems[problem];
  const note = failed || (latest && !busy && problem ? t.turn.problems[problem] : '');

  async function revert() {
    setReverting(true);
    setFailed('');
    try {
      await onRevert();
    } catch (e) {
      const { code, message } = e as ApiError;
      setFailed((code && t.turn.problems[code]) || (code === 'NOT_READY' ? message : t.turn.failed));
    } finally {
      setReverting(false);
    }
  }

  return (
    <section aria-label={t.turn.someChanges} className="overflow-hidden rounded-card border border-border bg-muted/40 text-dense">
      <div className="flex min-h-9 min-w-0 flex-wrap items-center gap-1 px-1.5 py-1">
        <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setChosen(!open)} className={cn('flex h-7 min-w-32 flex-1 cursor-pointer items-center gap-1.5 rounded-control px-1.5 text-left hover:bg-fill', FOCUS_RING)}>
          <ChevronRight aria-hidden className={cn('size-3 shrink-0 transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-90')} />
          <FileDiff aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate font-medium">{total ? t.turn.changes(total) : t.turn.someChanges}</span>
        </button>
        {reverted ? <Badge>{t.turn.reverted}</Badge> : (
          <span title={why || t.turn.revertHint}>
            <Button variant="ghost" size="sm" aria-describedby={note ? noteId : undefined} disabled={Boolean(why) || reverting} onClick={() => void revert()}>
              {reverting ? <Spinner /> : <RotateCcw aria-hidden />}
              {reverting ? t.turn.reverting : t.turn.revert}
            </Button>
          </span>
        )}
        <Button variant="secondary" size="sm" onClick={() => setComparing(true)}><GitCompareArrows aria-hidden />{t.turn.compare}</Button>
      </div>
      <div id={listId} hidden={!open} className="border-t border-border">
        <ul className="max-h-72 divide-y divide-border-soft overflow-y-auto">
          {changes.items.map((c, i) => <ChangeRow key={i} change={c} lang={lang} t={t} />)}
        </ul>
        {(changes.more > 0 || changes.other || changes.large) && (
          <p className="px-3 py-1.5 text-muted-foreground">
            {[changes.more > 0 && t.turn.more(changes.more), changes.large && t.turn.large, changes.other && t.turn.other].filter(Boolean).join(' ')}
          </p>
        )}
      </div>
      {note && <p id={noteId} role={failed ? 'alert' : undefined} className={cn('border-t border-border px-3 py-1.5 text-detail', failed ? 'text-destructive' : 'text-muted-foreground')}>{note}</p>}
      {/* Outside the panel, which would hold it inside its own width */}
      {comparing && createPortal(<Suspense><TurnDiff changes={changes} t={t} onClose={() => setComparing(false)} /></Suspense>, document.body)}
    </section>
  );
}
