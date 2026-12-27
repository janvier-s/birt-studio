import { useEffect, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { useSetting } from '../../lib/settings';
import { useAiSettings } from '../../lib/ai-settings';
import { FOCUS_RING, cn } from '../../lib/cn';
import type { AiContext } from '../../types';
import { IconButton } from '../ui/icon-button';
import { SegmentedControl } from '../ui/segmented-control';
import { Spinner } from '../ui/spinner';
import { GROUP_CARD } from './SettingRow';

type Mode = 'report' | 'help' | 'app';
type PartName = keyof Messages['settings']['context']['parts'] | 'files';

/** What the AI receives with a message, part by part */
export function Context({ lang, t }: { lang: Lang; t: Messages }) {
  const s = t.settings.context;
  const [eclipseTerms] = useSetting('eclipseTerms');
  const [nextSteps] = useSetting('aiNextSteps');
  const { appMode } = useAiSettings();
  const [mode, setMode] = useState<Mode>('report');
  const [asked, setAsked] = useState(0);
  const [context, setContext] = useState<AiContext | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    let live = true;
    setFailed('');
    api.aiContext(mode, lang, eclipseTerms, nextSteps).then((res) => live && setContext(res), (e) => live && setFailed(e.message));
    return () => { live = false; };
  }, [mode, lang, eclipseTerms, nextSteps, asked]);

  // About four characters each: enough to compare the parts
  const size = (chars: number) => s.size(Math.round(chars / 4).toLocaleString(lang));
  const text = (id: PartName) => context?.parts.find((part) => part.id === id)?.text ?? '';
  const total = context ? context.parts.reduce((sum, part) => sum + (part.text || '').length, context.toolsSize) : 0;
  const shown: PartName[] = ['rules', ...(mode === 'help' ? (['guides'] as const) : []), 'wishes', ...(mode === 'app' ? [] : (['report'] as const)), 'others', 'history', ...(mode === 'app' ? [] : (['files'] as const)), 'request', 'tools'];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-48 flex-1 text-dense text-muted-foreground">{s.intro}</p>
        <SegmentedControl
          label={t.settings.aiTabs.context}
          value={mode}
          onValueChange={setMode}
          options={[{ value: 'report', label: t.aiModeReport }, { value: 'help', label: t.aiModeHelp }, ...(appMode ? [{ value: 'app' as const, label: t.aiModeApp }] : [])]}
        />
        <IconButton label={s.refresh} onClick={() => setAsked(asked + 1)}><RefreshCw aria-hidden /></IconButton>
      </div>
      {failed && <p role="alert" className="text-dense text-destructive">{failed}</p>}
      {!context && !failed && <Spinner />}
      {context && <div className={GROUP_CARD}>{shown.map((id) => {
        const [title, hint] = id === 'files' ? t.files.context : s.parts[id];
        const sent = id === 'others' || id === 'history' || id === 'files' || id === 'request';
        const chars = id === 'tools' ? context.toolsSize : text(id).length;
        return (
          <details key={id} data-setting={title} className="group">
            <summary className={cn('flex cursor-pointer list-none items-center gap-2 rounded-card px-4 py-3', FOCUS_RING, 'focus-visible:-outline-offset-2')}>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              <span className="min-w-0 flex-1">
                <span className="block text-dense font-medium text-foreground">{title}</span>
                <span className="block text-detail text-muted-foreground">{hint}</span>
              </span>
              {!sent && chars > 0 && <span className="shrink-0 text-detail text-muted-foreground">{size(chars)}</span>}
            </summary>
            {id === 'tools' && context.tools.length > 0 ? (
              <ul className="max-h-80 select-text overflow-y-auto border-t border-border px-4 py-2">
                {context.tools.map((tool) => (
                  <li key={tool.name} className="py-1 text-detail text-muted-foreground"><code className="font-mono text-foreground">{tool.name}</code> {tool.description}</li>
                ))}
              </ul>
            ) : (
              <pre tabIndex={0} className="max-h-80 select-text overflow-y-auto whitespace-pre-wrap border-t border-border px-4 py-3 font-mono text-detail leading-relaxed [overflow-wrap:anywhere]">
                {sent ? hint : id === 'tools' ? s.toolsNone : text(id) || s.empty}
              </pre>
            )}
          </details>
        );
      })}</div>}
      {context && <p className="text-dense text-foreground">{s.total} : {size(total)}</p>}
      <p className="text-detail text-muted-foreground">{s.note}</p>
    </>
  );
}
