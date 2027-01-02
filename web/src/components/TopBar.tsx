import { extraText } from '../lib/extra-text';
import { usageText } from '../lib/usage-text';
import { previewExtrasText } from '../lib/preview-extras-text';
import { CheckButton } from './DiagnosticsDrawer';
import { diagnosticsText } from '../lib/diagnostics-text';
import { createElement } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Download,
  FileText,
  Sheet,
  Accessibility,
  Presentation,
  FilePlus2,
  FolderOpen,
  FolderSearch,
  Waypoints,
  Info,
  Keyboard,
  LayoutGrid,
  ListTree,
  LayoutTemplate,
  Moon,
  MoreHorizontal,
  Redo2,
  RefreshCw,
  Save,
  SaveAll,
  Settings,
  ShieldCheck,
  Sparkles,
  SquareTerminal,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { DocumentPdf, FileCodeCorner } from './ui/extra-icons';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { Menu, withKeys, type MenuEntry } from './ui/menu';
import { Tooltip } from './ui/tooltip';
import { cn, FOCUS_RING } from '../lib/cn';
import { workspaceFilesText } from '../lib/workspace-files-text';
import { fill } from '../lib/data-text';
import { changeWithRipple } from '../lib/theme-ripple';
import { NARROW_PANELS, type PanelKey } from '../lib/panels';
import { undoName } from '../lib/undo-name';
import { REPORT_EXT_RE } from '../lib/report-path';
import { Spinner } from './ui/spinner';
import { StepCount, TOUR_ICONS } from './TourGuide';
import { BirtieIcon } from './BirtieIcon';
import { TopicCount, TourProgress } from './TourReward';
import { TOUR_TOPICS } from '../lib/tours';

import type { Studio } from '../hooks/useStudio';

const PRESETS: PanelKey[][] = [['code', 'visual'], ['visual', 'preview'], ['code', 'preview'], ['code', 'preview', 'ai'], ['code', 'visual', 'preview', 'ai']];

export function TopBar({ studio, activePanels }: { studio: Studio; activePanels: PanelKey[] }) {
  const {
    keys, lang, setLang, paneLabels, setBarMenu, terminalOpen, setTheme, theme, setSettingsOpen, openSettings,
    report, axelor, t, saving, format, setFormat, autoRender, setAutoRender, preview, narrowWindow,
    sidebarShown, showSidebar, visible, togglePanel, applyPreset, setVersionsOpen, drawerOpen, diagnostics,
    completedTours, upNext, setNewBirt, searchAll, isDirty, openTour,
    closeReport, openPicker, handleUndo, handleRedo, handleSave, openSaveAs, openCheck, askRender,
    toggleTerminal,
  } = studio;
  const panelItems = [
    { key: 'code' as PanelKey, label: t.panelCode, icon: FileCodeCorner },
    { key: 'visual' as PanelKey, label: t.panelVisual, icon: LayoutTemplate },
    { key: 'preview' as PanelKey, label: t.panelPreview, icon: DocumentPdf },
    { key: 'ai' as PanelKey, label: t.panelAi, icon: Sparkles },
  ];
  const undone = undoName(report?.undoLabel, t.undoNames);
  const undoLabel = undone ? `${t.undo}: ${undone}` : t.undo;
  const redone = undoName(report?.redoLabel, t.undoNames);
  const redoLabel = redone ? `${t.redo}: ${redone}` : t.redo;
  const downloadLabel = `${t.download} ${format}`;
  const officeEntries: MenuEntry[] = [
    { id: 'docx', label: `${t.download} ${extraText().export.word}`, icon: <FileText aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('DOCX') },
    { id: 'xlsx', label: `${t.download} ${extraText().export.excel}`, icon: <Sheet aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('XLSX') },
    { id: 'pptx', label: `${t.download} ${previewExtrasText().export.pptx}`, icon: <Presentation aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('PPTX') },
    { id: 'pdfua', label: `${t.download} ${previewExtrasText().export.accessible}`, icon: <Accessibility aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('PDFUA') },
  ];
  const layoutEntries: MenuEntry[] = [
    ...PRESETS.filter((keys) => !narrowWindow || keys.length <= NARROW_PANELS).map((keys, i) => ({
      id: keys.join('+'),
      group: i === 0 ? t.layoutPanels : undefined,
      label: keys.map((k) => panelItems.find((p) => p.key === k)!.label).join(' + '),
      checked: panelItems.every((p) => visible[p.key] === keys.includes(p.key)),
      onSelect: () => applyPreset(keys),
    })),
    { id: 'settings', label: t.settings.openPanels, icon: <Settings aria-hidden />, dividerBefore: true, onSelect: () => openSettings({ page: 'look', tab: 'panels' }) },
  ];
  // The icons that a narrow window moves into a menu
  const narrowEntries: MenuEntry[] = [
    { id: 'newBirt', label: t.templates.newBirt, icon: <FilePlus2 aria-hidden />, onSelect: () => setNewBirt({}) },
    { id: 'searchAll', label: workspaceFilesText().searchAll, icon: <FolderSearch aria-hidden />, onSelect: () => searchAll() },
    { id: 'saveAs', label: t.saveAs, icon: <SaveAll aria-hidden />, disabled: !report || saving, onSelect: openSaveAs },
    { id: 'versions', label: t.versions.open, icon: <Waypoints aria-hidden />, disabled: !report, onSelect: () => setVersionsOpen(true) },
    { id: 'check', label: diagnosticsText(lang).check, icon: <ShieldCheck aria-hidden />, disabled: !report, onSelect: openCheck },
    { id: 'download', label: downloadLabel, icon: <Download aria-hidden />, disabled: !preview?.download, onSelect: () => preview?.download?.() },
    ...officeEntries,
    { id: 'tours', label: t.tour.tours, icon: <BirtieIcon />, dividerBefore: true, onSelect: () => openSettings({ page: 'tours' }) },
  ];
  // One icon of the panel switcher: an open panel has a short underline on the pill's edge
  const trackItem = (on: boolean) =>
    cn(
      'relative size-7 rounded-sm hover:bg-transparent aria-pressed:bg-transparent',
      paneLabels === 'on' && 'not-under-1280:w-auto not-under-1280:gap-1.5 not-under-1280:px-2',
      on ? "text-foreground after:absolute after:-bottom-1 after:left-1/2 after:h-[3px] after:w-6 after:-translate-x-1/2 after:rounded-t-[3px] after:bg-primary after:content-['']" : 'text-muted-foreground hover:text-foreground',
    );
  const trackName = (name: string) => paneLabels === 'on' && <span className="text-dense font-medium under-1280:hidden">{name}</span>;
  const separator = <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border under-960:hidden" />;

  return (
    <header className="grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-border bg-background pl-4 pr-3 under-960:gap-2 under-960:px-2">
      <div className="flex min-w-0 items-center gap-1">
        <span className="flex shrink-0 items-center gap-2 text-ui font-semibold whitespace-nowrap">
          <img src="/favicon.svg" alt="" className="size-5" />
          <span className="under-1100:sr-only">{t.appTitle}</span>
        </span>
        <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        <Tooltip label={report?.path || t.openReport} side="bottom">
          <button type="button" onClick={openPicker} className={cn('flex h-7 min-w-0 cursor-pointer items-center gap-2 rounded-control px-1.5 text-ui text-muted-foreground hover:bg-fill hover:text-foreground', FOCUS_RING)}>
            <span className="truncate">{report ? report.fileName.replace(REPORT_EXT_RE, '') : t.openReport}</span>
          </button>
        </Tooltip>
        {report && (
          <IconButton label={t.closeReport} side="bottom" className="size-6 [&_svg]:size-3.5" disabled={saving}
            onClick={() => void closeReport()}>
            <X aria-hidden />
          </IconButton>
        )}
        <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border under-960:mx-0" />
        <div data-tour="open" className="flex shrink-0 items-center gap-0.5">
          <IconButton label={t.modalOpenTitle} side="bottom" onClick={openPicker}>
            <FolderOpen aria-hidden />
          </IconButton>
          <IconButton label={t.templates.newBirtTip} side="bottom" className="under-960:hidden" onClick={() => setNewBirt({})}>
            <FilePlus2 aria-hidden />
          </IconButton>
          <IconButton label={withKeys({ label: workspaceFilesText().searchAll, shortcut: keys('searchAll') })} side="bottom" className="under-960:hidden" onClick={() => searchAll()}>
            <FolderSearch aria-hidden />
          </IconButton>
          <IconButton
            label={saving ? t.saving : `${withKeys({ label: t.save, shortcut: keys('save') })}${isDirty ? ` · ${t.unsavedChanges}` : ''}`}
            side="bottom"
            disabled={!report || saving}
            className="relative"
            onClick={() => handleSave()}
          >
            <Save aria-hidden />
            {isDirty && <span aria-hidden className="absolute right-0.5 top-0.5 size-2 rounded-full bg-orange-500 ring-2 ring-background" />}
          </IconButton>
          <div className="flex items-center gap-0.5 under-960:hidden">
            <IconButton label={t.saveAs} side="bottom" disabled={!report || saving} onClick={openSaveAs}>
              <SaveAll aria-hidden />
            </IconButton>
            <Menu
              entries={[
                { id: 'download', label: downloadLabel, icon: <Download aria-hidden />, disabled: !preview?.download, onSelect: () => preview?.download?.() },
                ...officeEntries.map((entry, i) => (i ? entry : { ...entry, dividerBefore: true, group: extraText().export.hint })),
              ]}
              trigger={
                <IconButton label={extraText().export.menu} side="bottom" data-tour="export" disabled={!preview?.exportAs}>
                  <Download aria-hidden />
                </IconButton>
              }
            />
            <IconButton label={t.versions.open} side="bottom" disabled={!report} onClick={() => setVersionsOpen(true)}>
              <Waypoints aria-hidden />
            </IconButton>
          </div>
          <div className="not-under-960:hidden">
            <Menu
              entries={narrowEntries}
              trigger={
                <IconButton label={t.moreActions} side="bottom">
                  <MoreHorizontal aria-hidden />
                </IconButton>
              }
            />
          </div>
        </div>
      </div>

      {/* Adapted from Oleafly (src/components/ui/toggle-track.tsx and tab-indicator.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio. */}
      <nav
        aria-label={t.panelsBar}
        onContextMenu={(e) => {
          e.preventDefault();
          setBarMenu({ x: e.clientX, y: e.clientY });
        }}
        className="flex h-9 shrink-0 items-stretch gap-0.5 rounded-lg border-4 border-transparent bg-fill">
        <IconButton label={t.sidebarOutline} side="bottom" pressed={sidebarShown} className={trackItem(sidebarShown)} onClick={() => showSidebar(!sidebarShown)}>
          <ListTree aria-hidden />
          {trackName(t.sidebarOutline)}
        </IconButton>
        <span aria-hidden className="mx-0.5 my-1.5 w-px shrink-0 bg-muted-foreground/25" />
        {panelItems.map(({ key, label, icon: Icon }) => (
          <IconButton key={key} label={label} side="bottom" pressed={activePanels.includes(key)} className={trackItem(activePanels.includes(key))} onClick={() => togglePanel(key)}>
            <Icon aria-hidden />
            {trackName(label)}
          </IconButton>
        ))}
        <span aria-hidden className="mx-0.5 my-1.5 w-px shrink-0 bg-muted-foreground/25" />
        <IconButton label={t.terminal.open} side="bottom" pressed={terminalOpen} className={trackItem(terminalOpen)} onClick={() => void toggleTerminal()}>
          <SquareTerminal aria-hidden />
          {trackName(t.terminal.open)}
        </IconButton>
        <span aria-hidden className="mx-0.5 my-1.5 w-px shrink-0 bg-muted-foreground/25" />
        <Menu
          entries={layoutEntries}
          trigger={
            <IconButton label={t.layoutMenu} side="bottom" className={trackItem(false)}>
              <LayoutGrid aria-hidden />
            </IconButton>
          }
        />
      </nav>

      <div className="flex min-w-0 items-center justify-end gap-0.5">
        <CheckButton result={diagnostics.result} open={drawerOpen && !!report} disabled={!report} onClick={() => void openCheck()} lang={lang} />
        <div data-tour="render" className="flex shrink-0">
          <Button variant="primary" size="sm" className="rounded-r-none disabled:bg-primary disabled:text-primary-foreground under-1100:px-2" aria-label={t.render} title={withKeys({ label: t.render, shortcut: keys('render') })} aria-busy={preview?.busy} disabled={!report || preview?.busy} onClick={askRender}>
            {preview?.busy ? <Spinner /> : <RefreshCw aria-hidden />}
            <span className="under-1100:hidden">{t.render}</span>
          </Button>
          <Menu
            entries={[
              { id: 'pdf', label: 'PDF', checked: format === 'PDF', onSelect: () => setFormat('PDF') },
              { id: 'html', label: 'HTML', checked: format === 'HTML', onSelect: () => setFormat('HTML') },
              { id: 'auto', label: t.autoRender, checked: autoRender, dividerBefore: true, onSelect: () => setAutoRender(!autoRender) },
              { id: 'settings', label: t.settings.openPreview, icon: <Settings aria-hidden />, dividerBefore: true, onSelect: () => openSettings({ page: 'look', tab: 'preview' }) },
            ]}
            trigger={
              <Button variant="primary" size="sm" className="min-w-6 rounded-l-none border-l border-primary-foreground/25 px-1" aria-label={t.renderOptions}>
                <ChevronDown aria-hidden />
              </Button>
            }
          />
        </div>
        <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border" />
        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton label={undoLabel} side="bottom" disabled={!report?.canUndo} onClick={handleUndo}>
            <Undo2 aria-hidden />
          </IconButton>
          <IconButton label={redoLabel} side="bottom" disabled={!report?.canRedo} onClick={handleRedo}>
            <Redo2 aria-hidden />
          </IconButton>
          {separator}
        </div>
        <Tooltip label={t.switchLanguage} side="bottom">
          <Button variant="ghost" size="sm" className="shrink-0 px-1.5 font-semibold" aria-label={`${lang.toUpperCase()} · ${t.switchLanguage}`} onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}>
            {lang.toUpperCase()}
          </Button>
        </Tooltip>
        <IconButton label={theme === 'dark' ? t.lightMode : t.darkMode} side="bottom" onClick={(e) => changeWithRipple(e, () => setTheme(theme === 'dark' ? 'light' : 'dark'))}>
          {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
        </IconButton>
        <Menu
          entries={[
            ...(upNext ? [{
              id: 'next',
              group: <TourProgress done={completedTours} axelor={axelor.forWorkspaceUi} t={t} />,
              label: fill(upNext.resume ? t.tour.resumeOne : t.tour.nextOne, { name: t.tour.list[upNext.tour].title }),
              icon: createElement(TOUR_ICONS[upNext.tour], { 'aria-hidden': true }),
              status: <StepCount id={upNext.tour} t={t} />,
              onSelect: () => openTour(upNext.tour, upNext.step),
            }] : []),
            // Each topic opens the full list at its place
            ...TOUR_TOPICS.map((topic, i) => ({
              id: topic.id,
              dividerBefore: i === 0 && upNext !== null,
              group: i === 0 && !upNext ? <TourProgress done={completedTours} axelor={axelor.forWorkspaceUi} t={t} /> : undefined,
              label: t.tour.topics[topic.id],
              icon: createElement(TOUR_ICONS[topic.tours[0]], { 'aria-hidden': true }),
              status: <TopicCount topic={topic} done={completedTours} axelor={axelor.forWorkspaceUi} t={t} />,
              onSelect: () => openSettings({ page: 'tours', find: t.tour.topics[topic.id] }),
            })),
            { id: 'shortcuts', label: t.tour.shortcuts, icon: <Keyboard aria-hidden />, dividerBefore: true, onSelect: () => openSettings({ page: 'shortcuts' }) },
            { id: 'usage', label: usageText(lang).helpEntry, icon: <BarChart3 aria-hidden />, onSelect: () => openSettings({ page: 'usage' }) },
            { id: 'about', label: t.tour.about, icon: <Info aria-hidden />, onSelect: () => openSettings({ page: 'about' }) },
          ]}
          trigger={
            <IconButton label={t.tour.help} side="bottom" data-tour="help" className="under-820:hidden">
              <GraduationCap aria-hidden />
            </IconButton>
          }
        />
        <IconButton label={t.settings.title} side="bottom" onClick={() => setSettingsOpen(true)}>
          <Settings aria-hidden />
        </IconButton>
      </div>
    </header>
  );
}
