import { forwardRef } from 'react';
import { Lightbulb, X } from 'lucide-react';
import type { Lang, Messages } from '../../i18n';
import { cn, FOCUS_RING } from '../../lib/cn';
import { REPORT_IDEAS_TEXTS, type Idea } from '../../lib/report-ideas';
import { ChatText } from '../ChatText';
import { IconButton } from '../ui/icon-button';

interface Props {
  /** Those made for the open report, above the general ones */
  own: Idea[];
  help: boolean;
  onPick: (prompt: string) => void;
  onClose: () => void;
  lang: Lang;
  t: Messages;
}

/** Example requests, below the messages: a click writes one in the message box */
export const PromptIdeas = forwardRef<HTMLElement, Props>(function PromptIdeas({ own, help, onPick, onClose, lang, t }, ref) {
  const text = t.aiAbilities.ideas;
  const headings = REPORT_IDEAS_TEXTS[lang];
  const card = ({ title, prompt }: Idea) => (
    <button
      key={title}
      type="button"
      className={cn('w-full cursor-pointer rounded-card border border-border bg-surface/60 px-3 py-2 text-left hover:bg-fill', FOCUS_RING)}
      onClick={() => onPick(prompt)}
    >
      <span className="block text-dense font-medium text-foreground">{title}</span>
      <span className="line-clamp-4 whitespace-pre-line break-words text-detail text-muted-foreground">{prompt}</span>
    </button>
  );
  const heading = (words: string) => <h4 className="pt-1 text-detail font-medium text-muted-foreground">{words}</h4>;
  return (
    <section ref={ref} aria-label={text.button} className="space-y-2">
      <div className="flex items-center gap-2">
        <Lightbulb aria-hidden className="size-4 shrink-0 text-link" />
        <h3 className="flex-1 font-medium text-foreground">{text.button}</h3>
        <IconButton label={text.close} onClick={onClose}><X aria-hidden /></IconButton>
      </div>
      <ChatText text={help ? text.help : text.report} t={t} />
      {own.length > 0 && heading(headings.heading)}
      {own.map(card)}
      {own.length > 0 && heading(headings.others)}
      {(help ? text.helpList : text.reportList).map(card)}
    </section>
  );
});
