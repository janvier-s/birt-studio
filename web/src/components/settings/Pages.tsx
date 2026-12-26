import { aiSetupText } from '../../lib/ai-setup-text';
import { useEffect, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { fill } from '../../lib/data-text';
import { clearLog, logText, useLog, type LogLevel } from '../../lib/log';
import { SHORTCUT_PLACES, searchShortcuts, shortcutList } from '../../lib/shortcuts';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty';
import { Input } from '../ui/field';
import { MenuKeys } from '../ui/kbd';
import { SegmentedControl } from '../ui/segmented-control';
import { SECTION_TITLE_CLASS } from '../ui/section-title';
import { cn } from '../../lib/cn';
import { SettingRow } from './SettingRow';

export function Shortcuts({ t }: { t: Messages }) {
  const [query, setQuery] = useState('');
  const rows = searchShortcuts(shortcutList(t), query);
  const own = t.shortcuts;
  return (
    <>
      <Input type="search" aria-label={own.search} placeholder={own.search} value={query} onChange={(e) => setQuery(e.target.value)} className="shrink-0" />
      {rows.length === 0 && <EmptyState compact title={t.shortcuts.none} />}
      {SHORTCUT_PLACES.map((place) => {
        const here = rows.filter((r) => r.place === place);
        return here.length > 0 && (
          <section key={place}>
            <h3 className={cn(SECTION_TITLE_CLASS, 'mb-1.5 text-muted-foreground')}>{own.places[place]}</h3>
            <ul className="divide-y divide-border rounded-card border border-border bg-background">
              {here.map((r) => (
                <li key={r.keys + r.label} className="flex items-center justify-between gap-4 px-3 py-2 text-dense">
                  <span>{r.label}</span>
                  <MenuKeys keys={r.keys} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

export function Journal({ lang, t }: { lang: Lang; t: Messages }) {
  const own = t.journal;
  const all = useLog();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<'all' | LogLevel>('all');
  const [draft, setDraft] = useState<string | null>(null);
  const shown = all.filter((e) => (level === 'all' || e.level === level) && `${e.text} ${e.detail ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const tone = { info: 'text-muted-foreground', warning: 'text-warning', error: 'text-destructive' };

  function save() {
    const url = URL.createObjectURL(new Blob([draft!], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'birt-studio-journal.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDraft(null);
  }

  return (
    <>
      <p className="text-dense text-muted-foreground">{own.intro}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" aria-label={own.search} placeholder={own.search} value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-40 flex-1" />
        <SegmentedControl label={own.level} value={level} onValueChange={setLevel} options={[{ value: 'all', label: own.all }, { value: 'warning', label: own.warnings }, { value: 'error', label: own.errors }]} />
      </div>
      {shown.length === 0 ? <EmptyState compact title={all.length ? t.shortcuts.none : own.empty} /> : (
        <ul className="divide-y divide-border rounded-card border border-border bg-background">
          {shown.map((e) => (
            <li key={e.id} className="flex gap-3 px-3 py-2 text-dense">
              <time className="shrink-0 font-mono text-detail text-muted-foreground">{time.format(e.at)}</time>
              <div className="min-w-0 flex-1 select-text break-words">
                <span className={cn('mr-2 font-medium', tone[e.level])}>{own.levels[e.level]}</span>{e.text}
                {e.detail && <details className="mt-1 text-detail text-muted-foreground"><summary className="cursor-pointer">{own.detail}</summary><pre className="whitespace-pre-wrap font-mono">{e.detail}</pre></details>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {draft != null ? (
        <SettingRow title={own.exportTitle} hint={own.exportHint}>
          <textarea readOnly aria-label={own.exportTitle} value={draft} rows={8} className="w-full resize-y rounded-control border border-border bg-field p-2 font-mono text-detail" />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>{t.cancel}</Button>
            <Button variant="primary" size="sm" onClick={save}><Download aria-hidden />{t.save}</Button>
          </div>
        </SettingRow>
      ) : (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={!all.length} onClick={() => setDraft(logText(all))}><Download aria-hidden />{own.export}</Button>
          <Button variant="outline" size="sm" disabled={!all.length} onClick={clearLog}><Trash2 aria-hidden />{own.clear}</Button>
        </div>
      )}
    </>
  );
}

type Kept = { folder: string; items: { name: 'settings' | 'annotations' | 'usage' | 'trusted' | 'connections' | 'web' | 'attachments' | 'voice' | 'tools' | 'versions' | 'fonts' | 'templates'; bytes: number; count: number }[] };

export function Storage({ lang, t }: { lang: Lang; t: Messages }) {
  const own = t.storage;
  const [kept, setKept] = useState<Kept | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => void api.storage().then(setKept, (e) => setFailed(e.message)), []);
  const size = (bytes: number) => {
    const [value, unit] = bytes < 1e6 ? [bytes / 1e3, 'kilobyte'] : [bytes / 1e6, 'megabyte'];
    return new Intl.NumberFormat(lang, { style: 'unit', unit, maximumFractionDigits: 1 }).format(value);
  };
  const more: Record<string, [string, string]> = { attachments: t.files.storage, voice: t.voice.storage, tools: aiSetupText(lang).storage };
  const browser = Object.keys(localStorage).filter((key) => key.startsWith('birt-studio-')).reduce((sum, key) => sum + 2 * (key.length + (localStorage.getItem(key)?.length ?? 0)), 0);
  const value = (bytes: number) => <span className="font-mono text-dense text-muted-foreground">{size(bytes)}</span>;
  return (
    <>
      <p className="text-dense text-muted-foreground">{own.intro}</p>
      <SettingRow title={own.browser} hint={own.browserHint} control={value(browser)} />
      {failed && <p role="alert" className="text-dense text-destructive">{failed}</p>}
      {kept?.items.map((item) => (
        <SettingRow key={item.name} title={(own.items[item.name] ?? more[item.name] ?? [item.name, ''])[0]} hint={(own.items[item.name] ?? more[item.name] ?? [item.name, ''])[1]} control={value(item.bytes)} />
      ))}
      {kept && <p className="select-text text-detail text-muted-foreground">{fill(own.folder, { folder: kept.folder })}</p>}
    </>
  );
}
