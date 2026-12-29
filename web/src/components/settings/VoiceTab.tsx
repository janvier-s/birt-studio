// Adapted from Oleafly (src/components/settings/ai/DictationTab.tsx and composer/DictationModelTable.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useState } from 'react';
import { Check, Download, RefreshCw, Trash2, X } from 'lucide-react';
import { usePolledStatus } from '../../hooks/usePolledStatus';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { fileSize } from '../../lib/chat-files';
import { cn, FOCUS_RING } from '../../lib/cn';
import { fill } from '../../lib/data-text';
import { useSetting } from '../../lib/settings';
import { isUsable, readyModel, type VoiceModel, type VoiceState } from '../../lib/voice';
import { Button } from '../ui/button';
import { IconButton } from '../ui/icon-button';
import { SegmentedControl } from '../ui/segmented-control';
import { Spinner } from '../ui/spinner';
import { SettingGroup, SettingRow } from './SettingRow';

const LINK = cn('rounded-control text-link underline underline-offset-2', FOCUS_RING);
const ENGINE_PAGE = 'https://github.com/ggml-org/whisper.cpp/releases';

export function VoiceTab({ lang, t }: { lang: Lang; t: Messages }) {
  const s = t.voice.settings;
  const { state, failed, show } = usePolledStatus<VoiceState>();
  const [chosen, setChosen] = useSetting('voiceModel');
  const [language, setLanguage] = useSetting('voiceLanguage');
  useEffect(() => void show(api.voice()), []);
  const loading = state?.models.some((m) => m.state === 'loading');
  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => void show(api.voice()), 700);
    return () => clearInterval(timer);
  }, [loading]);

  const used = state && readyModel(state.models, chosen);
  const nano = (used ?? chosen) === 'nano';
  const languages = nano ? (['app', 'fr', 'en'] as const) : (['app', 'fr', 'en', 'auto'] as const);
  return (
    <>
      <p className="text-dense text-muted-foreground">{s.intro}</p>
      {failed && <p role="alert" className="text-dense text-destructive">{failed}</p>}
      {!state && !failed && <Spinner />}
      <SettingGroup>
        {state && (
          <>
            <SettingRow title={s.model} hint={s.modelHint}>
              <ul className="divide-y divide-border-soft overflow-hidden rounded-control border border-border">
                {state.models.map((m) => (
                  <ModelRow key={m.id} model={m} engineFolder={state.engineFolder} used={used === m.id} onUse={() => setChosen(m.id)} show={show} lang={lang} t={t} />
                ))}
              </ul>
              <p className="mt-2 text-detail text-muted-foreground">{s.source}</p>
              <p className="mt-1 flex flex-wrap gap-x-4 text-detail">
                {state.models.map((m) => <a key={m.id} className={LINK} href={m.page} target="_blank" rel="noreferrer noopener">{fill(s.sourcePage, { name: s.names[m.id] })}</a>)}
              </p>
            </SettingRow>
          </>
        )}
        <SettingRow
          title={s.language}
          hint={s.languageHint}
          control={<SegmentedControl label={s.language} value={nano && language === 'auto' ? 'app' : language} onValueChange={setLanguage} options={languages.map((value) => ({ value, label: s.languages[value] }))} />}
        />
      </SettingGroup>
    </>
  );
}

function ModelRow({ model, engineFolder, used, onUse, show, lang, t }: { model: VoiceModel; engineFolder: string; used: boolean; onUse: () => void; show: (asked: Promise<VoiceState>) => Promise<void>; lang: Lang; t: Messages }) {
  const s = t.voice.settings;
  const [sure, setSure] = useState(false);
  const name = s.names[model.id];
  const size = fileSize(model.size, lang);
  const ready = model.state === 'ready';
  const done = Math.min(1, (model.done ?? 0) / model.size);
  return (
    <li className={cn('flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2', used && 'bg-selected')}>
      <label className={cn('flex min-w-48 flex-1 items-start gap-2.5', isUsable(model) && 'cursor-pointer')}>
        <input type="radio" name="voice-model" aria-label={fill(s.use, { name })} checked={used} disabled={!isUsable(model)} onChange={onUse} className={cn('mt-0.5 size-4 accent-primary', FOCUS_RING)} />
        <span className="min-w-0">
          <span className="block text-dense font-medium text-foreground">{name} <span className="font-normal text-muted-foreground">{size}</span></span>
          <span className="block text-detail text-muted-foreground">{s.hints[model.id]}</span>
          {model.problem && <span role="alert" className="block text-detail text-destructive">{s.failures[model.problem] ?? s.failures.network}</span>}
        </span>
      </label>
      {model.state === 'loading' && (
        <span className="flex items-center gap-2">
          <progress aria-label={fill(s.downloadOf, { name, size })} value={done} max={1} className="h-1.5 w-24 appearance-none overflow-hidden rounded-full bg-fill [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-fill [&::-webkit-progress-value]:bg-primary" />
          <span className="w-9 text-right text-detail tabular-nums text-muted-foreground">{new Intl.NumberFormat(lang, { style: 'percent' }).format(done)}</span>
          <IconButton label={s.stop} onClick={() => void show(api.voiceModel('stop', model.id))}><X aria-hidden /></IconButton>
        </span>
      )}
      {model.state === 'absent' && model.needsWhisper && (
        <Button variant="outline" size="sm" onClick={() => void show(api.voice())}><RefreshCw aria-hidden />{s.check}</Button>
      )}
      {model.state === 'absent' && !model.needsWhisper && (
        <Button variant="outline" size="sm" aria-label={fill(s.downloadOf, { name, size })} onClick={() => void show(api.voiceModel('download', model.id))}><Download aria-hidden />{s.download}</Button>
      )}
      {ready && (
        <span className="flex items-center gap-1.5">
          <span className="flex items-center gap-1 text-detail text-success"><Check aria-hidden className="size-3.5" />{s.ready}</span>
          {sure
            ? <Button autoFocus variant="destructive" size="sm" aria-label={fill(s.remove, { name })} onBlur={() => setSure(false)} onClick={() => void show(api.voiceModel('remove', model.id))}>{s.removeConfirm}</Button>
            : <IconButton label={fill(s.remove, { name })} onClick={() => setSure(true)}><Trash2 aria-hidden /></IconButton>}
        </span>
      )}
      {model.needsWhisper && (
        <div className="w-full pl-6.5 text-detail">
          <p className="text-warning">{s.engineMissing}</p>
          <details className="mt-1 text-muted-foreground">
            <summary className={cn('w-fit cursor-pointer rounded-control', FOCUS_RING)}>{s.engineHow}</summary>
            <ul className="mt-1.5 flex list-disc flex-col gap-1.5 pl-4">
              <li>{s.engineMac} <code className="select-all font-mono text-foreground">brew install whisper-cpp</code></li>
              <li>{s.engineWindows} <code className="select-all break-all font-mono text-foreground">{engineFolder}</code></li>
              <li>{s.engineLinux} <code className="select-all font-mono text-foreground">whisper-cli</code></li>
              <li><a className={LINK} href={ENGINE_PAGE} target="_blank" rel="noreferrer noopener">{s.enginePage}</a></li>
            </ul>
          </details>
        </div>
      )}
    </li>
  );
}
