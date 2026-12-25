import { useEffect, useState } from 'react';
import type { Messages } from '../i18n';
import { shownPart } from '../lib/markdown';
import { ChatText } from './ChatText';

/** A text written in advance that arrives like an answer: a few words at a time */
export function TypedText({ text, onDone, t }: { text: string; onDone: () => void; t: Messages }) {
  const [length, setLength] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? text.length : 0));
  const done = length >= text.length;
  useEffect(() => {
    if (done) return onDone();
    const timer = window.setTimeout(() => setLength((n) => n + 12), 30);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [length, done]);
  return <ChatText text={shownPart(text, length)} t={t} />;
}
