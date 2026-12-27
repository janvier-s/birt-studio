import { isOwnAddress } from '../lib/page-key';
import { memo, useContext, useEffect, useRef, useState } from 'react';
import { Check, Copy, Play, WrapText } from 'lucide-react';
import type { Messages } from '../i18n';
import { parseBlocks, parseInline } from '../lib/markdown';
import { onWindows } from '../lib/run-in-terminal';
import { typeable } from '../lib/terminal-command';
import { UiActions, UiChip } from './UiChip';
import { IconButton } from './ui/icon-button';

/** An answer of the AI: text, lists and code. Never HTML. `finished`: nothing more arrives, so its commands are whole. */
export const ChatText = memo(function ChatText({ text, finished = false, t }: { text: string; finished?: boolean; t: Messages }) {
  return (
    <div className="min-w-0 space-y-2.5 [overflow-wrap:anywhere]">
      {parseBlocks(text).map((b, i) => {
        if (b.type === 'code') return <CodeBox key={i} lang={b.lang} code={b.text} finished={finished && !b.cut} t={t} />;
        if (b.type === 'heading') return <h3 key={i} className="pt-1 font-semibold"><Inline text={b.text} /></h3>;
        if (b.type === 'text') return <p key={i} className="whitespace-pre-wrap"><Inline text={b.text} /></p>;
        const items = b.items.map((item, n) => <li key={n} className="whitespace-pre-wrap pl-1"><Inline text={item} /></li>);
        return b.ordered ? <ol key={i} start={b.start} className="list-decimal space-y-1 pl-6">{items}</ol> : <ul key={i} className="list-disc space-y-1 pl-5">{items}</ul>;
      })}
    </div>
  );
});

function Inline({ text }: { text: string }) {
  const actions = useContext(UiActions);
  const parts = parseInline(text);
  // Some models write the name again right after the tag of an element: the chip already says it
  const repeats = (i: number) => {
    let j = i - 1;
    while (parts[j]?.type === 'text' && !parts[j].text.trim()) j--;
    const before = parts[j];
    return before?.type === 'ui' && before.kind === 'el' && actions?.elementName(Number(before.text)) === parts[i].text;
  };
  return parts.map((p, i) => {
    if (p.type === 'code' && repeats(i)) return null;
    if (p.type === 'ui') return <UiChip key={i} kind={p.kind} id={p.text} />;
    if (p.type === 'code') return <code key={i} className="rounded-sm bg-fill px-1 py-0.5 font-mono text-[0.92em]">{p.text}</code>;
    if (p.type === 'strong') return <strong key={i} className="font-semibold">{p.text}</strong>;
    if (p.type === 'link' && !isOwnAddress(p.href)) return <a key={i} href={p.href} target="_blank" rel="noreferrer noopener" className="text-link underline">{p.text}</a>;
    return p.text;
  });
}

const NAMES: Record<string, string> = { bash: 'Terminal', sh: 'Terminal', zsh: 'Terminal', shell: 'Terminal', console: 'Terminal', js: 'JavaScript', javascript: 'JavaScript', xml: 'XML', sql: 'SQL', json: 'JSON', java: 'Java', css: 'CSS', html: 'HTML' };

/** The bar with the buttons stays in sight while any line of the box is. */
function CodeBox({ lang, code, finished, t }: { lang: string; code: string; finished: boolean; t: Messages }) {
  const run = useContext(UiActions)?.runCommand;
  const command = finished && run ? typeable(lang, code, onWindows()) : null;
  const [wrap, setWrap] = useState(true);
  const [copied, setCopied] = useState(false);
  const reset = useRef<number | undefined>(undefined);
  const copySeq = useRef(0);
  useEffect(() => () => {
    copySeq.current++;
    clearTimeout(reset.current);
  }, []);
  async function copy() {
    const mine = ++copySeq.current;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }
    if (mine !== copySeq.current) return;
    clearTimeout(reset.current);
    setCopied(true);
    reset.current = window.setTimeout(() => setCopied(false), 1600);
  }
  return (
    <div role="group" aria-label={NAMES[lang] ?? (lang || t.codeBox.code)} className="rounded-card border border-border bg-background">
      <div className="sticky -top-4 z-[1] flex h-8 items-center gap-0.5 rounded-t-card border-b border-border bg-fill pl-3 pr-1">
        <span className="min-w-0 flex-1 truncate text-detail font-medium text-muted-foreground">{NAMES[lang] ?? (lang || t.codeBox.code)}</span>
        <IconButton label={t.codeBox.wrap} pressed={wrap} onClick={() => setWrap(!wrap)}><WrapText aria-hidden /></IconButton>
        <IconButton label={copied ? t.codeBox.copied : t.codeBox.copy} onClick={() => void copy()}>{copied ? <Check aria-hidden className="text-success" /> : <Copy aria-hidden />}</IconButton>
        {run && command && <IconButton label={t.codeBox.run} onClick={() => run(command)}><Play aria-hidden /></IconButton>}
      </div>
      <pre tabIndex={0} className={`select-text px-3 py-2.5 font-mono text-dense leading-relaxed ${wrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'overflow-x-auto whitespace-pre'}`}>{code}</pre>
    </div>
  );
}
