import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, GitCompare, RefreshCw, Square, SquareTerminal } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Lang, Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { afterError, isAnswered, orderOf, saidYes, shareLine, shareProblem, withShare, type ShareAction, type ShareOrder, type ShareView } from '../lib/git-share';
import { clock, dayText, GIT_PLACING, type BothSides, type ShareCommit, type VersionList } from '../lib/versions';
import { Button } from './ui/button';
import { InlineAlert } from './ui/inline-alert';
import { Spinner } from './ui/spinner';
import { Tooltip } from './ui/tooltip';

interface Props {
  path: string;
  /** Read again: this is too, without the network */
  list: VersionList;
  lang: Lang;
  t: Messages;
  now: number;
  busy: string;
  view: ShareView;
  setView: (next: (now: ShareView) => ShareView) => void;
  run: (what: string, work: () => Promise<unknown>) => Promise<void>;
  whenReady: (work: () => Promise<unknown>) => Promise<void>;
  onNotice: (text: string) => void;
  onChanged: () => Promise<void>;
  onReload: () => Promise<void>;
  onCommand: (command: string) => void;
  onCompare: (side: BothSides) => void;
}

const ACTIONS: ShareAction[] = ['check', 'receive', 'send'];
/** The commit form says these itself */
const SAID_BELOW = ['MERGING', 'NO_BRANCH', 'NO_IDENTITY'];
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** The line of the team in the Git tab: what there is to receive and to send, and the questions about it */
export function GitShare({ path, list, lang, t, now, busy, view, setView, run, whenReady, onNotice, onChanged, onReload, onCommand, onCompare }: Props) {
  const own = t.versions.share;
  const id = useId();
  const { share, panel, choices, question, refusal } = view;
  const [unread, setUnread] = useState('');
  const [phase, setPhase] = useState<'long' | 'placing' | 'stopping' | null>(null);
  const alive = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const look = useRef<HTMLDivElement>(null);
  const buttons = useRef<Partial<Record<ShareAction, HTMLButtonElement | null>>>({});
  /** Where the focus goes once the work or the question is over: this button, or the whole line */
  const back = useRef<ShareAction | 'line' | null>(null);
  const working = ACTIONS.find((one) => one === busy);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    let active = true;
    api.gitShare(path).then((next) => {
      if (!active) return;
      setView((v) => withShare(v, next));
      setUnread('');
    }, (e: ApiError) => active && setUnread(e.code ?? 'GIT_FAILED'));
    return () => { active = false; };
  }, [path, list, setView]);
  useEffect(() => {
    if (!working) return;
    box.current?.focus(); // The button that was used is off: Stop is the next key
    const timer = setTimeout(() => setPhase((p) => p ?? 'long'), 4000);
    const placing = (e: Event) => { if ((e as CustomEvent).detail?.report === path) { setPhase('placing'); box.current?.focus(); } };
    addEventListener(GIT_PLACING, placing);
    return () => {
      clearTimeout(timer);
      removeEventListener(GIT_PLACING, placing);
      setPhase(null);
    };
  }, [working, path]);
  // A yes is never one keystroke away. Not while working: a button that is off takes no focus
  useEffect(() => {
    if (busy) return;
    if (question) cancel.current?.focus();
    else if (panel) look.current?.focus();
    else if (back.current) {
      const button = back.current === 'line' ? null : buttons.current[back.current];
      if (button && !button.disabled) button.focus();
      else box.current?.focus();
      back.current = null;
    }
  }, [question, panel, busy]);

  if (!share) return unread ? <p role="status" className="mt-2 text-detail text-muted-foreground">{shareProblem(t, 'check', unread)}</p> : null;
  const { server, receive, send, both, blocked, sendBlocked, open, isPublished } = share;
  const [arriving, leaving] = [receive.length + share.moreReceive, send.length + share.moreSend];

  /** Exactly this order, whatever the state is now */
  const go = (order: ShareOrder) => run(order.action, async () => {
    back.current = order.action;
    const { action, head, theirs, place, choices: chosen, allowed } = order;
    const seen = { head, theirs, place };
    setView((v) => ({ ...v, question: null, refusal: null }));
    // For the words at the end: the state will have changed by then
    const count = action === 'receive' ? arriving : leaving;
    try {
      if (action === 'check') {
        const next = await api.gitCheck(allowed);
        if (!alive.current) return;
        setView((v) => withShare(v, next));
        if (!next.receive.length && !next.blocked) onNotice(own.checked);
        return;
      }
      if (action === 'receive') {
        const done = await api.gitReceive({ ...seen, choices: chosen, lang, ...allowed });
        if (!alive.current) return;
        setView((v) => ({ ...v, panel: null, choices: {} }));
        back.current = 'line'; // Nothing left to receive: the button is off
        if (done.isOpenChanged) await onReload();
        const next = await api.gitShare(path).catch(() => null);
        if (!alive.current) return;
        if (next) setView((v) => withShare(v, next));
        onNotice(own.received(count));
      } else {
        const next = await api.gitSend({ ...seen, ...allowed });
        if (!alive.current) return;
        setView((v) => ({ ...withShare(v, next), panel: null }));
        onNotice(allowed.publish ? own.published : own.sent(count));
      }
    } catch (e) {
      if (!alive.current) return;
      setView((v) => afterError(v, order, e as ApiError));
    }
    await onChanged();
  });
  // What is typed in the code belongs to the open report, which may be one of those that arrive
  const start = (action: ShareAction) => (action === 'receive' ? whenReady(() => go(orderOf(action, share, choices))) : go(orderOf(action, share, {})));
  const show = (next: 'receive' | 'send') => {
    back.current = next;
    // Known already: not even asked
    if (next === 'send' && arriving) setView((v) => ({ ...v, panel: null, refusal: { action: 'send', code: 'RECEIVE_FIRST' } }));
    else setView((v) => ({ ...v, panel: v.panel === next ? null : next, refusal: null }));
  };
  const stop = () => {
    setPhase('stopping');
    box.current?.focus();
    void api.gitStop().catch(() => setPhase('long'));
  };

  const command = (text: string, hint: string, label = t.versions.runInTerminal) => (
    <div className="mt-1.5">
      <p className="text-detail text-muted-foreground">{hint}</p>
      <pre className="my-1.5 select-text overflow-x-auto rounded-control bg-fill px-2 py-1.5 font-mono text-detail text-foreground">{text}</pre>
      <Button variant="outline" size="sm" disabled={!!busy} onClick={() => onCommand(text)}><SquareTerminal aria-hidden />{label}</Button>
    </div>
  );
  const when = (at: number) => `${dayText(at, now, lang, t)} ${clock(at, lang)}`;
  const commits = (all: ShareCommit[], more: number) => (
    <>
      <ul className="mt-1.5 max-h-48 divide-y divide-border overflow-y-auto">
        {all.map((c) => (
          <li key={c.id} data-share-commit={c.id} className="py-1.5">
            <p className="break-words font-medium">{c.subject || c.id.slice(0, 8)}</p>
            <p className="break-words text-detail text-muted-foreground"><code title={c.id} className="text-link">{c.id.slice(0, 8)}</code> · {c.author} · {when(c.at)}</p>
            <p className="break-words text-detail">
              {[...c.reports.map((r) => (r.normalize('NFC') === open ? `${r} (${t.versions.openFile})` : r)), ...(c.others ? [own.others(c.others)] : [])].join(', ') || own.noFiles}
            </p>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-detail text-muted-foreground">{own.moreCommits(more)}</p>}
    </>
  );
  const sides = (one: BothSides, i: number) => {
    const name = fileName(one.path);
    const who = one.authors.join(', ') || own.theTeam;
    const text = one.mine === 'deleted' ? own.deletedHere : one.theirs === 'deleted' ? own.deletedThere : own.changedByBoth;
    const radio = (side: 'mine' | 'theirs', label: string) => (
      <label className="flex items-center gap-1.5">
        <input type="radio" name={`${id} ${i}`} disabled={!!busy || !!question} checked={Object.hasOwn(choices, one.path) && choices[one.path] === side} onChange={() => setView((v) => ({ ...v, choices: { ...v.choices, [one.path]: side } }))} className="size-4 shrink-0 accent-primary" />
        {label}
      </label>
    );
    return (
      <fieldset key={one.path} data-sides={one.path} className="mt-2 rounded-control border border-border px-3 py-2">
        <legend className="px-1 font-medium" title={one.path}>{fill(text, { name, who })}</legend>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          {radio('mine', one.mine === 'deleted' ? own.keepMineDeleted : own.keepMine)}
          {radio('theirs', one.theirs === 'deleted' ? own.takeTheirsDeleted : fill(own.takeTheirs, { who }))}
          <Button variant="outline" size="sm" aria-label={fill(own.compareSides, { name })} disabled={!!busy || !!question} onClick={() => onCompare(one)}><GitCompare aria-hidden />{t.versions.compare}</Button>
        </div>
      </fieldset>
    );
  };
  const isOpenIn = receive.some((c) => c.reports.some((r) => r.normalize('NFC') === open));
  const answered = isAnswered(both, choices);
  const isOff = !!busy || !!question;
  const action = (what: ShareAction, icon: ReactNode, isPossible: boolean, onClick: () => void) => (
    <Tooltip label={own[`${what}Hint`]}>
      <Button ref={(el: HTMLButtonElement | null) => { buttons.current[what] = el; }} variant="outline" size="sm" data-share={what} aria-expanded={what === 'check' ? undefined : panel === what} disabled={isOff || !isPossible} onClick={onClick}>
        {busy === what ? <Spinner /> : icon}{own[what]}
      </Button>
    </Tooltip>
  );

  return (
    <div ref={box} tabIndex={-1} role="group" aria-label={own.title} data-git-share className="mt-2 border-t border-border pt-2 outline-none">
      {!server ? (blocked === 'NO_SERVER' && command('git remote add origin ', own.noServer, own.inTerminal)) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p role="status" className="min-w-52 flex-1 break-words">
              <span className="font-medium" title={server.address}>{fill(own.with, { name: server.name })}</span>{' '}
              <span className="text-muted-foreground">{shareLine(share, now, lang, t)}</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {action('check', <RefreshCw aria-hidden />, !blocked || blocked === 'UPSTREAM_GONE', () => void start('check'))}
              {action('receive', <ArrowDownToLine aria-hidden />, !blocked && arriving > 0, () => show('receive'))}
              {action('send', <ArrowUpFromLine aria-hidden />, !blocked && !sendBlocked && (leaving > 0 || !isPublished), () => show('send'))}
            </div>
          </div>
        </>
      )}
      {blocked && blocked !== 'NO_SERVER' && !SAID_BELOW.includes(blocked) && <p role="status" className="mt-1.5 text-detail text-muted-foreground">{shareProblem(t, 'check', blocked)}</p>}
      {!blocked && sendBlocked && (leaving > 0 || !isPublished) && <p role="status" className="mt-1.5 text-detail text-muted-foreground">{shareProblem(t, 'send', sendBlocked)}</p>}

      {working && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p role="status" className="min-w-40 flex-1 text-detail text-muted-foreground">
            {phase === 'placing' ? own.placing : phase === 'stopping' ? own.stopping : { check: own.checking, receive: own.receiving, send: own.sending }[working]}
            {phase === 'long' && working !== 'receive' && ` ${own.signing}`}
          </p>
          {phase !== 'placing' && <Button variant="outline" size="sm" disabled={phase === 'stopping'} onClick={stop}><Square aria-hidden />{own.stop}</Button>}
        </div>
      )}

      {panel && !working && (
        <div ref={look} tabIndex={-1} role="group" aria-labelledby={`${id} title`} data-share-panel={panel} className="mt-2.5 rounded-control border border-border px-3 py-2 outline-none">
          <h3 id={`${id} title`} className="font-semibold">{panel === 'receive' ? own.receiveTitle(arriving) : leaving ? own.sendTitle(leaving) : own.sendNone}</h3>
          {panel === 'send' && <p className="select-text break-all text-detail text-muted-foreground">{fill(own.sendTo, { address: server?.sendAddress ?? server?.address ?? '', branch: share.to })}</p>}
          {panel === 'receive' ? commits(receive, share.moreReceive) : leaving > 0 && commits(send, share.moreSend)}
          {panel === 'receive' && both.length > 0 && (
            <div className="mt-2">
              <h4 className="font-medium">{own.sidesTitle}</h4>
              <p className="text-detail text-muted-foreground">{own.sidesHint}</p>
              {both.map(sides)}
            </div>
          )}
          {panel === 'receive' && isOpenIn && choices[open] !== 'mine' && <p className="mt-2 text-detail text-muted-foreground">{own.openChanges}</p>}
          {!question && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Button variant="primary" size="sm" data-share-yes disabled={isOff || (panel === 'receive' && !answered)} onClick={() => void start(panel)}>{panel === 'receive' ? own.receiveYes : own.sendYes}</Button>
              <Button variant="ghost" size="sm" disabled={isOff} onClick={() => { back.current = panel; setView((v) => ({ ...v, panel: null })); }}>{t.cancel}</Button>
              {panel === 'receive' && !answered && <span className="text-detail text-muted-foreground">{own.answerFirst}</span>}
            </div>
          )}
        </div>
      )}

      {question && !working && (
        <div role="alertdialog" aria-label={shareProblem(t, question.order.action, { allowPrograms: 'ASK_PROGRAMS', allowSecrets: 'ASK_SECRETS', publish: 'ASK_PUBLISH' }[question.what])} data-share-question={question.what} className="mt-2.5 rounded-control border border-warning/40 bg-warning/5 px-3 py-2">
          {question.what === 'allowPrograms' && <p className="break-words">{fill(own.programsAsk, { names: question.names.join(', ') })}</p>}
          {question.what === 'publish' && <p className="break-words">{fill(own.publishAsk, { branch: question.branch, address: question.address })}</p>}
          {question.what === 'allowSecrets' && [
            { text: own.secretsAsk, files: question.files.filter((f) => f.names.length) },
            { text: own.secretsUnread, files: question.files.filter((f) => f.unread) },
          ].map(({ text, files }) => files.length > 0 && (
            <div key={text}>
              <p className="break-words">{text}</p>
              <ul className="mb-1 mt-1 max-h-40 list-disc overflow-y-auto pl-5">
                {files.map((f) => <li key={f.path} className="break-words"><span className="font-medium">{f.path}</span>{text === own.secretsAsk && `${lang === 'fr' ? ' : ' : ': '}${f.names.map((name) => name || t.versions.secretsInFile).join(', ')}`}</li>)}
              </ul>
            </div>
          ))}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button ref={cancel} variant="outline" size="sm" disabled={!!busy} onClick={() => { back.current = question.order.action; setView((v) => ({ ...v, question: null })); }}>{t.cancel}</Button>
            <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => void go(saidYes(question))}>{{ allowPrograms: own.programsYes, allowSecrets: own.secretsYes, publish: own.publishYes }[question.what]}</Button>
          </div>
        </div>
      )}

      {refusal && !working && refusal.code !== blocked && (
        <InlineAlert className="mt-2.5" title={shareProblem(t, refusal.action, refusal.code)}>
          {!!refusal.paths?.length && <p className="mt-1 max-h-40 overflow-y-auto break-words font-medium">{refusal.paths.join(', ')}</p>}
          {['REFUSED', 'SIGN_IN', 'UNKNOWN_HOST', 'OFFLINE', 'NOT_FOUND', 'SEND_UNKNOWN', 'MAY_ARRIVE', 'NOT_FOLLOWED', 'LEFT_CHANGED'].includes(refusal.code) && (refusal.said || refusal.code === 'REFUSED') && (
            <pre tabIndex={0} className="mt-1 max-h-40 select-text overflow-auto whitespace-pre-wrap break-words font-mono text-detail">{refusal.said || t.versions.saidNothing}</pre>
          )}
          {['SIGN_IN', 'UNKNOWN_HOST'].includes(refusal.code) && command('git fetch', own.signInHint)}
        </InlineAlert>
      )}
    </div>
  );
}
