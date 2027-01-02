// Adapted from Oleafly (src/components/settings/DictionaryDownloads.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useState } from 'react';
import { Check, ChevronRight, Download, ExternalLink, Server, Trash2 } from 'lucide-react';
import { api, type ApiError } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { cn, FOCUS_RING } from '../../lib/cn';
import { fill } from '../../lib/data-text';
import { showDownloadedFonts, type FontKind, type FontLibrary, type LibraryFont } from '../../lib/font-library';
import { FONT_SAMPLES } from '../../lib/font-samples';
import { ENGLISH_SAMPLES, FONT_TITLES } from '../../lib/font-titles';
import { fontsRead, readFontsAgain, useFonts } from '../../lib/fonts';
import { Button } from '../ui/button';
import { EmptyState, LoadingState } from '../ui/empty';
import { Input } from '../ui/field';
import { IconButton } from '../ui/icon-button';
import { SegmentedControl } from '../ui/segmented-control';
import { Spinner } from '../ui/spinner';
import { Tabs } from '../ui/tabs';
import { CopyPath, GROUP_CARD } from './SettingRow';

const SHOWN_AT_FIRST = 40;
const KINDS: FontKind[] = ['sans', 'serif', 'mono', 'script', 'barcode'];
const LICENSES: Record<string, string> = { 'OFL-1.1': 'SIL Open Font License 1.1', 'Apache-2.0': 'Apache License 2.0' };

export default function FontsPage({ lang, t }: { lang: Lang; t: Messages }) {
  const own = t.fontsPage;
  const [tab, setTab] = useState<'download' | 'computer'>('download');
  const [kind, setKind] = useState<'all' | FontKind>('all');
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
      <ServerAdvice folder={library?.folder} t={t} />
      <Tabs
        label={own.title}
        idBase="settings-fonts"
        value={tab}
        onValueChange={setTab}
        className="h-9 shrink-0 border-b border-border"
        tabs={[{ value: 'download', label: own.tabs.download, count: library?.fonts.length }, { value: 'computer', label: own.tabs.computer, count: families?.length }]}
      />
      <div role="tabpanel" id={`settings-fonts-panel-${tab}`} aria-labelledby={`settings-fonts-tab-${tab}`} className="flex shrink-0 flex-col gap-4">
        {tab === 'computer' ? <AvailableFonts families={families} t={t} /> : (
          <>
            <SegmentedControl label={own.kind} value={kind} onValueChange={setKind} className="w-fit max-w-full flex-wrap" options={[{ value: 'all', label: own.allKinds }, ...KINDS.map((value) => ({ value, label: own.kinds[value] }))]} />
            {failed && <p role="alert" className="text-dense text-destructive">{failed}</p>}
            {!library && !failed && <LoadingState label={own.title} className="h-auto py-10" />}
            {library && (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-3">
                {library.fonts.filter((font) => kind === 'all' || font.kind === kind).map((font) => (
                  <FontCard
                    key={font.id}
                    font={font}
                    onComputer={!font.installed && known.has(font.family.toLowerCase())}
                    busy={busy === font.id}
                    locked={busy !== null}
                    asking={asking === font.id}
                    notice={notice?.id === font.id ? notice : null}
                    onAsk={(on) => setAsking(on ? font.id : null)}
                    onChange={(action) => void change(font, action)}
                    lang={lang}
                    t={t}
                  />
                ))}
              </ul>
            )}
            <p className="text-detail text-muted-foreground">{own.toDownloadHint}</p>
          </>
        )}
      </div>
    </>
  );
}

/** Always said, in one line. Why and how are one click away. */
function ServerAdvice({ folder, t }: { folder?: string; t: Messages }) {
  const own = t.fontsPage;
  return (
    <details className="group shrink-0 rounded-card border border-border bg-background">
      <summary className={cn('flex cursor-pointer list-none items-center gap-3 rounded-card px-4 py-2.5 text-dense', FOCUS_RING)}>
        <Server aria-hidden className="size-4 shrink-0 text-warning" />
        <span className="min-w-0 flex-1"><strong className="mr-1.5 font-medium">{own.server}</strong> <span className="text-muted-foreground">{own.serverShort}</span></span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
      </summary>
      <div className="flex flex-col gap-2 px-4 pb-4 pl-11 text-dense text-muted-foreground">
        <p className="max-w-[68ch]">{own.serverText}</p>
        <p className="max-w-[68ch]">{own.serverCheck}</p>
        {folder && <><p>{own.serverHow}</p><CopyPath path={folder} t={t} /></>}
      </div>
    </details>
  );
}

function FontCard({ font, onComputer, busy, locked, asking, notice, onAsk, onChange, lang, t }: {
  font: LibraryFont;
  /** Installed by something else than BIRT Studio */
  onComputer: boolean;
  busy: boolean;
  /** One change at a time */
  locked: boolean;
  asking: boolean;
  notice: { text: string; problem?: boolean } | null;
  onAsk: (on: boolean) => void;
  onChange: (action: 'install' | 'remove') => void;
  lang: Lang;
  t: Messages;
}) {
  const own = t.fontsPage;
  const [open, setOpen] = useState(false);
  const size = sizeText(font.bytes, lang);
  return (
    <li data-font={font.id} className="flex flex-col rounded-card border border-border bg-background">
      <h3 className="sr-only">{font.family}</h3>
      <FontSpecimen lang={lang} id={font.id} label={fill(own.sampleOf, { font: font.family })} />
      <div className="flex flex-1 flex-col px-5 pb-3">
        {/* Bars cannot be read: this one also has its name in plain letters */}
        <p className="text-detail font-medium text-muted-foreground">{FONT_TITLES[font.id] ? own.kinds[font.kind] : `${font.family}, ${own.kinds[font.kind].toLowerCase()}`}</p>
        <p className="mt-0.5 min-h-10 text-dense">{own.about[font.id]}</p>
        <div className="flex min-h-10 items-center gap-1.5 pt-3">
          {onComputer || font.installed ? (
            <span className={cn('flex items-center gap-1.5 text-dense', font.installed ? 'text-success' : 'text-muted-foreground')}>
              <Check aria-hidden className="size-4" />{font.installed ? own.installed : own.onComputer}
            </span>
          ) : (
            <Button variant="outline" size="sm" disabled={locked} aria-busy={busy} aria-label={fill(own.downloadOne, { font: font.family })} onClick={() => onChange('install')}>
              {busy ? <Spinner /> : <Download aria-hidden />}{busy ? own.downloading : own.download}
              {!busy && <span className="font-normal text-muted-foreground">{size}</span>}
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-expanded={open} className="ml-auto" aria-label={`${own.details}: ${font.family}`} onClick={() => setOpen(!open)}>
            {own.details}<ChevronRight aria-hidden className={cn('transition-transform', open && 'rotate-90')} />
          </Button>
          {font.installed && (asking || busy ? (
            <Button
              autoFocus
              variant="destructive"
              size="sm"
              disabled={locked}
              aria-label={fill(own.removeOneAsk, { font: font.family })}
              onBlur={() => onAsk(false)}
              onClick={() => {
                onAsk(false);
                onChange('remove');
              }}
            >
              {busy ? <Spinner /> : <Trash2 aria-hidden />}{own.removeAsk}
            </Button>
          ) : (
            <IconButton label={fill(own.removeOne, { font: font.family })} disabled={locked} onClick={() => onAsk(true)}><Trash2 aria-hidden /></IconButton>
          ))}
        </div>
        {open && (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-border pt-3 text-detail [&>dt]:text-muted-foreground">
            <dt>{own.designer}</dt><dd>{font.designer}</dd>
            <dt>{own.licence}</dt><dd>{LICENSES[font.license] ?? font.license}</dd>
            <dt>{own.size}</dt><dd>{size}</dd>
            <dd className="col-span-2 pt-1">
              <a href={font.page} target="_blank" rel="noreferrer" className={cn('inline-flex items-center gap-1 rounded-control text-link hover:underline', FOCUS_RING)}>
                {own.source}<ExternalLink aria-hidden className="size-3" />
              </a>
            </dd>
          </dl>
        )}
        <div role="status">
          {notice && <p className={cn('mt-2 text-detail', notice.problem ? 'text-destructive' : 'text-success')}>{notice.text}</p>}
        </div>
      </div>
    </li>
  );
}

const sizeText = (bytes: number, lang: Lang) => {
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, 'kilobyte'] : [bytes / 1e6, 'megabyte'];
  return new Intl.NumberFormat(lang, { style: 'unit', unit, maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
};

/** Drawn without the font: it is seen before it is downloaded. Its name large, then a line of an invoice. */
function FontSpecimen({ id, label, lang }: { id: string; label: string; lang: Lang }) {
  const title = FONT_TITLES[id];
  const sample = FONT_SAMPLES[id];
  const [width, path] = (lang === 'en' && ENGLISH_SAMPLES[id]) || (sample ? [sample[0], sample[3]] : [0, '']);
  return (
    <div role="img" aria-label={label} className="flex h-32 flex-col justify-center gap-2.5 overflow-hidden px-5 text-foreground">
      {/* The same line and the same size for all: only the letters differ */}
      {title && <Drawn width={title[0]} up={820} down={260} path={title[1]} size={id === 'greatvibes' ? 50 : 42} />}
      {sample && <Drawn width={width} up={sample[1]} down={sample[2]} path={path} size={title ? 16 : 62} className={title && 'text-muted-foreground'} />}
    </div>
  );
}

function Drawn({ width, up, down, path, size, className }: { width: number; up: number; down: number; path: string; size: number; className?: string }) {
  return (
    <svg aria-hidden viewBox={`0 ${-up} ${width} ${up + down}`} style={{ height: ((up + down) / 1000) * size }} className={cn('block max-w-full shrink-0 self-start overflow-visible', className)}>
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
  if (!families) {
    return failed
      ? <p role="alert" className="text-dense text-destructive">{fill(own.unread, { reason: failed })}</p>
      : <LoadingState label={own.reading} className="h-auto py-10" />;
  }
  return (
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
      />
      {found.length === 0 ? <EmptyState compact title={own.none} /> : (
        <ul className={GROUP_CARD}>
          {found.slice(0, count).map((name) => (
            <li key={name} className="flex flex-wrap items-baseline gap-x-6 px-4 py-2.5">
              {/* The name in plain letters: some fonts only draw signs */}
              <span className="w-44 shrink-0 truncate text-dense text-muted-foreground" title={name}>{name}</span>
              <span aria-hidden className="min-w-0 flex-1 truncate text-[21px] leading-8" style={{ fontFamily: `"${name.replace(/["\\]/g, '')}"` }}>{own.sample}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-detail text-muted-foreground">{own.available}</p>
        {found.length > count && <Button variant="outline" size="sm" onClick={() => setCount(count + 100)}>{fill(own.more, { n: String(found.length - count) })}</Button>}
      </div>
    </>
  );
}
