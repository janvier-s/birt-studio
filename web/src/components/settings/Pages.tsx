import { aiSetupText } from '../../lib/ai-setup-text';
import { useEffect, useState } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { fill } from '../../lib/data-text';
import { knownProblem } from '../../lib/render-problems';
import { clearLog, logText, useLog, type LogLevel } from '../../lib/log';
import { chordOf, keysText } from '../../lib/keys';
import { useSetting } from '../../lib/settings';
import { axelorText } from '../../lib/axelor-mode';
import {
  DEFAULT_KEYS, defaultKeys, giveKeys, keyProblem, keysOf, SHORTCUT_IDS, SHORTCUT_PLACES, searchShortcuts, shortcutLabels, shortcutList,
  type KeyProblem, type ShortcutId, type ShortcutRow,
} from '../../lib/shortcuts';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty';
import { Input } from '../ui/field';
import { IconButton } from '../ui/icon-button';
import { InlineAlert } from '../ui/inline-alert';
import { MenuKeys } from '../ui/kbd';
import { SegmentedControl } from '../ui/segmented-control';
import { cn, FOCUS_RING } from '../../lib/cn';
import { CopyPath, GROUP_CARD, SettingGroup, SettingHeading, SettingRow } from './SettingRow';

/** Click, then press the new keys. Escape, or a click elsewhere, leaves them as they were. */
function KeyButton({ row, recording, onRecord, onKeys, t }: { row: ShortcutRow; recording: boolean; onRecord: (on: boolean) => void; onKeys: (keys: string) => void; t: Messages }) {
  const own = t.shortcuts;
  return (
    <button
      type="button"
      data-recording={recording || undefined}
      aria-label={recording ? own.press : fill(own.change, { action: row.label, keys: row.keys ? keysText(row.keys) : own.noKeys })}
      title={recording ? undefined : own.changeHint}
      onClick={() => onRecord(!recording)}
      onBlur={() => recording && onRecord(false)}
      onKeyDown={(e) => {
        if (!recording) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') return onRecord(false);
        const keys = chordOf(e.nativeEvent);
        if (keys) onKeys(keys);
      }}
      className={cn('flex min-h-6 min-w-16 cursor-pointer items-center justify-end rounded-md px-1.5 text-detail text-muted-foreground hover:bg-fill', recording && 'bg-selected text-foreground', FOCUS_RING)}
    >
      {recording ? own.press : row.keys ? <MenuKeys keys={row.keys} className="ml-0" /> : own.noKeys}
    </button>
  );
}

export function Shortcuts({ t }: { t: Messages }) {
  const [query, setQuery] = useState('');
  const [changed, setChanged] = useSetting('shortcuts');
  const [recording, setRecording] = useState<ShortcutId | null>(null);
  const [asked, setAsked] = useState<{ id: ShortcutId; keys: string; problem: KeyProblem } | null>(null);
  const rows = searchShortcuts(shortcutList(t, changed), query);
  const own = t.shortcuts;
  const labels = shortcutLabels(t);

  function give(id: ShortcutId, keys: string) {
    setRecording(null);
    const problem = keyProblem(id, keys, changed);
    if (problem) return setAsked({ id, keys, problem });
    setAsked(null);
    setChanged(giveKeys(id, keys, [], changed));
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        <Input type="search" aria-label={own.search} placeholder={own.search} value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1" />
        <Button
          size="sm"
          disabled={SHORTCUT_IDS.every((id) => keysOf(id, changed) === defaultKeys(id))}
          onClick={() => {
            setAsked(null);
            setChanged({});
          }}
        >
          <RotateCcw aria-hidden /> {own.resetAll}
        </Button>
      </div>
      {rows.length === 0 && <EmptyState compact title={t.shortcuts.none} />}
      {SHORTCUT_PLACES.map((place) => {
        const here = rows.filter((r) => r.place === place);
        return here.length > 0 && (
          <section key={place} className="flex shrink-0 flex-col gap-2.5">
            <SettingHeading>{own.places[place]}</SettingHeading>
            <ul className={GROUP_CARD}>
              {here.map((r) => {
                const { id } = r;
                const ask = asked && asked.id === id ? asked : null;
                return (
                  <li key={id ?? r.keys} data-setting={r.label} data-shortcut={id} className="px-4 py-1.5 text-dense">
                    <div className="flex min-h-7 items-center gap-1">
                      <span className="flex-1">{r.label}</span>
                      {id && keysOf(id, changed) !== defaultKeys(id) && (
                        <IconButton label={fill(own.reset, { action: r.label, keys: keysText(defaultKeys(id)) })} onClick={() => give(id, defaultKeys(id))}>
                          <RotateCcw aria-hidden />
                        </IconButton>
                      )}
                      {id
                        ? <KeyButton row={r} recording={recording === id} onRecord={(on) => { setRecording(on ? id : null); if (on) setAsked(null); }} onKeys={(keys) => give(id, keys)} t={t} />
                        : <MenuKeys keys={r.keys} className="mr-1.5" />}
                    </div>
                    {ask && (
                      <InlineAlert
                        tone="warning"
                        className="my-1.5"
                        title={ask.problem.kind === 'used'
                          ? fill(own.used, { keys: keysText(ask.keys), actions: ask.problem.by.map((other) => `${labels[other]} (${own.places[DEFAULT_KEYS[other][0]]})`).join(', ') })
                          : fill(own.refused[ask.problem.kind], { keys: keysText(ask.keys), key: keysText('Cmd') })}
                        actions={<>
                          {ask.problem.kind === 'used' && (
                            <Button size="sm" onClick={() => { setChanged(giveKeys(ask.id, ask.keys, ask.problem.kind === 'used' ? ask.problem.by : [], changed)); setAsked(null); }}>{own.take}</Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => setAsked(null)}>{own.keep}</Button>
                        </>}
                      >
                        {ask.problem.kind === 'used' && own.usedHint}
                      </InlineAlert>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

export function AxelorRow({ lang }: { lang: Lang }) {
  const [mode, setMode] = useSetting('axelorMode');
  const text = axelorText(lang);
  return (
    <SettingRow
      title={text.title}
      hint={text.hint}
      control={<SegmentedControl label={text.title} value={mode} onValueChange={setMode} options={(['auto', 'on', 'off'] as const).map((value) => ({ value, label: text.options[value] }))} />}
    />
  );
}

export function Journal({ lang, t }: { lang: Lang; t: Messages }) {
  const own = t.journal;
  const all = useLog();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<'all' | LogLevel>('all');
  const [draft, setDraft] = useState<string | null>(null);
  // In the language of the app, with the words of BIRT in the detail
  const read = all.map((e) => {
    const text = knownProblem(e.text, t.renderCauses);
    const cause = !text && e.detail ? knownProblem(e.detail, t.renderCauses) : null;
    return text ? { ...e, text, detail: e.detail ?? e.text } : cause ? { ...e, text: `${e.text} ${cause}` } : e;
  });
  const shown = read.filter((e) => (level === 'all' || e.level === level) && `${e.text} ${e.detail ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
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
      <div className="flex shrink-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input type="search" aria-label={own.search} placeholder={own.search} value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-40 flex-1" />
          <SegmentedControl label={own.level} value={level} onValueChange={setLevel} options={[{ value: 'all', label: own.all }, { value: 'warning', label: own.warnings }, { value: 'error', label: own.errors }]} />
      </div>
      {shown.length === 0 ? <EmptyState compact title={all.length ? t.shortcuts.none : own.empty} /> : (
        <ul className={GROUP_CARD}>
          {shown.map((e) => (
            <li key={e.id} className="flex gap-3 px-4 py-2 text-dense">
              <time className="shrink-0 font-mono text-detail text-muted-foreground">{time.format(e.at)}</time>
              <div className="min-w-0 flex-1 select-text break-words">
                <span className={cn('mr-2 font-medium', tone[e.level])}>{own.levels[e.level]}</span>{e.text}
                {e.detail && <details className="mt-1 text-detail text-muted-foreground"><summary className="cursor-pointer">{own.detail}</summary><pre className="whitespace-pre-wrap font-mono">{e.detail}</pre></details>}
              </div>
            </li>
          ))}
        </ul>
      )}
      </div>
      {draft != null ? (
        <SettingGroup>
          <SettingRow title={own.exportTitle} hint={own.exportHint}>
            <textarea readOnly aria-label={own.exportTitle} value={draft} rows={8} className="w-full resize-y rounded-control border border-border bg-field p-2 font-mono text-detail" />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>{t.cancel}</Button>
              <Button variant="primary" size="sm" onClick={save}><Download aria-hidden />{t.save}</Button>
            </div>
          </SettingRow>
        </SettingGroup>
      ) : (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={!all.length} onClick={() => setDraft(logText(all))}><Download aria-hidden />{own.export}</Button>
          <Button variant="outline" size="sm" disabled={!all.length} onClick={clearLog}><Trash2 aria-hidden />{own.clear}</Button>
        </div>
      )}
    </>
  );
}

type Kept = { folder: string; items: { name: 'settings' | 'annotations' | 'usage' | 'trusted' | 'repositories' | 'connections' | 'web' | 'attachments' | 'voice' | 'tools' | 'versions' | 'fonts' | 'templates'; bytes: number; count: number }[] };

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
  // The largest first: they are what one looks for
  const rows = [
    { name: 'browser', text: [own.browser, own.browserHint], bytes: browser },
    ...(kept?.items ?? []).map((item) => ({ name: item.name, text: own.items[item.name] ?? more[item.name] ?? [item.name, ''], bytes: item.bytes })),
  ].sort((a, b) => b.bytes - a.bytes);
  const total = rows.reduce((sum, row) => sum + row.bytes, 0);
  return (
    <>
      {failed && <p role="alert" className="shrink-0 text-dense text-destructive">{failed}</p>}
      <SettingGroup>
        {kept && (
          <div className="flex items-baseline justify-between gap-4 px-4 py-3">
            <span className="text-dense font-medium">{own.total}</span>
            <span className="text-[20px] font-semibold tabular-nums leading-7 tracking-tight">{size(total)}</span>
          </div>
        )}
        {rows.map((row) => (
          <SettingRow
            key={row.name}
            title={row.text[0]}
            hint={row.text[1]}
            control={
              <span className="flex items-center gap-3">
                {kept && row.bytes > 0 && (
                  <span aria-hidden className="h-1.5 w-24 overflow-hidden rounded-full bg-fill">
                    <span className="block h-full min-w-1.5 rounded-full bg-link" style={{ width: `${(100 * row.bytes) / rows[0].bytes}%` }} />
                  </span>
                )}
                <span className={cn('w-16 text-right text-dense tabular-nums', row.bytes > 0 ? 'text-foreground' : 'text-muted-foreground')}>{size(row.bytes)}</span>
              </span>
            }
          />
        ))}
      </SettingGroup>
      {kept && (
        <SettingGroup>
          <SettingRow title={own.folder} hint={own.folderHint}><CopyPath path={kept.folder} t={t} /></SettingRow>
        </SettingGroup>
      )}
    </>
  );
}
