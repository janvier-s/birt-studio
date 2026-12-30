// Dictation in the message box: a microphone, then a bar while it listens. The text goes in the box, and is never sent by itself.
// Adapted from Oleafly (src/components/ai/composer/DictationBar.tsx and DictationButton.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, X } from 'lucide-react';
import { api } from '../api';
import type { Lang, Messages } from '../i18n';
import { fill } from '../lib/data-text';
import { keysText } from '../lib/keys';
import { useSetting } from '../lib/settings';
import { clock, readyModel, record, spokenLanguage, VoiceProblem, type Recording } from '../lib/voice';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { Spinner } from './ui/spinner';

export type VoicePhase = 'idle' | 'asking' | 'listening' | 'writing';

/** `active`: this conversation is on screen. The microphone never stays open behind another one. */
export function useVoice({ lang, active, onText }: { lang: Lang; active: boolean; onText: (text: string) => void }) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [problem, setProblem] = useState<VoiceProblem | null>(null);
  const [chosen] = useSetting('voiceModel');
  const [language] = useSetting('voiceLanguage');
  const recording = useRef<Recording | null>(null);
  const model = useRef<string>('');
  // A new number for each dictation: an old one that answers late does nothing
  const turn = useRef(0);
  const request = useRef<AbortController | null>(null);

  function fail(e: unknown) {
    setPhase('idle');
    setProblem(e instanceof VoiceProblem ? e : new VoiceProblem('failed', (e as Error)?.message));
  }

  async function start() {
    if (phase !== 'idle') return;
    const mine = ++turn.current;
    setProblem(null);
    setPhase('asking');
    try {
      const state = await api.voice();
      if (turn.current !== mine) return;
      const ready = readyModel(state.models, chosen);
      if (!ready) throw new VoiceProblem(state.models.some((m) => m.state === 'ready') ? 'engine' : 'model');
      model.current = ready;
      const started = await record(() => void finish());
      // Cancelled while the browser was asking
      if (turn.current !== mine) return started.cancel();
      recording.current = started;
      setPhase('listening');
    } catch (e) {
      if (turn.current === mine) fail(e);
    }
  }

  async function finish() {
    const now = recording.current;
    if (!now) return;
    recording.current = null;
    const mine = turn.current;
    setPhase('writing');
    const abort = (request.current = new AbortController());
    try {
      const text = await api.voiceText(await now.finish(), { model: model.current, lang: spokenLanguage(language, lang, model.current), signal: abort.signal });
      if (turn.current !== mine) return;
      if (!text) throw new VoiceProblem('noSpeech');
      setPhase('idle');
      onText(text);
    } catch (e) {
      if (turn.current === mine) fail(e);
    }
  }

  function cancel() {
    turn.current += 1;
    recording.current?.cancel();
    recording.current = null;
    request.current?.abort();
    setPhase('idle');
  }

  const latest = useRef(cancel);
  latest.current = cancel;
  useEffect(() => () => latest.current(), []);
  useEffect(() => {
    if (!active) latest.current();
  }, [active]);

  return { phase, problem, start, finish, cancel, dismiss: () => setProblem(null), level: () => recording.current?.level() ?? 0 };
}

export type Voice = ReturnType<typeof useVoice>;

export function VoiceButton({ voice, t }: { voice: Voice; t: Messages }) {
  return (
    <IconButton label={t.voice.start} className="size-8 shrink-0 rounded-full" onClick={() => void voice.start()}>
      <Mic aria-hidden />
    </IconButton>
  );
}

const BARS = 48;

function Levels({ voice }: { voice: Voice }) {
  const [{ levels, seconds }, setLook] = useState(() => ({ levels: Array<number>(BARS).fill(0), seconds: 0 }));
  useEffect(() => {
    const since = Date.now();
    const timer = setInterval(() => setLook((old) => ({ levels: [...old.levels.slice(1), voice.level()], seconds: (Date.now() - since) / 1000 })), 90);
    return () => clearInterval(timer);
  }, []);
  return (
    <span className="flex min-w-0 flex-1 basis-32 items-center gap-2">
      <span aria-hidden data-testid="voice-levels" className="flex h-5 min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden">
        {levels.map((level, i) => <span key={i} className="w-0.5 shrink-0 rounded-full bg-primary" style={{ height: `${Math.max(10, Math.round(level * 100))}%` }} />)}
      </span>
      <span className="shrink-0 text-detail tabular-nums text-muted-foreground">{clock(seconds)}</span>
    </span>
  );
}

/** In place of the buttons of the message box */
export function VoiceBar({ voice, t }: { voice: Voice; t: Messages }) {
  const s = t.voice;
  const main = useRef<HTMLDivElement>(null);
  const listening = voice.phase === 'listening';
  // Enter writes, Escape gives up: the keys work at once
  useEffect(() => main.current?.querySelector<HTMLElement>(listening ? '[data-main]' : 'button')?.focus(), [listening]);
  return (
    <div
      ref={main}
      role="group"
      aria-label={s.bar}
      data-phase={voice.phase}
      className="flex min-h-8 min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 pl-1.5"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        voice.cancel();
      }}
    >
      <span role="status" className={listening ? 'sr-only' : 'flex min-w-0 flex-1 basis-32 items-center gap-2 text-dense text-muted-foreground'}>
        {!listening && <Spinner />}
        <span className="min-w-0">{voice.phase === 'asking' ? s.asking : listening ? s.listening : s.writing}</span>
      </span>
      {listening && <Levels voice={voice} />}
      <Button variant="ghost" size="sm" className="shrink-0" title={`${s.cancel} (${keysText('Escape')})`} onClick={voice.cancel}>{s.cancel}</Button>
      {listening && <Button data-main variant="primary" size="sm" className="shrink-0" title={`${s.insert} (${keysText('Enter')})`} onClick={() => void voice.finish()}>{s.insert}</Button>}
    </div>
  );
}

export function VoiceNotice({ voice, onSettings, t }: { voice: Voice; onSettings: () => void; t: Messages }) {
  const s = t.voice;
  if (!voice.problem) return null;
  const { code, message } = voice.problem;
  return (
    <div role="alert" className="mb-1 flex items-start gap-2 rounded-card border border-warning/40 bg-warning/5 px-2.5 py-1.5 text-detail leading-snug">
      <MicOff aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warning" />
      <div className="min-w-0 flex-1">
        <p className="break-words text-foreground">{fill(s.problems[code] ?? s.problems.failed, { reason: message })}</p>
        {(code === 'model' || code === 'engine') && <Button variant="outline" size="sm" className="mt-1.5 h-auto min-h-7 max-w-full shrink whitespace-normal py-1 text-left" onClick={onSettings}>{s.open}</Button>}
      </div>
      <IconButton label={s.dismiss} className="size-6 shrink-0" onClick={voice.dismiss}><X aria-hidden /></IconButton>
    </div>
  );
}
