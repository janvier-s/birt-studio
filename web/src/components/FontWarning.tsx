import { AlertTriangle } from 'lucide-react';
import type { Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { missingFont, printedFont } from '../lib/font-names';
import { useFonts } from '../lib/fonts';

/** Says when the PDF will not use the chosen font. */
export function FontWarning({ value, t, iconOnly }: { value: string; t: Messages; iconOnly?: boolean }) {
  useFonts();
  const font = missingFont(value);
  if (!font) return null;
  const text = fill(t.data.fontMissing, { font, used: printedFont(value) });
  return (
    <span role="status" title={text} aria-label={text} className="flex shrink-0 items-start gap-1.5 py-0.5 text-detail text-warning">
      <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      {!iconOnly && text}
    </span>
  );
}
