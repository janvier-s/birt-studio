// Adapted from Oleafly (src/components/settings/DictionaryDownloads.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useState } from 'react';
import { Download, ExternalLink, Trash2 } from 'lucide-react';
import { api, type ApiError } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { cn } from '../../lib/cn';
import { fill } from '../../lib/data-text';
import { showDownloadedFonts, type FontLibrary, type LibraryFont } from '../../lib/font-library';
import { FONT_SAMPLES } from '../../lib/font-samples';
import { fontsRead, readFontsAgain, useFonts } from '../../lib/fonts';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { EmptyState, LoadingState } from '../ui/empty';
import { Input } from '../ui/field';
import { InlineAlert } from '../ui/inline-alert';
import { SECTION_TITLE_CLASS } from '../ui/section-title';
import { Spinner } from '../ui/spinner';

const SHOWN_AT_FIRST = 40;
const LICENSES: Record<string, string> = { 'OFL-1.1': 'SIL Open Font License 1.1', 'Apache-2.0': 'Apache License 2.0' };

export default function FontsPage({ lang, t }: { lang: Lang; t: Messages }) {
  const own = t.fontsPage;
  const [library, setLibrary] = useState<FontLibrary | null>(null);
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: string; text: string; problem?: boolean } | null>(null);
  const families = useFonts();
  useEffect(() => void api.fontLibrary().then(setLibrary, (e) => setFailed(e.message)), []);

  async function change(font: LibraryFont, action: 'install' | 'remove') {
    setBusy(font.id);
    setNotice(null);
    try {
      const next = await api.changeFont(action, font.id);
      setLibrary(next);
      showDownloadedFonts(next.fonts);
      // Not waited for: the first reading of the fonts of the computer takes seconds
      if (next.ready) void readFontsAgain().catch(() => {});
      setNotice({ id: font.id, text: [fill(action === 'install' && next.ready ? own.added : action === 'remove' ? own.removed : '', { font: font.family }), !next.ready && own.later].filter(Boolean).join(' ') });
    } catch (e) {
      const { code, message } = e as ApiError;
      setNotice({ id: font.id, problem: true, text: fill(own.problems[code ?? ''] ?? own.problems.FONT_DISK, { reason: message }) });
    } finally {
      setBusy(null);
    }
  }

  const known = new Set(families?.map((name) => name.toLowerCase()));
  return (
    <>
      <p className="text-dense text-muted-foreground">{own.intro}</p>
      <InlineAlert tone="warning" title={own.server} className="shrink-0">
        <p>{own.serverText}</p>
        {library && <p className="mt-1">{fill(own.serverHow, { folder: library.folder })}</p>}
      </InlineAlert>

      <h3 className={cn(SECTION_TITLE_CLASS, 'mt-2 text-muted-foreground')}>{own.toDownload}</h3>
      <p className="text-detail text-muted-foreground">{own.toDownloadHint}</p>
      {failed && <p role="alert" className="text-dense text-destructive">{failed}</p>}
      {library && (
        <ul className="divide-y divide-border rounded-card border border-border bg-background">
          {library.fonts.map((font) => {
            const onComputer = !font.installed && known.has(font.family.toLowerCase());
            const ask = asking === font.id;
            return (
              <li key={font.id} data-font={font.id} className="px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-48 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-dense font-medium">
                      {font.family}
                      <Badge>{own.kinds[font.kind]}</Badge>
                      {font.installed && <Badge tone="success">{own.installed}</Badge>}
                    </div>
                    <p className="text-detail text-muted-foreground">{own.about[font.id]}</p>
                  </div>
                  {onComputer ? (
                    <span className="text-detail text-muted-foreground">{own.onComputer}</span>
                  ) : font.installed ? (
                    <Button
                      variant={ask ? 'destructive' : 'outline'}
                      size="sm"
                      disabled={busy !== null}
                      aria-label={fill(ask ? own.removeOneAsk : own.removeOne, { font: font.family })}
                      onBlur={() => setAsking(null)}
                      onClick={() => {
                        setAsking(ask ? null : font.id);
                        if (ask) void change(font, 'remove');
                      }}
                    >
                      {busy === font.id ? <Spinner /> : <Trash2 aria-hidden />}{ask ? own.removeAsk : own.remove}
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled={busy !== null} aria-busy={busy === font.id} aria-label={fill(own.downloadOne, { font: font.family })} onClick={() => void change(font, 'install')}>
                      {busy === font.id ? <Spinner /> : <Download aria-hidden />}{busy === font.id ? own.downloading : own.download}
                    </Button>
                  )}
                </div>
                <FontSample id={font.id} label={fill(own.sampleOf, { font: font.family })} />
                <p className="text-detail text-muted-foreground">
                  {fill(own.details, { license: LICENSES[font.license] ?? font.license, size: sizeText(font.bytes, lang), designer: font.designer })}{' '}
                  <a href={font.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-link hover:underline">
                    {own.source}<ExternalLink aria-hidden className="size-3" />
                  </a>
                </p>
                <div role="status">
                  {notice?.id === font.id && <p className={cn('mt-1 text-detail', notice.problem ? 'text-destructive' : 'text-success')}>{notice.text}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <AvailableFonts families={families} t={t} />
    </>
  );
}

const sizeText = (bytes: number, lang: Lang) => {
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, 'kilobyte'] : [bytes / 1e6, 'megabyte'];
  return new Intl.NumberFormat(lang, { style: 'unit', unit, maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
};

/** Drawn without the font: it is seen before it is downloaded */
function FontSample({ id, label }: { id: string; label: string }) {
  const sample = FONT_SAMPLES[id];
  if (!sample) return null;
  const [width, up, down, path] = sample;
  return (
    <svg role="img" aria-label={label} viewBox={`0 ${-up} ${width} ${up + down}`} style={{ height: ((up + down) / 1000) * 22 }} className="my-1.5 block max-w-full text-foreground">
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function AvailableFonts({ families, t }: { families: string[] | null; t: Messages }) {
  const own = t.fontsPage;
  const [query, setQuery] = useState('');
  const [count, setCount] = useState(SHOWN_AT_FIRST);
  const [failed, setFailed] = useState('');
  useEffect(() => void fontsRead().catch((e) => setFailed(e.message)), []);
  const found = (families ?? []).filter((name) => name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <h3 className={cn(SECTION_TITLE_CLASS, 'mt-3 flex items-center gap-1.5 text-muted-foreground')}>
        {own.available}
        {families && <Badge>{found.length}</Badge>}
      </h3>
      {failed && !families && <p role="alert" className="text-dense text-destructive">{fill(own.unread, { reason: failed })}</p>}
      {!families && !failed && <LoadingState label={own.reading} className="h-auto py-6" />}
      {families && (
        <>
          <Input
            type="search"
            aria-label={own.search}
            placeholder={own.search}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCount(SHOWN_AT_FIRST);
            }}
            className="shrink-0"
          />
          {found.length === 0 ? (
            <EmptyState compact title={own.none} />
          ) : (
            <ul className="divide-y divide-border rounded-card border border-border bg-background">
              {found.slice(0, count).map((name) => (
                <li key={name} className="flex flex-wrap items-baseline gap-x-4 px-3 py-1.5">
                  <span className="w-44 shrink-0 truncate text-detail text-muted-foreground" title={name}>{name}</span>
                  <span aria-hidden className="min-w-0 flex-1 truncate text-[17px]" style={{ fontFamily: `"${name.replace(/["\\]/g, '')}"` }}>{own.sample}</span>
                </li>
              ))}
            </ul>
          )}
          {found.length > count && (
            <Button variant="outline" size="sm" className="self-start" onClick={() => setCount(count + 100)}>{fill(own.more, { n: String(found.length - count) })}</Button>
          )}
        </>
      )}
    </>
  );
}
