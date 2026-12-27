import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Copy, ExternalLink, HardDrive, Waypoints, Info, Keyboard, LayoutTemplate, Palette, Plus, ScrollText, Settings, Sparkles, Type, X } from 'lucide-react';
import { api } from '../../api';
import { getMessages, type Lang, type Messages } from '../../i18n';
import { aboutText, APP_VERSION, commitLabel, LICENSE_ID, LICENSE_TEXT, NOTICE_TEXT, sourceUrl } from '../../lib/about';
import { cn, FOCUS_RING } from '../../lib/cn';
import { reportFolders, resetSettings, useSetting } from '../../lib/settings';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/field';
import { IconButton } from '../ui/icon-button';
import { SegmentedControl } from '../ui/segmented-control';
import { keysText } from '../../lib/keys';
import { shortcutList } from '../../lib/shortcuts';
import { themeNames } from '../../lib/themes';
import { SHOWN_ROWS, type LookTab } from '../../lib/settings-rows';
import { AiSection, type AiTab } from './AiSection';
import { LookSection } from './LookSection';
import { AxelorRow, Journal, Shortcuts, Storage } from './Pages';
import { NotifyRow, SettingsFileRow } from './Extras';
import { extraText } from '../../lib/extra-text';
import { axelorText } from '../../lib/axelor-mode';
import { SettingRow, Switch } from './SettingRow';
import { TemplatesPage } from '../Templates';
import { ToursPage } from '../TourGuide';
import { BirtieIcon } from '../BirtieIcon';
import { TOUR_IDS, type TourId } from '../../lib/tours';
import { Versions } from './Versions';
import { LoadingState } from '../ui/empty';

// Loaded when they are opened: they hold drawings
const FontsPage = lazy(() => import('./FontsPage'));

export type SettingsPage = 'general' | 'look' | 'ai' | 'templates' | 'fonts' | 'tours' | 'shortcuts' | 'versions' | 'storage' | 'journal' | 'about';
/** Where the window opens. `find`: the title of the setting to show. */
export type SettingsPlace = { page: SettingsPage; tab?: LookTab | AiTab; find?: string };
const PAGES = [['general', Settings], ['look', Palette], ['ai', Sparkles], ['templates', LayoutTemplate], ['fonts', Type], ['tours', BirtieIcon], ['shortcuts', Keyboard], ['versions', Waypoints], ['storage', HardDrive], ['journal', ScrollText], ['about', Info]] as const;

interface Props {
  place: SettingsPlace;
  onPlace: (place: SettingsPlace) => void;
  onClose: () => void;
  defaultDir: string;
  birtVersion?: string;
  /** The open report */
  reportName?: string;
  onNewBirt: (template: string) => void;
  onTour: (tour: TourId, from?: number) => void;
  /** The tour about Axelor is one of the tours, not an optional one */
  axelorTour: boolean;
  t: Messages;
}

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'");

/** Every setting with its place, for the search */
function settingIndex(t: Messages, lang: Lang): { title: string; hint: string; place: SettingsPlace }[] {
  const s = t.settings;
  const at = (place: SettingsPlace, ...rows: [string, string][]) => rows.map(([title, hint]) => ({ title, hint, place: { ...place, find: title } }));
  return [
    ...at({ page: 'general' }, [s.lang, s.langHint]),
    ...(lang === 'fr' ? at({ page: 'general' }, [s.eclipseTerms, s.eclipseTermsHint]) : []),
    ...at({ page: 'general' }, [s.startup, s.startupHint], [s.folders, s.foldersHint], [s.preview, s.previewHint], [axelorText(lang).title, axelorText(lang).hint], [t.terminal.title, t.terminal.hint], [extraText().settings.notify, extraText().settings.notifyHint], [extraText().settings.file, extraText().settings.fileHint], [s.reset, s.resetHint]),
    ...at({ page: 'look', tab: 'app' }, [s.theme, `${s.themeHint} ${[...themeNames('light'), ...themeNames('dark')].join(' ')}`], [t.lookColors.title, `${t.lookColors.hint} ${Object.values(t.lookColors.names).join(' ')}`], [t.lookColors.birtie.title, t.lookColors.birtie.hint]),
    ...SHOWN_ROWS.flatMap((row) => at({ page: 'look', tab: row.tab }, [t.settingRows[row.name].title, t.settingRows[row.name].hint])),
    ...at({ page: 'ai', tab: 'assistant' }, [s.instructions, s.instructionsHint], [t.aiLevel, s.levelHint], [s.join, s.joinHint], [s.share, s.shareHint], [s.keep, s.keepHint], [s.clear, s.clearHint], [t.aiModeAppBadge, t.aiModeAppDesc]),
    ...at({ page: 'ai', tab: 'agents' }, [s.aiTabs.agents, s.favorites]),
    ...at({ page: 'ai', tab: 'tools' }, [s.outside, s.outsideHint], [t.aiExternal, s.externalHint]),
    ...at({ page: 'ai', tab: 'context' }, [s.aiTabs.context, s.context.intro], ...Object.values(s.context.parts).map(([title, hint]) => [title, hint] as [string, string])),
    ...at({ page: 'ai', tab: 'voice' }, [t.voice.settings.model, `${t.voice.settings.intro} ${t.voice.settings.modelHint}`], [t.voice.settings.language, t.voice.settings.languageHint]),
    ...at({ page: 'ai', tab: 'usage' }, [s.quota, s.quotaNote], [s.aiTabs.usage, s.usageNote]),
    ...at({ page: 'templates' }, [s.templates, `${t.templates.intro} ${t.templates.saveOpen} ${Object.values(t.templates.ours).map((one) => one.name).join(' ')}`]),
    ...at({ page: 'fonts' }, [s.fonts, `${t.fontsPage.intro} ${t.fontsPage.toDownload} ${t.fontsPage.server}`]),
    ...at({ page: 'tours' }, ...TOUR_IDS.map((id): [string, string] => [t.tour.list[id].title, `${s.tours} ${t.tour.list[id].about}`])),
    ...at({ page: 'shortcuts' }, [s.shortcuts, ''], ...shortcutList(t).map((r): [string, string] => [r.label, keysText(r.keys)])),
    ...at({ page: 'versions' }, ...(['auto', 'days', 'content', 'space', 'all'] as const).map((row): [string, string] => [t.versions.page[row], t.versions.page[`${row}Hint`]])),
    ...at({ page: 'storage' }, [t.storage.browser, t.storage.browserHint], ...Object.values(t.storage.items)),
    ...at({ page: 'journal' }, [s.journal, t.journal.intro]),
    ...at({ page: 'about' }, [s.source, s.sourceHint], [s.licence, LICENSE_ID], [s.credits, '']),
  ];
}

export function SettingsDialog({ place, onPlace, onClose, defaultDir, birtVersion, reportName, onNewBirt, onTour, axelorTour, t }: Props) {
  const s = t.settings;
  const { page } = place;
  const [lang] = useSetting('lang');
  const [query, setQuery] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = words.length ? settingIndex(t, lang).filter((x) => words.every((w) => plain(`${x.title} ${x.hint}`).includes(w))) : [];

  useEffect(() => {
    if (!place.find) return;
    const row = [...body.current!.querySelectorAll<HTMLElement>('[data-setting]')].find((el) => el.dataset.setting === place.find);
    // A heading goes to the top, with its rows below it
    row?.scrollIntoView({ block: row.tagName === 'H3' ? 'start' : 'center' });
    row?.animate([{ outline: '2px solid var(--ring)' }, { outline: '2px solid transparent' }], 1800);
  }, [place]);

  return (
    <Dialog title={s.title} closeLabel={t.closeDialog} onClose={onClose} className="h-[760px] max-w-[960px] [&>div]:flex [&>div]:flex-col [&>div]:overflow-hidden [&>div]:p-0 sm:[&>div]:flex-row">
      <nav aria-label={s.title} className="flex shrink-0 flex-wrap gap-1 border-b border-border p-2 sm:w-[210px] sm:flex-col sm:flex-nowrap sm:border-b-0 sm:border-r">
        <Input type="search" aria-label={s.search} placeholder={s.search} value={query} onChange={(e) => setQuery(e.target.value)} className="mb-1 shrink-0" />
        {PAGES.map(([id, Icon]) => (
          <button
            key={id}
            type="button"
            aria-current={!words.length && page === id ? 'page' : undefined}
            onClick={() => {
              setQuery('');
              onPlace({ page: id });
            }}
            className={cn('flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-control px-2.5 text-left text-dense font-medium', !words.length && page === id ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-fill', FOCUS_RING)}
          >
            <Icon aria-hidden className="size-4" />{s[id]}
          </button>
        ))}
      </nav>
      <div ref={body} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
        {words.length > 0 ? (
          <>
            {found.length === 0 && <p role="status" className="py-6 text-center text-dense text-muted-foreground">{s.searchNone}</p>}
            {found.map((x) => (
              <button
                key={`${x.place.page}/${x.place.tab}/${x.title}`}
                type="button"
                onClick={() => {
                  setQuery('');
                  onPlace(x.place);
                }}
                className={cn('cursor-pointer rounded-card border border-border bg-background px-3 py-2 text-left hover:bg-fill', FOCUS_RING)}
              >
                <span className="block text-dense font-medium text-foreground">{x.title}</span>
                <span className="block text-detail text-muted-foreground">
                  {[s[x.place.page], x.place.page === 'look' && s.lookTabs[x.place.tab as LookTab], x.place.page === 'ai' && s.aiTabs[x.place.tab as AiTab]].filter(Boolean).join(' › ')}
                </span>
              </button>
            ))}
          </>
        ) : (
          <>
            {page === 'general' && <General lang={lang} defaultDir={defaultDir} t={t} />}
            {page === 'look' && <LookSection tab={(place.tab as LookTab) ?? 'app'} onTab={(tab) => onPlace({ page, tab })} t={t} />}
            {page === 'ai' && <AiSection tab={(place.tab as AiTab) ?? 'assistant'} onTab={(tab) => onPlace({ page, tab })} lang={lang} t={t} />}
            <Suspense fallback={<LoadingState label={s[page]} />}>
              {page === 'templates' && <TemplatesPage reportName={reportName} onNewBirt={onNewBirt} t={t} />}
              {page === 'fonts' && <FontsPage lang={lang} t={t} />}
            </Suspense>
            {page === 'tours' && <ToursPage onStart={onTour} axelor={axelorTour} t={t} />}
            {page === 'shortcuts' && <Shortcuts t={t} />}
            {page === 'versions' && <Versions lang={lang} t={t} />}
            {page === 'storage' && <Storage lang={lang} t={t} />}
            {page === 'journal' && <Journal lang={lang} t={t} />}
            {page === 'about' && <About birtVersion={birtVersion} t={t} />}
          </>
        )}
      </div>
    </Dialog>
  );
}

function TerminalRow({ t }: { t: Messages }) {
  const [state, setState] = useState<{ on: boolean; installed: boolean } | null>(null);
  const [failed, setFailed] = useState('');
  const show = (asked: Promise<{ on: boolean; installed: boolean }>) => asked.then((next) => { setState(next); setFailed(''); }, (e) => setFailed(e.message));
  useEffect(() => void show(api.terminal()), []);
  return (
    <SettingRow title={t.terminal.title} hint={t.terminal.hint} control={<Switch label={t.terminal.title} checked={state?.on ?? false} disabled={!state} onChange={(on) => void show(api.saveTerminal(on))} />}>
      {(failed || state?.installed === false) && <p role="alert" className="text-dense text-destructive">{failed || t.terminal.missing}</p>}
    </SettingRow>
  );
}

function General({ lang, defaultDir, t }: { lang: Lang; defaultDir: string; t: Messages }) {
  const s = t.settings;
  const [, setLang] = useSetting('lang');
  const [eclipseTerms, setEclipseTerms] = useSetting('eclipseTerms');
  const [startup, setStartup] = useSetting('startup');
  const [preview, setPreview] = useSetting('dataPreviewMode');
  const [resetting, setResetting] = useState(false);
  return (
    <>
      <SettingRow title={s.lang} hint={s.langHint} control={<SegmentedControl label={s.lang} value={lang} onValueChange={setLang} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />} />
      {lang === 'fr' && (
        <SettingRow
          title={s.eclipseTerms}
          hint={s.eclipseTermsHint}
          control={<Switch label={s.eclipseTerms} checked={eclipseTerms === 'on'} onChange={(on) => setEclipseTerms(on ? 'on' : 'off')} />}
        />
      )}
      <SettingRow title={s.startup} hint={s.startupHint} control={<SegmentedControl label={s.startup} value={startup} onValueChange={setStartup} options={[{ value: 'last', label: s.startupLast }, { value: 'dialog', label: s.startupDialog }, { value: 'empty', label: s.startupEmpty }]} />} />
      <Folders defaultDir={defaultDir} t={t} />
      <SettingRow
        title={s.preview}
        hint={s.previewHint}
        control={<SegmentedControl label={s.preview} value={preview} onValueChange={setPreview} options={[{ value: 'auto', label: t.previewModeAuto }, { value: 'live', label: t.previewModeLive }, { value: 'mock', label: t.previewModeMock }]} />}
      />
      <AxelorRow lang={lang} />
      <TerminalRow t={t} />
      <NotifyRow />
      <SettingsFileRow />
      <SettingRow
        title={s.reset}
        hint={s.resetHint}
        control={
          <Button
            variant={resetting ? 'destructive' : 'outline'}
            size="sm"
            onBlur={() => setResetting(false)}
            onClick={() => {
              if (resetting) resetSettings();
              setResetting(!resetting);
            }}
          >
            {resetting ? s.resetConfirm : s.resetButton}
          </Button>
        }
      />
    </>
  );
}

function Folders({ defaultDir, t }: { defaultDir: string; t: Messages }) {
  const s = t.settings;
  const [saved, setSaved] = useSetting('folders');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const folders = reportFolders(saved, defaultDir);

  async function add() {
    const dir = typed.trim().replace(/^['"]|['"]$/g, '');
    if (!dir) return;
    try {
      // A missing folder gives an empty list, not an error
      if (!(await api.listFiles(dir)).files.length) return setError(s.folderEmpty);
      setSaved([...new Set([...folders, dir])]);
      setTyped('');
      setError('');
    } catch {
      setError(t.pickerBadFolder);
    }
  }

  return (
    <SettingRow title={s.folders} hint={s.foldersHint}>
      <ul className="mb-2 flex flex-col gap-1">
        {folders.map((dir, i) => (
          <li key={dir} className="flex items-center gap-1 rounded-control bg-fill pl-2 text-dense">
            <span className="min-w-0 flex-1 truncate" title={dir}>{dir}</span>
            <IconButton label={s.folderUp} disabled={i === 0} onClick={() => setSaved([...folders.slice(0, i - 1), dir, folders[i - 1], ...folders.slice(i + 1)])}><ArrowUp aria-hidden /></IconButton>
            <IconButton label={s.folderRemove} disabled={saved.length === 0} onClick={() => setSaved(folders.filter((f) => f !== dir))}><X aria-hidden /></IconButton>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Input
          aria-label={s.folderPath}
          placeholder={s.folderPath}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void add();
          }}
        />
        <Button variant="outline" size="sm" disabled={!typed.trim()} onClick={() => void add()}><Plus aria-hidden />{s.folderAdd}</Button>
      </div>
      {error && <p role="alert" className="mt-1 text-detail text-destructive">{error}</p>}
    </SettingRow>
  );
}

function About({ birtVersion, t }: { birtVersion?: string; t: Messages }) {
  const s = t.settings;
  const [copied, setCopied] = useState(false);
  const words = { modified: s.modified, unknown: s.unknown };
  const long = (title: string, text: string) => (
    <details className="rounded-card border border-border bg-background px-3 py-2.5 text-dense">
      <summary className="cursor-pointer font-medium">{title}</summary>
      <pre className="mt-2 max-h-72 select-text overflow-auto whitespace-pre-wrap font-mono text-detail text-muted-foreground">{text}</pre>
    </details>
  );
  return (
    <>
      <SettingRow
        title={`BIRT Studio ${APP_VERSION}`}
        hint={<>Commit {commitLabel(words)}<br />BIRT {birtVersion || s.unknown}</>}
        control={
          <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(aboutText(words, birtVersion)).then(() => setCopied(true))}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? s.copied : s.copyInfo}
          </Button>
        }
      />
      <SettingRow
        title={s.source}
        hint={s.sourceHint}
        control={<Button variant="outline" size="sm" asChild><a href={sourceUrl('')} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{s.sourceOpen}</a></Button>}
      />
      {long(`${s.licence}${t !== getMessages('en') ? '\u00a0' : ''}: ${LICENSE_ID}`, LICENSE_TEXT)}
      {long(s.credits, NOTICE_TEXT)}
    </>
  );
}
