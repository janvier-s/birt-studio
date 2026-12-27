import { useEffect, useState } from 'react';
import { Check, Copy, Star, Terminal, Wifi } from 'lucide-react';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import type { AiLevel, AiSettings, ChatProvider, UsageRow } from '../../types';
import { filterModels, favoriteKey, installedFirst, setAgentShown, toggleFavorite } from '../../lib/ai-models';
import { saveAiSettings, useAiSettings } from '../../lib/ai-settings';
import { browserId } from '../../lib/chat-files';
import { clearHistory } from '../../lib/chat-history';
import { cn, FOCUS_RING } from '../../lib/cn';
import { useSetting } from '../../lib/settings';
import { Button } from '../ui/button';
import { Input } from '../ui/field';
import { SegmentedControl } from '../ui/segmented-control';
import { Spinner } from '../ui/spinner';
import { Tabs } from '../ui/tabs';
import { AgentLogo } from '../AgentLogo';
import { Context } from './Context';
import { QuotaList } from './Quota';
import { GROUP_CARD, SettingGroup, SettingHeading, SettingRow, Switch } from './SettingRow';
import { VoiceTab } from './VoiceTab';
import { openForAgent } from '../../lib/run-in-terminal';

export type AiTab = 'assistant' | 'agents' | 'tools' | 'context' | 'voice' | 'usage';
const LEVELS: AiLevel[] = ['read', 'ask', 'apply'];

export function AiSection({ tab, onTab, lang, t }: { tab: AiTab; onTab: (tab: AiTab) => void; lang: Lang; t: Messages }) {
  const s = t.settings;
  const [error, setError] = useState('');
  const save = (change: Partial<Omit<AiSettings, 'problem'>>) =>
    saveAiSettings(change).then(() => setError(''), (e) => setError(e.message));

  return (
    <>
      <Tabs
        label={s.ai}
        idBase="settings-ai"
        value={tab}
        onValueChange={onTab}
        className="h-9 shrink-0 border-b border-border"
        tabs={(['assistant', 'agents', 'tools', 'context', 'voice', 'usage'] as const).map((value) => ({ value, label: s.aiTabs[value] }))}
      />
      {error && <p role="alert" className="text-detail text-destructive">{error}</p>}
      <div role="tabpanel" id={`settings-ai-panel-${tab}`} className="flex flex-col gap-6">
        {tab === 'assistant' && <Assistant t={t} save={save} />}
        {tab === 'agents' && <Agents lang={lang} t={t} />}
        {tab === 'tools' && <Tools t={t} save={save} />}
        {tab === 'context' && <Context lang={lang} t={t} />}
        {tab === 'voice' && <VoiceTab lang={lang} t={t} />}
        {tab === 'usage' && <Usage lang={lang} t={t} />}
      </div>
    </>
  );
}

type Save = (change: Partial<Omit<AiSettings, 'problem'>>) => Promise<void>;

function Level({ label, value, onChange, t }: { label: string; value: AiLevel; onChange: (level: AiLevel) => void; t: Messages }) {
  const names = { read: t.aiLevelRead, ask: t.aiLevelAskShort, apply: t.aiLevelApplyShort };
  const hints = { read: t.aiLevelReadHint, ask: t.aiLevelAskHint, apply: t.aiLevelApplyHint };
  return <SegmentedControl label={label} value={value} onValueChange={onChange} options={LEVELS.map((l) => ({ value: l, label: names[l], tooltip: hints[l] }))} />;
}

function Assistant({ t, save }: { t: Messages; save: Save }) {
  const s = t.settings;
  const settings = useAiSettings();
  const [keep, setKeep] = useSetting('aiKeepHistory');
  const [join, setJoin] = useSetting('aiJoinSelection');
  const [share, setShare] = useSetting('aiShareChats');
  const [nextSteps, setNextSteps] = useSetting('aiNextSteps');
  const [text, setText] = useState(settings.instructions);
  const [clearing, setClearing] = useState<'no' | 'ask' | 'done'>('no');
  useEffect(() => setText(settings.instructions), [settings.instructions]);
  const changed = text.trim() !== settings.instructions;

  return (
    <>
      <SettingGroup title={s.parts.behaviour}>
        <SettingRow title={s.instructions} hint={s.instructionsHint}>
          <textarea
            aria-label={s.instructions}
            rows={4}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={s.instructionsExample}
            className={cn('block w-full resize-y rounded-control border border-border bg-field px-2 py-1.5 text-dense text-foreground placeholder:text-muted-foreground', FOCUS_RING)}
          />
          <div className="mt-2 flex justify-end">
            <Button variant="primary" size="sm" disabled={!changed} onClick={() => void save({ instructions: text.trim() })}>{s.save}</Button>
          </div>
        </SettingRow>
        <SettingRow title={t.aiLevel} hint={s.levelHint} control={<Level label={t.aiLevel} value={settings.reportLevel} t={t} onChange={(reportLevel) => void save({ reportLevel })} />} />
        {!settings.packaged && <SettingRow title={t.aiModeAppBadge} hint={t.aiModeAppDesc} control={<Switch label={t.aiModeAppBadge} checked={settings.appMode} onChange={(appMode) => void save({ appMode })} />} />}
      </SettingGroup>
      <SettingGroup title={s.parts.messages}>
        <SettingRow title={s.join} hint={s.joinHint} control={<Switch label={s.join} checked={join === 'on'} onChange={(on) => setJoin(on ? 'on' : 'off')} />} />
        <SettingRow title={s.nextSteps} hint={s.nextStepsHint} control={<Switch label={s.nextSteps} checked={nextSteps === 'on'} onChange={(on) => setNextSteps(on ? 'on' : 'off')} />} />
        <SettingRow title={s.share} hint={s.shareHint} control={<Switch label={s.share} checked={share === 'on'} onChange={(on) => setShare(on ? 'on' : 'off')} />} />
      </SettingGroup>
      <SettingGroup title={s.parts.history}>
        <SettingRow title={s.keep} hint={s.keepHint} control={<Switch label={s.keep} checked={keep === 'on'} onChange={(on) => setKeep(on ? 'on' : 'off')} />} />
        <SettingRow
          title={s.clear}
          hint={clearing === 'done' ? s.cleared : s.clearHint}
          control={
            <Button
              variant={clearing === 'ask' ? 'destructive' : 'outline'}
              size="sm"
              disabled={clearing === 'done'}
              onBlur={() => clearing === 'ask' && setClearing('no')}
              onClick={() => {
                if (clearing === 'ask') {
                  clearHistory();
                  api.sweepChatFiles({ browser: browserId(), all: true }).catch(() => {});
                }
                setClearing(clearing === 'ask' ? 'done' : 'ask');
              }}
            >
              {clearing === 'ask' ? s.clearConfirm : s.clearButton}
            </Button>
          }
        />
      </SettingGroup>
    </>
  );
}

function Agents({ lang, t }: { lang: Lang; t: Messages }) {
  const [agents, setAgents] = useState<ChatProvider[] | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    let live = true;
    api.chatProviders(false).then((res) => live && setAgents(res.providers), (e) => live && setFailed(e.message));
    return () => { live = false; };
  }, []);
  if (failed) return <p role="alert" className="text-dense text-destructive">{failed}</p>;
  if (!agents) return <Spinner />;
  return <SettingGroup>{installedFirst(agents).map((agent) => <AgentRow key={agent.id} agent={agent} lang={lang} t={t} />)}</SettingGroup>;
}

function AgentRow({ agent, lang, t }: { agent: ChatProvider; lang: Lang; t: Messages }) {
  const s = t.settings;
  const [hidden, setHidden] = useSetting('aiHiddenAgents');
  const [stars, setStars] = useSetting('aiFavorites');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [testing, setTesting] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const usable = agent.available && !agent.hidden && !agent.terminalOnly;
  // The agent in use stays in the list of the chat
  const inUse = localStorage.getItem('birt-studio-ai-provider') === agent.id;
  const model = localStorage.getItem(`birt-studio-ai-model:${agent.id}`) || agent.defaultModel || '';
  const state = !agent.available ? s.notFound : agent.hidden ? `${t.aiHidden} : ${agent.hidden[lang]}` : agent.terminalOnly ? s.terminalOnly : note?.ok ? s.connected : s.installed;

  async function test() {
    setTesting(true);
    setNote(null);
    try {
      const res = await api.chatTest({ provider: agent.id, model: model || undefined, lang });
      setNote(res.ok
        ? { ok: true, text: t.aiTestOk.replace('{model}', agent.models.find((m) => m.id === model)?.label || model || agent.label).replace('{s}', ((res.ms || 0) / 1000).toFixed(1)) }
        : { ok: false, text: [res.error, res.setupHint?.[lang]].filter(Boolean).join('\n') });
    } catch (e: any) {
      setNote({ ok: false, text: e.message });
    } finally {
      setTesting(false);
    }
  }

  async function signIn() {
    try {
      const res = await openForAgent(agent.id);
      setNote({ ok: false, text: res.opened ? t.aiOpenedLogin : `${t.aiRunCommand}\n${res.command}` });
    } catch (e: any) {
      setNote({ ok: false, text: e.message });
    }
  }

  return (
    <SettingRow
      title={agent.label}
      icon={<AgentLogo id={agent.id} label={agent.label} />}
      hint={<><span className={cn(usable ? 'text-success' : 'text-warning')}>{state}</span>{agent.bin && <span className="block truncate font-mono" title={agent.bin}>{agent.bin}</span>}</>}
      control={
        usable && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="sm" disabled={testing || (Boolean(agent.sources) && !model)} title={s.testHint} onClick={() => void test()}>
              {testing ? <Spinner /> : <Wifi aria-hidden />}{t.aiTest}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void signIn()}><Terminal aria-hidden />{t.aiSignIn}</Button>
            {agent.models.length > 0 && (
              <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}><Star aria-hidden />{s.favorites}</Button>
            )}
            <Switch label={inUse ? s.inUse : s.show.replace('{agent}', agent.label)} checked={inUse || !hidden.includes(agent.id)} disabled={inUse} onChange={(on) => setHidden(setAgentShown(hidden, agent.id, on))} />
          </div>
        )
      }
    >
      {(note || open) && (
        <>
          {note && <p role="status" className={cn('whitespace-pre-wrap break-words text-detail', note.ok ? 'text-success' : 'text-warning')}>{note.text}</p>}
          {open && (
            <div className="flex flex-col gap-1.5">
              {agent.models.length > 8 && <Input type="search" aria-label={s.searchModels} placeholder={s.searchModels} value={query} onChange={(e) => setQuery(e.target.value)} />}
              <div className="max-h-48 overflow-y-auto">
                {filterModels(agent.models, { query }).map((m) => {
                  const on = stars.includes(favoriteKey(agent.id, m.id));
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setStars(toggleFavorite(stars, agent.id, m.id))}
                      className={cn('flex min-h-7 w-full cursor-pointer items-center gap-2 rounded-control px-2 text-left text-dense hover:bg-fill', FOCUS_RING)}
                    >
                      <Star aria-hidden className={cn('size-3.5 shrink-0 text-muted-foreground', on && 'fill-current text-warning')} />
                      <span className="min-w-0 flex-1 truncate">{m.label}</span>
                      {m.group && <span className="shrink-0 text-detail text-muted-foreground">{m.group}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </SettingRow>
  );
}

function Tools({ t, save }: { t: Messages; save: Save }) {
  const s = t.settings;
  const settings = useAiSettings();
  const [command, setCommand] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    api.chatProviders(false).then((res) => setCommand(res.mcpCommand)).catch(() => {});
  }, []);
  return (
    <SettingGroup>
      <SettingRow title="BIRT Studio" hint={s.ownTools} control={<span className="flex items-center gap-1 text-dense text-success"><Check aria-hidden className="size-3.5" />{s.active}</span>} />
      <SettingRow
        title={s.outside}
        hint={s.outsideHint}
        control={
          <Button variant="outline" size="sm" disabled={!command} onClick={() => navigator.clipboard.writeText(command).then(() => setCopied(true))}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? s.copied : s.copy}
          </Button>
        }
      />
      <SettingRow title={t.aiExternal} hint={s.externalHint} control={<Level label={t.aiExternal} value={settings.externalLevel} t={t} onChange={(externalLevel) => void save({ externalLevel })} />} />
    </SettingGroup>
  );
}

function Usage({ lang, t }: { lang: Lang; t: Messages }) {
  const s = t.settings;
  const [rows, setRows] = useState<UsageRow[] | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    api.aiUsage().then((res) => setRows(res.agents), (e) => setFailed(e.message));
  }, []);
  if (failed) return <p role="alert" className="text-dense text-destructive">{failed}</p>;
  const number = (n: number) => n.toLocaleString(lang);
  return (
    <>
      <QuotaList lang={lang} t={t} />
      <section className="flex flex-col gap-2.5">
        <SettingHeading hint={s.usageNote}>{s.usageHere}</SettingHeading>
        {!rows ? <Spinner /> : rows.length === 0 ? (
          <p className="py-6 text-center text-dense text-muted-foreground">{s.usageNone}</p>
        ) : (
          <div className={GROUP_CARD}>
            <table className="w-full text-left text-dense">
              <thead className="text-detail text-muted-foreground">
                <tr className="[&>th]:border-b [&>th]:border-border [&>th]:px-4 [&>th]:py-2 [&>th]:font-medium">
                  <th>{s.usageDays}</th><th className="text-right">{s.usageMessages}</th><th className="text-right">{s.usageChanges}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="[&>td]:border-b [&>td]:border-border-soft [&>td]:px-4 [&>td]:py-2 last:[&>td]:border-b-0">
                    <td>{r.label}</td><td className="text-right tabular-nums">{number(r.messages)}</td><td className="text-right tabular-nums">{number(r.changes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
