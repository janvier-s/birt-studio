import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowUp, BarChart3, Check, ChevronRight, Copy, ExternalLink, HardDrive, Waypoints, Info, Keyboard, LayoutTemplate, Palette, Plus, ScrollText, Settings, Sparkles, Type, X } from 'lucide-react';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { aboutText, APP_VERSION, commitLabel, LICENSE_ID, LICENSE_TEXT, NOTICE_TEXT, sourceUrl } from '../../lib/about';
import { cn, FOCUS_RING } from '../../lib/cn';
import { saveReportFolders } from '../../lib/report-folders';
import { getSetting, reportFolders, resetSettings, useSetting } from '../../lib/settings';
import { Button } from '../ui/button';
import { Modal } from '../Modal';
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
import { GROUP_CARD, SettingGroup, SettingRow, Switch } from './SettingRow';
import { TemplatesPage } from '../Templates';
import { ToursPage } from './ToursPage';
import { BirtieIcon } from '../BirtieIcon';
import { Mascot } from '../Mascot';
import { TOUR_IDS, type TourId } from '../../lib/tours';
import { Versions } from './Versions';
import { UsageSection } from './UsageSection';
import { usageText } from '../../lib/usage-text';
import { LoadingState } from '../ui/empty';

// Loaded when they are opened: they hold drawings
const FontsPage = lazy(() => import('./FontsPage'));

export type SettingsPage = 'general' | 'look' | 'ai' | 'templates' | 'fonts' | 'tours' | 'shortcuts' | 'versions' | 'storage' | 'journal' | 'usage' | 'about';
/** Where the window opens. `find`: the title of the setting to show. */
export type SettingsPlace = { page: SettingsPage; tab?: LookTab | AiTab; find?: string };
/** In small groups: how the app is, what documents are made from, how to learn it, what it keeps */
const PAGES = [
  [['general', Settings], ['look', Palette], ['ai', Sparkles]],
  [['templates', LayoutTemplate], ['fonts', Type]],
  [['tours', BirtieIcon], ['shortcuts', Keyboard]],
  [['versions', Waypoints], ['storage', HardDrive], ['journal', ScrollText], ['usage', BarChart3]],
  [['about', Info]],
] as const;
/** How long to look for a setting whose page is still loading */
const FIND_MS = 3000;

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
    ...at({ page: 'usage' }, [usageText(lang).exportHeading, usageText(lang).exportHint], [usageText(lang).privacyTitle, usageText(lang).privacyHint], [usageText(lang).clearTitle, usageText(lang).clearHint]),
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
    const until = Date.now() + FIND_MS;
    let timer = 0;
    const look = () => {
      const row = [...body.current!.querySelectorAll<HTMLElement>('[data-setting]')].find((el) => el.dataset.setting === place.find);
      if (!row) {
        if (Date.now() < until) timer = window.setTimeout(look, 100);
        return;
      }
      row.closest('details')?.setAttribute('open', '');
      // A heading goes to the top, with its rows below it
      row.scrollIntoView({ block: row.tagName === 'H3' ? 'start' : 'center' });
      const edge = { outlineOffset: '-2px', borderRadius: 'var(--radius-card)' };
      row.animate([{ outline: '2px solid var(--ring)', ...edge }, { outline: '2px solid transparent', ...edge }], 1800);
    };
    look();
    return () => clearTimeout(timer);
  }, [place]);
  const intros: Record<SettingsPage, string> = {
    ...s.intros, templates: t.templates.intro, fonts: t.fontsPage.intro, tours: t.tour.intro, shortcuts: t.shortcuts.intro, versions: t.versions.intro, storage: t.storage.intro, journal: t.journal.intro, usage: usageText(lang).pageIntro,
  };

  return (
    <Modal label={s.title} onClose={onClose}>
      <div className="@container relative h-[820px] max-h-full w-full max-w-[1060px] overflow-clip rounded-dialog border border-border bg-raised text-dense text-foreground shadow-float">
        {/* Over the top right corner, wide or narrow: nothing scrolls under it */}
        <IconButton label={t.closeDialog} onClick={onClose} className="absolute right-3 top-3 z-10"><X aria-hidden /></IconButton>
        <div className="flex h-full flex-col @2xl:flex-row">
          <nav aria-label={s.title} className="flex shrink-0 flex-wrap gap-1 border-b border-border bg-fill/35 p-3 @2xl:w-[212px] @2xl:flex-col @2xl:flex-nowrap @2xl:gap-0.5 @2xl:overflow-y-auto @2xl:border-b-0 @2xl:border-r">
            <p aria-hidden className="hidden shrink-0 px-2.5 pb-2.5 pt-1 text-ui font-semibold @2xl:block">{s.title}</p>
            <div className="mb-1 w-full shrink-0 pr-9 @2xl:mb-2 @2xl:pr-0">
              <Input type="search" aria-label={s.search} placeholder={s.search} value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            {PAGES.map((group, i) => group.map(([id, Icon], j) => {
              const current = !words.length && page === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={current ? 'page' : undefined}
                  onClick={() => {
                    setQuery('');
                    onPlace({ page: id });
                  }}
                  className={cn('flex h-7 shrink-0 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-left text-dense font-medium @2xl:h-8', i > 0 && j === 0 && '@2xl:mt-3', current ? 'bg-selected text-foreground' : 'text-muted-foreground hover:bg-fill hover:text-foreground', FOCUS_RING)}
                >
                  <Icon aria-hidden className={cn('hidden size-4 shrink-0 @2xl:block', current && 'text-link')} />{s[id]}
                </button>
              );
            }))}
          </nav>
          <div ref={body} className="flex min-h-0 min-w-0 flex-1 flex-col">
            <header className="shrink-0 border-b border-border px-5 py-3 @2xl:pb-4 @2xl:px-7 @2xl:pt-5">
              <h2 data-setting={words.length ? undefined : s[page]} className="w-fit pr-9 text-[20px] font-semibold leading-7 tracking-tight">{words.length ? s.search : s[page]}</h2>
              {!words.length && <p className="mt-0.5 max-w-[640px] text-dense text-muted-foreground">{intros[page]}</p>}
            </header>
            {/* A new page starts at its top */}
            <div key={words.length ? 'search' : page} className="relative flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 pb-7 pt-5 [scrollbar-gutter:stable] @2xl:px-7">
          {words.length > 0 ? (
            <div className="flex shrink-0 flex-col gap-2.5">
              {found.length === 0 && <p role="status" className="py-6 text-center text-dense text-muted-foreground">{s.searchNone}</p>}
              {found.length > 0 && <div className={GROUP_CARD}>{found.map((x) => (
                <button
                  key={`${x.place.page}/${x.place.tab}/${x.title}`}
                  type="button"
                  onClick={() => {
                    setQuery('');
                    onPlace(x.place);
                  }}
                  className={cn('block w-full cursor-pointer px-4 py-2.5 text-left first:rounded-t-card last:rounded-b-card hover:bg-fill', FOCUS_RING, 'focus-visible:-outline-offset-2')}
                >
                  <span className="block text-dense font-medium text-foreground">{x.title}</span>
                  <span className="block text-detail text-muted-foreground">
                    {[s[x.place.page], x.place.page === 'look' && s.lookTabs[x.place.tab as LookTab], x.place.page === 'ai' && s.aiTabs[x.place.tab as AiTab]].filter(Boolean).join(' › ')}
                  </span>
                </button>
              ))}</div>}
            </div>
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
              {page === 'usage' && <UsageSection lang={lang} birtVersion={birtVersion} t={t} />}
              {page === 'about' && <About birtVersion={birtVersion} t={t} />}
            </>
          )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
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
      <SettingGroup title={s.parts.interface}>
        <SettingRow title={s.lang} hint={s.langHint} control={<SegmentedControl label={s.lang} value={lang} onValueChange={setLang} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />} />
        {lang === 'fr' && (
          <SettingRow
            title={s.eclipseTerms}
            hint={s.eclipseTermsHint}
            control={<Switch label={s.eclipseTerms} checked={eclipseTerms === 'on'} onChange={(on) => setEclipseTerms(on ? 'on' : 'off')} />}
          />
        )}
      </SettingGroup>
      <SettingGroup title={s.parts.opening}>
        <SettingRow title={s.startup} hint={s.startupHint} control={<SegmentedControl label={s.startup} value={startup} onValueChange={setStartup} options={[{ value: 'last', label: s.startupLast }, { value: 'dialog', label: s.startupDialog }, { value: 'empty', label: s.startupEmpty }]} />} />
        <Folders defaultDir={defaultDir} t={t} />
        <SettingRow
          title={s.preview}
          hint={s.previewHint}
          control={<SegmentedControl label={s.preview} value={preview} onValueChange={setPreview} options={[{ value: 'auto', label: t.previewModeAuto }, { value: 'live', label: t.previewModeLive }, { value: 'mock', label: t.previewModeMock }]} />}
        />
      </SettingGroup>
      <SettingGroup title={s.parts.extras}>
        <AxelorRow lang={lang} />
        <TerminalRow t={t} />
        <NotifyRow />
      </SettingGroup>
      <SettingGroup title={s.parts.own}>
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
                if (resetting) {
                  resetSettings();
                  // The server has them too
                  void saveReportFolders([]).catch(() => {});
                }
                setResetting(!resetting);
              }}
            >
              {resetting ? s.resetConfirm : s.resetButton}
            </Button>
          }
        />
      </SettingGroup>
    </>
  );
}

function Folders({ defaultDir, t }: { defaultDir: string; t: Messages }) {
  const s = t.settings;
  const [saved] = useSetting('folders');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const folders = reportFolders(saved, defaultDir);
  const save = (next: string[]) => saveReportFolders(next).then(() => setError(''), (err: Error) => setError(err.message));

  async function add() {
    const dir = typed.trim().replace(/^['"]|['"]$/g, '');
    if (!dir) return;
    try {
      // A missing folder gives an empty list, not an error
      if (!(await api.listFiles(dir)).files.length) return setError(s.folderEmpty);
    } catch {
      return setError(t.pickerBadFolder);
    }
    await save([...new Set([...folders, dir])]);
    setTyped('');
  }

  return (
    <SettingRow title={s.folders} hint={s.foldersHint}>
      <ul className="mb-2 flex flex-col gap-1">
        {folders.map((dir, i) => (
          <li key={dir} className="flex items-center gap-1 rounded-control bg-fill pl-2.5 text-dense">
            <span className="min-w-0 flex-1 truncate" title={dir}>{dir}</span>
            <IconButton label={s.folderUp} disabled={i === 0} onClick={() => void save([...folders.slice(0, i - 1), dir, folders[i - 1], ...folders.slice(i + 1)])}><ArrowUp aria-hidden /></IconButton>
            <IconButton label={s.folderRemove} disabled={saved.length === 0} onClick={() => void save(folders.filter((f) => f !== dir))}><X aria-hidden /></IconButton>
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
  const long = (find: string, title: string, text: string) => (
    <details data-setting={find} className="group text-dense">
      <summary className={cn('flex cursor-pointer list-none items-center justify-between gap-4 rounded-card px-4 py-3 font-medium', FOCUS_RING, 'focus-visible:-outline-offset-2')}>
        {title}<ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
      </summary>
      <pre tabIndex={0} className="mx-4 mb-4 max-h-72 select-text overflow-auto whitespace-pre-wrap rounded-control bg-fill/50 p-3 font-mono text-detail text-muted-foreground">{text}</pre>
    </details>
  );
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3 rounded-card border border-border bg-background p-5">
        <Mascot className="w-16 shrink-0" />
        <div className="min-w-48 flex-1">
          <h3 className="text-[17px] font-semibold tracking-tight">BIRT Studio {APP_VERSION}</h3>
          <p className="mt-1 select-text font-mono text-detail text-muted-foreground">Commit {commitLabel(words)}<br />BIRT {birtVersion || s.unknown}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(aboutText(words, birtVersion)).then(() => setCopied(true))}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? s.copied : s.copyInfo}
        </Button>
      </div>
      <SettingGroup>
        <SettingRow
          title={s.source}
          hint={s.sourceHint}
          control={<Button variant="outline" size="sm" asChild><a href={sourceUrl('')} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{s.sourceOpen}</a></Button>}
        />
        {long(s.licence, `${s.licence}${getSetting('lang') === 'fr' ? '\u00a0' : ''}: ${LICENSE_ID}`, LICENSE_TEXT)}
        {long(s.credits, s.credits, NOTICE_TEXT)}
      </SettingGroup>
    </>
  );
}
