import { Button } from '../ui/button';
import { cn, FOCUS_RING } from '../../lib/cn';
import { Building2, ClipboardCheck, CircleHelp, Lightbulb, Pencil, Search, ShieldOff, Sparkles, Wrench } from 'lucide-react';
import type { Lang, Messages } from '../../i18n';
import { axelorText } from '../../lib/axelor-mode';
import { COMMANDS, type ChatMode } from '../../lib/slash-commands';
import { Mascot } from '../Mascot';

interface Props {
  mode: ChatMode;
  t: Messages;
  lang: Lang;
  sharing: boolean;
  tabCount: number;
  axelor: boolean;
  hasRefs: boolean;
  canSend: boolean;
  send: (text: string) => void;
  showAbilities: () => void;
  showIdeas: () => void;
  modeQuickPrompts: readonly string[];
}

export function ChatWelcome({ mode, t, lang, sharing, tabCount, axelor, hasRefs, canSend, send, showAbilities, showIdeas, modeQuickPrompts }: Props) {
  const welcome = mode === 'help' ? t.aiWelcomeHelp : t.aiWelcome;
  const { audit } = axelorText(lang);
  return (
    <div className="flex min-h-full flex-col justify-center gap-3">
      <div className="space-y-1.5 text-center">
        <Mascot className="mx-auto mb-3 w-[90px] [@media(max-height:700px)]:w-16" />
        <h2 className="text-balance text-2xl font-semibold leading-tight tracking-tight text-foreground">
          {welcome.start}{' '}
          <span className="bg-gradient-to-r from-foreground via-link to-link bg-clip-text text-transparent">{welcome.accent}</span>
        </h2>
        <p className="mx-auto max-w-80 text-balance text-dense text-muted-foreground">{mode === 'app' ? t.aiAppIntroDesc : mode === 'help' ? t.aiWelcomeHelpHint : t.aiWelcomeHint}</p>
        {mode !== 'app' && sharing && tabCount > 1 && (
          <p className="mx-auto max-w-80 text-balance text-dense text-muted-foreground">{t.aiTabsTalk}</p>
        )}
      </div>
      {mode === 'help' && (
        <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-kind-text/25 bg-kind-text/10 px-2.5 py-1 text-detail font-medium text-kind-text">
          <ShieldOff aria-hidden className="size-3.5 shrink-0" />
          <span>{t.aiWelcomeHelpBadge}</span>
        </div>
      )}
      {mode !== 'app' && (
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" size="sm" className="rounded-full px-3" onClick={showAbilities}>
            <Sparkles aria-hidden className="text-link" />
            {t.aiAbilities.button}
          </Button>
          <Button variant="outline" size="sm" className="rounded-full px-3" onClick={showIdeas}>
            <Lightbulb aria-hidden className="text-link" />
            {t.aiAbilities.ideas.button}
          </Button>
        </div>
      )}
      {mode !== 'app' ? (
        <div className="space-y-2.5" data-tour="ai-welcome">
          <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border bg-surface/60">
            {(mode === 'report'
              ? ([
                  ['explain', hasRefs ? t.aiWelcomeCards.explainThisTitle : t.aiWelcomeCards.explainTitle, t.aiWelcomeCards.explainHint, Search, () => send(`/${COMMANDS.find((c) => c.id === 'explain')![lang]}`), t.aiRequests.explain],
                  ['rename', t.aiWelcomeCards.bulkTitle, t.aiWelcomeCards.bulkHint, Pencil, () => send(`/${COMMANDS.find((c) => c.id === 'rename')![lang]}`), t.aiRequests.rename],
                  ['fix', t.aiWelcomeCards.fixTitle, t.aiWelcomeCards.fixHint, Wrench, () => send(`/${COMMANDS.find((c) => c.id === 'fix')![lang]}`), t.aiRequests.fix],
                ] as const)
              : ([
                  ['explain', hasRefs ? t.aiWelcomeCards.helpExplainThisTitle : t.aiWelcomeCards.helpExplainTitle, t.aiWelcomeCards.helpExplainHint, Search, () => send(`/${COMMANDS.find((c) => c.id === 'explain')![lang]}`), t.aiRequests.explain],
                  axelor
                    ? ['axelor', t.aiWelcomeCards.helpAxelorTitle, t.aiWelcomeCards.helpAxelorHint, Building2, () => send(`/${COMMANDS.find((c) => c.id === 'axelor')![lang]}`), t.aiRequests.axelor] as const
                    : ['audit', audit.title, audit.hint, ClipboardCheck, () => send(audit.request), audit.request] as const,
                  ['how', t.aiWelcomeCards.helpHowTitle, t.aiWelcomeCards.helpHowHint, CircleHelp, () => send(t.aiHelpQuick4), t.aiHelpQuick4],
                ] as const)
            ).map(([id, label, hint, Icon, run, tooltip]) => (
              <button
                key={id}
                type="button"
                title={tooltip}
                onClick={run}
                disabled={!canSend}
                className={cn(
                  'flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left hover:bg-fill disabled:cursor-default disabled:opacity-50',
                  FOCUS_RING,
                  'focus-visible:-outline-offset-2',
                )}
              >
                <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', mode === 'help' ? 'text-kind-text' : 'text-link')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-dense font-medium text-foreground">{label}</span>
                  <span className="mt-0.5 block text-detail leading-snug text-muted-foreground">{hint}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {(mode === 'report'
              ? ([
                  ['total', t.aiWelcomeCards.chipTotal, () => send(`/${COMMANDS.find((c) => c.id === 'total')![lang]}`), t.aiRequests.total],
                  ['formats', t.aiWelcomeCards.chipFormats, () => send(`/${COMMANDS.find((c) => c.id === 'formats')![lang]}`), t.aiRequests.formats],
                  axelor
                    ? ['axelor', t.aiWelcomeCards.chipAxelor, () => send(`/${COMMANDS.find((c) => c.id === 'axelor')![lang]}`), t.aiRequests.axelor] as const
                    : ['audit', audit.chip, () => send(audit.request), audit.request] as const,
                ] as const)
              : ([
                  ['check', t.aiWelcomeCards.helpChipCheck, () => send(`/${COMMANDS.find((c) => c.id === 'check')![lang]}`), t.aiRequests.check],
                  ['data', t.aiWelcomeCards.helpChipData, () => send(t.aiHelpQuick2), t.aiHelpQuick2],
                ] as const)
            ).map(([id, label, run, tooltip]) => (
              <button
                key={id}
                type="button"
                title={tooltip}
                onClick={run}
                disabled={!canSend}
                className={cn(
                  'cursor-pointer rounded-full border border-border bg-background px-2.5 py-1 text-detail font-medium text-foreground hover:bg-fill disabled:cursor-default disabled:opacity-50',
                  FOCUS_RING,
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border">
          {modeQuickPrompts.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => send(q)}
              disabled={!canSend}
              className={cn(
                'block w-full cursor-pointer px-3 py-2 text-left text-dense text-foreground hover:bg-fill disabled:cursor-default disabled:opacity-50',
                FOCUS_RING,
                'focus-visible:-outline-offset-2',
              )}
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
