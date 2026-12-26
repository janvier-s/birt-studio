import { useState } from 'react';
import { Check, Globe, Search } from 'lucide-react';
import type { Lang, Messages } from '../i18n';
import type { ChatMessage } from '../types';
import { visible } from '../lib/approval';
import { cn, FOCUS_RING } from '../lib/cn';
import { pageName, shareOf, WEB_CHOICES, type WebAnswer, type WebChoice } from '../lib/web-search';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { CONTROL_CLASS } from './ui/field';
import { IconButton } from './ui/icon-button';

const LINK = cn('cursor-pointer rounded-control text-link underline underline-offset-2', FOCUS_RING);

/** Turns the web on for the next message. Lit up when the AI asks for it. */
export function WebGlobe({ on, wanted, disabled, onClick, t }: { on: boolean; wanted: boolean; disabled: boolean; onClick: () => void; t: Messages }) {
  const s = t.webSearch;
  return (
    <IconButton
      label={on ? s.turnOff : wanted ? s.again : s.turnOn}
      pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn('size-8 shrink-0', on && 'text-link', wanted && !on && 'bg-link/15 text-link ring-2 ring-link motion-safe:animate-pulse')}
    >
      <Globe aria-hidden />
    </IconButton>
  );
}

/** Above the message, while the web is on: what the AI sees */
export function WebStatus({ answer, onChange, t }: { answer: WebAnswer; onChange: () => void; t: Messages }) {
  const s = t.webSearch;
  return (
    <div role="status" className="flex items-start gap-1.5 px-1.5 pb-1 pt-0.5 text-detail leading-snug text-muted-foreground">
      <Globe aria-hidden className="mt-0.5 size-3.5 shrink-0 text-link" />
      <span className="min-w-0">
        {s.on} {s.sees[shareOf(answer.answer)]}{' '}
        <button type="button" className={LINK} onClick={onChange}>{s.change}</button>
      </span>
    </div>
  );
}

/** Asked by BIRT Studio, never by the AI, the first time a conversation uses the web */
export function WebQuestion({ given, sends, onAnswer, onCancel, lang, t }: {
  given: WebAnswer | null;
  /** The answer also sends the request */
  sends: boolean;
  onAnswer: (answer: WebAnswer) => Promise<void>;
  onCancel: () => void;
  lang: Lang;
  t: Messages;
}) {
  const s = t.webSearch;
  const [choice, setChoice] = useState<WebChoice | null>(given?.answer ?? null);
  const [rule, setRule] = useState(given?.rule ?? '');
  const [info, setInfo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = choice !== null && (choice !== 'other' || rule.trim() !== '');

  async function accept() {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await onAnswer({ answer: choice, rule: choice === 'other' ? rule.trim() : '' });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form
      aria-label={s.question}
      onSubmit={(e) => {
        e.preventDefault();
        void accept();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || info) return;
        e.stopPropagation();
        onCancel();
      }}
      className="mx-3 mb-2 space-y-2 rounded-card border border-link/60 bg-raised px-3 py-2.5 text-dense text-foreground"
    >
      <div className="flex items-start gap-2">
        <Globe aria-hidden className="mt-0.5 size-4 shrink-0 text-link" />
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold">{s.question}</p>
          <p className="text-muted-foreground">{s.detail}</p>
          <button type="button" className={cn(LINK, 'text-left')} onClick={() => setInfo(true)}>{s.what}</button>
        </div>
      </div>
      <div role="radiogroup" aria-label={s.question} className="space-y-0.5">
        {WEB_CHOICES.map((id, i) => (
          <label key={id} className={cn('flex cursor-pointer items-start gap-2 rounded-control px-2 py-1.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', choice === id ? 'bg-selected' : 'hover:bg-fill')}>
            <input type="radio" name="web-choice" className="mt-1 accent-link" autoFocus={given ? choice === id : i === 0} checked={choice === id} onChange={() => setChoice(id)} />
            <span className="min-w-0">
              <span className="block font-medium">{s.choices[id]}</span>
              <span className="block text-detail text-muted-foreground">{s.effects[id]}</span>
            </span>
          </label>
        ))}
      </div>
      {choice === 'other' && (
        <div className="space-y-1">
          <input className={CONTROL_CLASS} aria-label={s.rule} placeholder={s.rulePlaceholder} maxLength={500} value={rule} onChange={(e) => setRule(e.target.value)} />
          <p className="text-detail text-warning">{s.ruleLimit}</p>
        </div>
      )}
      <p className="text-detail text-muted-foreground">{s.leaves}</p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {/* In sight also when the question scrolls */}
      <div className="sticky bottom-0 -mx-3 -mb-2.5 flex flex-wrap justify-end gap-1.5 rounded-b-card border-t border-border bg-raised px-3 py-2">
        <Button variant="outline" size="sm" onClick={onCancel}>{t.cancel}</Button>
        <Button type="submit" variant="primary" size="sm" disabled={!ready || busy}>{sends ? s.acceptAndSend : s.accept}</Button>
      </div>
      {info && <WebInfo onClose={() => setInfo(false)} lang={lang} t={t} />}
    </form>
  );
}

/** What sensitive and personal data are, and where to read more */
function WebInfo({ onClose, lang, t }: { onClose: () => void; lang: Lang; t: Messages }) {
  const s = t.webSearch;
  const links = lang === 'fr'
    ? [['Donnée sensible', 'https://www.cnil.fr/fr/definition/donnee-sensible'], ['Donnée personnelle', 'https://www.cnil.fr/fr/definition/donnee-personnelle']]
    : [['Data protection', 'https://commission.europa.eu/law/law-topic/data-protection_en']];
  const list = 'mt-1.5 list-disc space-y-1 pl-5';
  return (
    <Dialog title={s.what} closeLabel={t.closeDialog} onClose={onClose} className="max-w-xl" footer={<Button type="button" variant="primary" size="sm" autoFocus onClick={onClose}>{s.understood}</Button>}>
      <p>{s.info.intro}</p>
      <ul className={list}>
        {s.info.kinds.map(([name, examples]) => <li key={name}><strong className="font-medium">{name}</strong>{s.colon}{examples}</li>)}
      </ul>
      <h3 className="mt-4 font-medium">{s.info.modelTitle}</h3>
      <ul className={list}>{s.info.model.map((line) => <li key={line}>{line}</li>)}</ul>
      <h3 className="mt-4 font-medium">{s.info.checkTitle}</h3>
      <p className="mt-1.5">{s.info.check}</p>
      <p className="mt-3">{s.info.doubt}</p>
      <div className="mt-4 border-t border-border pt-3 text-detail text-muted-foreground">
        <p>{s.info.legal}</p>
        <p className="mt-1.5">
          {s.info.more}{' '}
          {links.map(([name, url], i) => (
            <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer noopener" className="text-link underline underline-offset-2">{name}</a></span>
          ))}
        </p>
      </div>
    </Dialog>
  );
}

/** Under an answer: the words that left this computer, and the pages that were opened */
export function WebTrace({ web, busy, t }: { web: NonNullable<ChatMessage['web']>; busy: boolean; t: Messages }) {
  const s = t.webSearch;
  const none = !web.words.length && !web.pages.length;
  return (
    <div className="space-y-1.5 rounded-card border border-border px-3 py-2 text-detail">
      <div className="flex items-center gap-1.5 font-medium text-foreground">
        <Globe aria-hidden className="size-3.5 shrink-0 text-link" />
        {none ? (busy ? s.searching : s.nothing) : s.trace}
      </div>
      {web.words.length > 0 && (
        <ul aria-label={s.words} className="space-y-0.5 text-muted-foreground">
          {web.words.map((w) => <li key={w} className="flex items-start gap-1.5"><Search aria-hidden className="mt-0.5 size-3 shrink-0" /><span className="min-w-0 break-words">{visible(w)}</span></li>)}
        </ul>
      )}
      {web.pages.length > 0 && (
        <ul aria-label={s.pages} className="space-y-0.5">
          {web.pages.map((p) => <li key={p} className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3 shrink-0 text-muted-foreground" /><a href={p} target="_blank" rel="noreferrer noopener" title={visible(p)} className="min-w-0 truncate text-link underline underline-offset-2">{visible(pageName(p))}</a></li>)}
        </ul>
      )}
    </div>
  );
}
