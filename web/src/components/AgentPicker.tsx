import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Star } from 'lucide-react';
import { filterModels, groupModels, splitFavorites, toggleFavorite, visibleAgents } from '../lib/ai-models';
import { cn, FOCUS_RING } from '../lib/cn';
import { useSetting } from '../lib/settings';
import type { ChatModelOption, ChatProvider, ChatSource } from '../types';
import type { Lang, Messages } from '../i18n';
import { SegmentedControl } from './ui/segmented-control';

const SOURCES: ChatSource[] = ['go', 'free', 'api'];
/** Above this many models, a search field is shown */
const SEARCH_FROM = 8;

export interface PickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agents: ChatProvider[];
  agent: ChatProvider | null;
  onAgent: (id: string) => void;
  source: ChatSource;
  onSource: (source: ChatSource) => void;
  model: string;
  onModel: (id: string) => void;
  efforts: string[];
  effort: string;
  onEffort: (effort: string) => void;
  /** Developer mode works with some agents only */
  appMode: boolean;
  lang: Lang;
  t: Messages;
}

const AgentMark = ({ label }: { label: string }) => (
  <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-md border border-border bg-fill text-[10px] font-semibold text-foreground">
    {/* Two letters: Claude, Codex and Copilot share the first one */}
    {label.replace(/^(OpenAI|GitHub) /, '').replace('Codex', 'Cx').slice(0, 2)}
  </span>
);

/** One button for the agent, then its models only, then the effort. It stays open while choosing. */
export function AgentPicker({ open, onOpenChange, agents, agent, onAgent, source, onSource, model, onModel, efforts, effort, onEffort, appMode, lang, t }: PickerProps) {
  const [hiddenAgents] = useSetting('aiHiddenAgents');
  const [stars, setStars] = useSetting('aiFavorites');
  const [query, setQuery] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => setQuery(''), [agent?.id, source, open]);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onOpenChange(false);
      button.current?.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  /** Up and down inside a list */
  function onArrows(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])')];
    const now = items.indexOf(document.activeElement as HTMLElement);
    if (!items.length) return;
    e.preventDefault();
    items[(now + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  }

  const effortName = (id: string) => (id ? ((t.aiEfforts as Record<string, string>)[id] ?? id) : t.aiEffortDefault);
  const all = filterModels(agent?.models ?? [], { source: agent?.sources && source });
  const modelLabel = all.find((m) => m.id === model)?.label || model || t.aiModelDefault;
  const found = filterModels(all, { query });
  const { favorites, others } = splitFavorites(found, agent?.id ?? '', stars);
  const { ungrouped, groups } = groupModels(others);
  const searchable = all.length > SEARCH_FROM || all.length === 0;
  const typed = query.trim();
  const level = efforts.indexOf(effort);

  const row = (m: Pick<ChatModelOption, 'id' | 'label'>, star = true) => {
    const starred = favorites.some((f) => f.id === m.id);
    return (
      <div key={m.id} className="group relative">
        <button
          type="button"
          role="radio"
          aria-checked={m.id === model}
          title={m.label}
          onClick={() => onModel(m.id)}
          className={cn('flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-control py-1 pl-2 pr-7 text-left hover:bg-fill', m.id === model && 'font-medium', FOCUS_RING, 'focus-visible:-outline-offset-2')}
        >
          <span className="min-w-0 flex-1 truncate">{m.label}</span>
          {m.id === model && <Check aria-hidden className="size-3.5 shrink-0 text-link" />}
        </button>
        {star && searchable && (
          <button
            type="button"
            aria-pressed={starred}
            aria-label={`${t.aiFavorite} : ${m.label}`}
            title={t.aiFavorite}
            onClick={() => agent && setStars(toggleFavorite(stars, agent.id, m.id))}
            className={cn('absolute right-1 top-1 grid size-6 cursor-pointer place-items-center rounded-control text-muted-foreground hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100', !starred && 'opacity-0', FOCUS_RING)}
          >
            <Star aria-hidden className={cn('size-3.5', starred && 'fill-current text-warning')} />
          </button>
        )}
      </div>
    );
  };
  const heading = (text: ReactNode) => <div className="px-2 pb-0.5 pt-1.5 text-detail text-muted-foreground">{text}</div>;

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        title={`${t.aiAgent} : ${agent?.label ?? ''} · ${t.aiModel} : ${modelLabel}${efforts.length ? ` · ${t.aiEffort} : ${effortName(effort)}` : ''}`}
        onClick={() => onOpenChange(!open)}
        className={cn('flex h-7 min-w-0 cursor-pointer items-center gap-1.5 rounded-control px-1.5 text-dense text-muted-foreground hover:bg-fill aria-expanded:bg-fill', FOCUS_RING)}
      >
        <AgentMark label={agent?.label ?? '?'} />
        <span className="hidden min-w-0 truncate font-medium text-foreground @[16rem]:inline">{model ? modelLabel : agent?.label}</span>
        {efforts.length > 0 && <span className="hidden shrink-0 @[20rem]:inline">{effortName(effort)}</span>}
        <ChevronDown aria-hidden className="size-3 shrink-0" />
      </button>

      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label={[t.aiAgent, t.aiModel, t.aiEffort].join(', ')}
          className="absolute inset-x-0 bottom-full z-20 mb-1.5 overflow-hidden rounded-card border border-border bg-raised text-dense text-foreground shadow-float"
        >
          <div className="flex h-60">
            <div role="radiogroup" aria-label={t.aiAgent} onKeyDown={onArrows} className="w-11 shrink-0 space-y-0.5 overflow-y-auto border-r border-border-soft p-1.5 @[20rem]:w-36">
              {visibleAgents(agents, hiddenAgents, agent?.id)
                .filter((p) => p.available)
                .map((p) => {
                  const off = Boolean(p.hidden) || (appMode && !p.appMode);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={p.id === agent?.id}
                      aria-label={p.label}
                      title={p.hidden ? `${p.label}. ${t.aiHidden} : ${p.hidden[lang]}` : p.label}
                      disabled={off}
                      onClick={() => onAgent(p.id)}
                      className={cn(
                        'flex h-8 w-full cursor-pointer items-center justify-center gap-2 rounded-control px-1.5 font-medium text-muted-foreground hover:bg-fill disabled:cursor-default disabled:opacity-40 aria-checked:bg-selected aria-checked:text-foreground @[20rem]:justify-start',
                        FOCUS_RING,
                        'focus-visible:-outline-offset-2',
                      )}
                    >
                      <AgentMark label={p.label} />
                      <span className="hidden min-w-0 truncate @[20rem]:inline">{p.label}</span>
                    </button>
                  );
                })}
            </div>

            <div className="flex min-w-0 flex-1 flex-col p-1.5">
              {agent?.sources && (
                <SegmentedControl
                  label={t.aiSource}
                  value={source}
                  onValueChange={onSource}
                  options={SOURCES.map((s) => ({ value: s, label: t.aiSourceShort[s], tooltip: `${{ go: t.aiSourceGo, free: t.aiSourceFree, api: t.aiSourceApi }[s]} · ${agent.sources![s].count}` }))}
                  className="mb-1.5 self-start"
                />
              )}
              {searchable && (
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.aiFindModel}
                  aria-label={t.aiFindModel}
                  className={cn('mb-1 h-7 w-full shrink-0 rounded-control border border-border bg-field px-2 text-dense placeholder:text-muted-foreground', FOCUS_RING)}
                />
              )}
              <div role="radiogroup" aria-label={t.aiModel} onKeyDown={onArrows} className="min-h-0 flex-1 overflow-y-auto">
                {!searchable && heading(t.aiModelsOf.replace('{agent}', agent?.label ?? ''))}
                {/* Never let OpenCode choose by itself: it could pick a billed model */}
                {!agent?.sources && !typed && row({ id: '', label: t.aiModelDefault }, false)}
                {/* A model typed by hand stays in sight */}
                {model && !typed && !all.some((m) => m.id === model) && row({ id: model, label: model }, false)}
                {favorites.length > 0 && heading(t.aiFavorites)}
                {favorites.map((m) => row(m))}
                {favorites.length > 0 && ungrouped.length > 0 && heading(t.aiAllModels)}
                {ungrouped.map((m) => row(m))}
                {groups.map(([name, models]) => (
                  <div key={name}>
                    {heading(name)}
                    {models.map((m) => row(m))}
                  </div>
                ))}
                {typed && found.length === 0 && (
                  <button type="button" onClick={() => onModel(typed)} className={cn('w-full cursor-pointer rounded-control px-2 py-1.5 text-left hover:bg-fill', FOCUS_RING)}>
                    {t.aiUseModel.replace('{model}', typed)}
                  </button>
                )}
              </div>
            </div>
          </div>

          {efforts.length > 0 && (
            <div className="border-t border-border px-3 pb-2.5 pt-2">
              <div className="mb-1.5 flex items-center gap-1.5">
                {t.aiEffort}
                <span className="font-medium" aria-live="polite">{effortName(effort)}</span>
                <button
                  type="button"
                  aria-pressed={!effort}
                  onClick={() => onEffort('')}
                  className={cn('ml-auto h-6 cursor-pointer rounded-full border border-border px-2.5 text-detail aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground', FOCUS_RING)}
                >
                  {t.aiEffortDefault}
                </button>
              </div>
              <div role="group" aria-label={t.aiEffort} className="flex gap-1">
                {efforts.map((id, i) => (
                  <button key={id} type="button" aria-label={effortName(id)} title={effortName(id)} aria-pressed={i === level} onClick={() => onEffort(id)} className={cn('flex h-6 flex-1 cursor-pointer items-center rounded', FOCUS_RING)}>
                    <span className={cn('h-2 w-full rounded-full border', i <= level ? 'border-transparent bg-primary' : 'border-border bg-fill')} />
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-detail text-muted-foreground">
                <span>{t.aiFaster}</span>
                <span>{t.aiDeeper}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
