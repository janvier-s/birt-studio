import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { IconButton } from '../ui/icon-button';
import type { Messages } from '../../i18n';

export function PageNavigation({ pages, goTo, t }: {
  pages: { current: number; total: number };
  goTo: (page: number) => void;
  t: Messages;
}) {
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 items-center">
      <IconButton label={t.pagePrevious} className="hidden @min-[340px]:inline-flex" disabled={pages.current <= 1} onClick={() => goTo(pages.current - 1)}>
        <ChevronUp aria-hidden />
      </IconButton>
      <span className="flex items-center gap-1 whitespace-nowrap px-1 font-mono text-detail" data-testid="pdf-page-count">
        <input
          aria-label={t.previewPage}
          title={`${t.previewPage} / ${pages.total}`}
          inputMode="numeric"
          className="h-6 w-8 rounded-control border border-border bg-field text-center focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring"
          value={pageDraft ?? String(pages.current)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, ''))}
          onBlur={() => setPageDraft(null)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            const page = Math.min(pages.total, Math.max(1, Number(pageDraft) || pages.current));
            goTo(page);
            setPageDraft(null);
          }}
        />
        <span className="hidden @min-[240px]:inline">/ {pages.total}</span>
      </span>
      <IconButton label={t.pageNext} className="hidden @min-[340px]:inline-flex" disabled={pages.current >= pages.total} onClick={() => goTo(pages.current + 1)}>
        <ChevronDown aria-hidden />
      </IconButton>
    </div>
  );
}
