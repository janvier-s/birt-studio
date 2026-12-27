import { useState } from 'react';
import { MessageSquareOff } from 'lucide-react';
import { extraText } from '../lib/extra-text';
import { Button } from './ui/button';

/** BIRT removes the comments of the XML: said before the file loses them. `typed` counts those the user just wrote. */
export function XmlCommentsBar({ inFile, typed }: { inFile: boolean; typed: number }) {
  const [closed, setClosed] = useState({ file: false, typed: 0 });
  const isTyped = typed > closed.typed;
  if (!isTyped && (!inFile || closed.file)) return null;
  const text = extraText().comments;
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-warning/10 px-3 py-1.5 text-dense">
      <MessageSquareOff aria-hidden className="size-4 shrink-0 text-warning" />
      <span className="min-w-0 flex-1">{isTyped ? text.typed : text.file}</span>
      <Button variant="ghost" size="sm" onClick={() => setClosed(isTyped ? { ...closed, typed } : { ...closed, file: true })}>{text.ok}</Button>
    </div>
  );
}
