import { ProblemText } from './components/ProblemText';
import { FileChangedBar } from './components/FileChangedBar';
import { XmlCommentsBar } from './components/XmlCommentsBar';
import { NewPageDialog } from './components/NewPageDialog';
import { AxelorLogins } from './components/AxelorLogins';
import { DiagnosticsDrawer } from './components/DiagnosticsDrawer';
import { TooWide } from './components/visual/WidthWarning';
import { Fragment, lazy, Suspense, useEffect, useState } from 'react';
import { AlertTriangle, CircleCheck, FilePlus2, FolderOpen, RefreshCw, Settings, X } from 'lucide-react';
import { api, type PasteMissing } from './api';
import { isJdbc } from './lib/database';
import { translationKey } from './lib/canvas';
import { discardDraft, elementSpot } from './lib/code-drafts';
import { ExpressionBuilder } from './components/ExpressionBuilder';
import { Button } from './components/ui/button';
import { Dialog } from './components/ui/dialog';
import { IconButton } from './components/ui/icon-button';
import { cn } from './lib/cn';
import { GlobalSearchDialog } from './components/GlobalSearchDialog';
import { ReportFilesSidebar } from './components/ReportFilesSidebar';
import { canMove, VisualBuilder, findNodeInReport } from './components/VisualBuilder';
import { PreviewPanel } from './components/PreviewPanel';
import { elementReference } from './lib/element-ref';
import { codeRef, previewRef } from './lib/chat-refs';
import { ApprovalCard } from './components/ApprovalCard';
import { AiChatPanel } from './components/AiChatPanel';
import { ReportNotes } from './components/ReportNotes';
import { ContextMenu } from './components/ContextMenu';
import { elementName } from './lib/element-name';
import { fill } from './lib/data-text';
import { type PanelKey } from './lib/panels';
import { EmptyState, LoadingState } from './components/ui/empty';
import { Splash } from './components/Splash';
import { InlineAlert } from './components/ui/inline-alert';
import { TrustDialog } from './components/TrustDialog';
import { SettingsDialog } from './components/settings/SettingsDialog';
import { NewBirtDialog } from './components/Templates';
import { Spotlight, TourGuide, TourOffer } from './components/TourGuide';
import { UiActions } from './components/UiChip';
import { UI_REFS } from './lib/ui-refs';
import { TourReward } from './components/TourReward';
import { finishTour } from './lib/tours';
import { reportFolders, useSetting } from './lib/settings';
import { STATUS_BAR_HOLD_MS, statusBarHasNews, statusBarShown, statusBarStays } from './lib/status-bar';
import { useStudio, describeDrafts, folderOf } from './hooks/useStudio';
import { PANEL_MIN_PX, PANEL_MIN_SHARE } from './hooks/usePanelLayout';
import { TopBar } from './components/TopBar';

import { OpenReportDialog } from './components/OpenReportDialog';
import { SaveAsDialog } from './components/SaveAsDialog';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';

const CodePanel = lazy(() => import('./components/CodePanel').then((m) => ({ default: m.CodePanel })));
const TerminalPanel = lazy(() => import('./components/TerminalPanel'));
const VersionsDialog = lazy(() => import('./components/VersionsDialog'));

export default function App() {
  const studio = useStudio();
  useGlobalShortcuts(studio);
  const {
    lang, paneLabels, setPaneLabels, barMenu, setBarMenu, terminalOpen, setTerminalOpen, theme, savedFolders,
    settingsPlace, setSettingsPlace, settingsOpen, setSettingsOpen, pointed, setPointed, pointAt, chipName,
    showElement, openSettings, report, axelor, t, selectedId, visit, copied, renameAsk, setRenameAsk,
    deleteAsk, setDeleteAsk, pasteMissing, setPasteMissing, inspector, renderVersion, statusMsg, statusSeq, engine,
    errorMsg, setErrorMsg, saving, birtVersion, format, setFormat, autoRender, setAutoRender, renderAsked,
    setRenderAsked, preview, setPreview, codeDirty, aside, codeDrafts, changeDrafts, changeTyped, codePanelRef,
    mainRef, sidebarSlot, setSidebarSlot, narrowWindow, sidebarShown, showSidebar, visible, panelWeights,
    togglePanel, startPanelResize, pickerOpen, versionsOpen, setVersionsOpen, drawerOpen, setDrawerOpen,
    diagnostics, tooWide, setCompletedTours, reward, setReward, dismissReward, tour, setTour, refreshTours,
    tourFrom, setTourFrom, tourAfterOpen, setTourAfterOpen, newBirt, setNewBirt, searchFrom, setSearchFrom,
    searchAll, saveAs, leaving, leave, answer, newPage, setNewPage, owner, hasTyped, lostInEngine, copyTyped,
    ask, defaultWorkspaceDir, recentFiles, openError,
    setOpenError, previewParameters, databases, selectedIds, deletable, isDirty, lostDrafts, quitting, answerQuit, handleSelect,
    openTour, openDemoForTour, requestOpen, connect, closeTrashed,
    showOther, outsideAsks, setOutsideAsks, openPicker, handleRenameElement, handleSetProperty,
    handleMutateStructure, handleAddElement, handlePictures, handleMoveElement, handleDuplicateElement, handleCopyElement,
    handleCutElement, handleNewPage, handlePasteElement, handleTableOp, handleCreateDataSource,
    handleCreateDataSet, handleUpdateDataSet, handleDataChanged, handleReportEdited, handleBindTableColumn, handleManageTableGroup,
    handleDeleteElement, handleDeleteMany, handleSetPropertyBatch, handleSelectMany, applyDraft,
    typedComments, applyTypedXml, applyTyped, restoreVersion, revertTurn, aiInsert, setAiInsert, renameAsked,
    setRenameAsked, revealAsked, setRevealAsked, scriptAsked, setScriptAsked, xmlLineAsked, setXmlLineAsked,
    scriptPlace, askAi, askFix, typeCommand, openScript, pickMatch, cleanAxelorLogins, elementRefOf, handleSendReference,
    nameOfElement, showNote, handleSave, answerSave, askRender,
  } = studio;

  const [statusBarMode] = useSetting('statusBar');
  const barNews = { message: statusMsg, busy: !!preview?.busy, failed: !!preview?.error, rendered: !!preview?.rendered };
  const barHasNews = statusBarHasNews(barNews);
  const barStays = statusBarStays(barNews);
  // In `auto`, the bar wakes on any message or render, then sleeps after a short hold
  const [barAwake, setBarAwake] = useState(false);
  useEffect(() => {
    if (statusBarMode !== 'auto') return;
    if (!barHasNews) return setBarAwake(false);
    setBarAwake(true);
    if (barStays) return;
    const timer = window.setTimeout(() => setBarAwake(false), STATUS_BAR_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [statusBarMode, barHasNews, barStays, statusSeq, statusMsg, preview?.busy, preview?.error, preview?.rendered]);
  const barVisible = statusBarShown(statusBarMode, barAwake);
  // Under Visual when it is open, else in the footer of Code, else along the window
  const renderState = preview?.busy ? (
    <span className="shrink-0">{t.rendering}</span>
  ) : preview?.error ? (
    <span className="flex shrink-0 items-center gap-1.5">
      <AlertTriangle aria-hidden className={cn('size-[13px]', preview.rendered ? 'text-warning' : 'text-destructive')} />
      {t.renderFailed}
    </span>
  ) : preview?.rendered ? (
    <span className="flex shrink-0 items-center gap-1.5">
      <CircleCheck aria-hidden className="size-[13px] text-success" />
      {t.renderNoError}
    </span>
  ) : null;
  // Closed elsewhere, or by an engine that started again: the report stays, and nothing is in the way
  const gone = owner !== 'here' && (owner.other === null || lostInEngine) ? owner : null;
  const other = owner !== 'here' && !gone ? owner.other!.split('/').pop()! : null;
  /** Its button said that the changes are lost */
  const reload = () => leave({ open: report!.path }, { agreed: true, about: visit });
  const statusText = <span role="status" className="min-w-0 truncate select-text">{statusMsg}</span>;
  const version = report && <span className="shrink-0 whitespace-nowrap font-mono">BIRT {birtVersion}</span>;
  const statusBar = (
    <footer aria-label={t.statusBar} className="flex h-[26px] shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t border-border bg-background px-3.5 text-[12px] text-muted-foreground">
      {renderState}
      {statusText}
      <span className="flex-1" />
      {version}
    </footer>
  );
  // A narrow code panel only has room for what went wrong
  const codeStatus = !visible.visual && (
    <>
      {preview?.rendered && !preview.busy && !preview.error ? <span className="hidden @xl:contents">{renderState}</span> : renderState}
      {statusText}
    </>
  );

  // Keep the other editors mounted so the tour preserves drafts and panel sizes.
  const focusProperties = tour === 'properties' && !!report;
  const activePanels: PanelKey[] = focusProperties ? ['visual'] : (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);
  // Shares of the width add up to 1 whatever is open: a lone panel fills it
  const totalWeight = activePanels.reduce((acc, k) => acc + panelWeights[k], 0);
  // Visual stays mounted when closed: it owns the sidebar, which is in every layout
  // Code stays as long as its XML is not applied: closing it loses nothing
  const mountedPanels = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k] || k === 'visual' || (k === 'code' && codeDirty));
  const closedClass = (key: PanelKey) => (key === 'visual' ? 'contents' : 'hidden');

  return (
    <ExpressionBuilder report={report?.path ?? ''} axelor={axelor.forCurrentReport} t={t}>
    <div className="flex flex-col h-full w-full bg-background text-foreground select-none">
      <TopBar activePanels={activePanels} studio={studio} />

      {errorMsg && (
        <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-border bg-destructive/10 px-3 py-1 text-dense text-destructive">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 select-text break-words"><ProblemText key={errorMsg} message={errorMsg} t={t} /></span>
          <IconButton label={t.closeDialog} onClick={() => setErrorMsg(null)}>
            <X aria-hidden />
          </IconButton>
        </div>
      )}

      {report && <FileChangedBar key={`file ${report.path}`} path={report.path} name={report.fileName} dirty={isDirty} onReload={() => void reload()} />}
      {report && <XmlCommentsBar key={`comments ${report.path}`} inFile={!!report.hadXmlComments} typed={typedComments.path === report.path ? typedComments.count : 0} />}
      {report && axelor.mode !== 'off' && <AxelorLogins key={report.path} report={report} onClean={cleanAxelorLogins} t={t} />}

      {report && openError && !pickerOpen && (
        <InlineAlert
          title={openError.text}
          className="m-2 shrink-0"
          actions={<Button variant="outline" size="sm" onClick={() => setOpenError(null)}>{t.closeDialog}</Button>}
        >
          {openError.path}
        </InlineAlert>
      )}

      {lostDrafts.length > 0 && (
        <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-border bg-warning/10 px-3 py-1 text-dense text-warning">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{t.draftLost.replace('{list}', describeDrafts(lostDrafts))}</span>
          <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(lostDrafts.map((d) => d.text).join('\n\n'))}>
            {t.draftCopy}
          </Button>
          <Button variant="outline" size="sm" onClick={() => changeDrafts((drafts) => lostDrafts.reduce(discardDraft, drafts), 'moved')}>
            {t.draftDrop}
          </Button>
        </div>
      )}

      {report && gone && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-warning/10 px-3 py-1 text-dense text-warning">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            {fill(lostInEngine ? t.gone.unsaved : t.gone[gone.why], { name: report.fileName })}
          </span>
          {(hasTyped || lostInEngine) && <Button variant="outline" size="sm" onClick={copyTyped}>{t.draftCopy}</Button>}
          <Button variant="outline" size="sm" onClick={() => answer('back')}>{lostInEngine ? t.gone.reopenFile : t.gone.reopen}</Button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
      <div ref={setSidebarSlot} className="flex min-h-0 shrink-0 select-text" />
      <ReportNotes report={report?.path} xml={report?.xml} nameOf={nameOfElement} referenceOf={(id) => report && elementReference(report, id)} onGo={showNote} onSend={(refs) => askAi(...refs)} t={t}>
      <main ref={mainRef} className="flex-1 min-h-0 min-w-0 flex select-text overflow-hidden">
        {!report && (
          <div className="flex min-w-0 flex-1 items-center justify-center bg-desk">
            {engine === 'starting' && <Splash label={statusMsg || t.connecting} />}
            {engine === 'down' && (
              <EmptyState alert icon={<AlertTriangle />} title={t.engineDown} description={t.engineDownHint}>
                <Button variant="primary" onClick={() => void connect()}>
                  <RefreshCw aria-hidden />
                  {t.retry}
                </Button>
              </EmptyState>
            )}
            {engine === 'up' && (
              <EmptyState alert={!!openError} icon={<FolderOpen />} title={openError?.text ?? t.noReportOpen} description={openError?.path ?? t.noReportOpenHint}>
                <Button variant="primary" onClick={openPicker}>
                  <FolderOpen aria-hidden />
                  {t.openAReport}
                </Button>
                <Button variant="outline" onClick={() => setNewBirt({})}>
                  <FilePlus2 aria-hidden />
                  {t.templates.newBirt}
                </Button>
              </EmptyState>
            )}
          </div>
        )}
        {report && mountedPanels.map((key) => {
          const idx = activePanels.indexOf(key);
          const shown = idx >= 0;
          return (
          <Fragment key={key}>
            <div
              data-panel={key}
              // Narrow windows share the width instead of pushing the last panel off screen
              style={shown ? { flex: `${panelWeights[key] / totalWeight} 1 0%`, minWidth: `min(${PANEL_MIN_PX}px, ${(PANEL_MIN_SHARE * 100) / activePanels.length}%)` } : undefined}
              className={shown ? 'flex min-h-0 flex-col overflow-hidden' : closedClass(key)}
            >
              <div className={shown ? 'min-h-0 flex-1' : 'contents'}>
              {key === 'code' &&
                (report ? (
                  <Suspense fallback={<LoadingState label={t.panelCode} />}>
                  <CodePanel
                    onSettings={() => openSettings({ page: 'look', tab: 'code' })}
                    key={visit}
                    ref={codePanelRef}
                    nameOf={(id) => {
                      const node = findNodeInReport(report, id);
                      return node && elementName(t, node);
                    }}
                    report={report.path}
                    xml={report.xml}
                    databases={report.dataSources.filter(isJdbc)}
                    selectedId={selectedId}
                    inspector={inspector}
                    scriptAsked={scriptAsked}
                    scriptPlace={scriptPlace}
                    onScriptShown={() => setScriptAsked(null)}
                    xmlLineAsked={xmlLineAsked}
                    onXmlLineShown={() => setXmlLineAsked(null)}
                    t={t}
                    onApplyXml={applyTypedXml}
                    drafts={codeDrafts}
                    onDraftsChange={changeDrafts}
                    onApplyDraft={applyDraft}
                    aside={aside}
                    onTyped={changeTyped}
                    onMoved={(change) => changeTyped(change, 'moved')}
                    onReplaced={() => !visible.code && togglePanel('code')}
                    status={barVisible && codeStatus}
                    // An element just typed is not in the report until its XML is applied
                    onSelect={(id) => elementSpot(report.xml, id) !== null && handleSelect(id)}
                    version={barVisible && !visible.visual && version}
                    onAskAi={(selection) => askAi(codeRef(selection))}
                    element={{
                      isFixed: (id) => {
                        const node = findNodeInReport(report, id);
                        return node ? !canMove(node) : null;
                      },
                      show: (id) => {
                        handleSelect(id);
                        if (!visible.preview) togglePanel('preview');
                        setRevealAsked((n) => n + 1);
                      },
                      rename: (id) => {
                        handleSelect(id);
                        setRenameAsked(id);
                      },
                      duplicate: (id) => void handleDuplicateElement(id),
                      remove: (id) => void handleDeleteElement(id),
                    }}
                  />
                  </Suspense>
                ) : null)}

              {key === 'visual' &&
                (report ? (
                  <TooWide.Provider value={tooWide}>
                  <VisualBuilder
                    appDark={theme === 'dark'}
                    onSettings={(tab) => openSettings({ page: 'look', tab })}
                    shown={shown}
                    focusProperties={focusProperties}
                    showOutline={sidebarShown && !focusProperties}
                    setShowOutline={showSidebar}
                    narrowWindow={narrowWindow}
                    sidebarSlot={sidebarSlot}
                    files={
                      <ReportFilesSidebar
                        folders={savedFolders}
                        openPath={report.path}
                        dirty={isDirty}
                        hasUnsaved={async () => isDirty || !!(await api.getReport().catch(() => null))?.needsSave}
                        onOpen={(path) => void requestOpen(path)}
                        onNew={() => setNewBirt({})}
                        onSearch={searchAll}
                        onOpenRenamed={(path) => void requestOpen(path)}
                        onOpenTrashed={() => void closeTrashed()}
                      />
                    }
                    report={report}
                    visit={visit}
                    selectedId={selectedId}
                    selectedIds={selectedIds}
                    onSelectMany={handleSelectMany}
                    onSetPropertyBatch={handleSetPropertyBatch}
                    onDeleteMany={(ids) => void handleDeleteMany(ids)}
                    deletable={deletable}
                    inspector={inspector}
                    clipboardId={copied?.id ?? null}
                    renderVersion={renderVersion}
                    t={t}
                    onSelect={handleSelect}
                    onRenameElement={handleRenameElement}
                    onSetProperty={handleSetProperty}
                    onMutateStructure={handleMutateStructure}
                    onAddElement={handleAddElement}
                    onPictures={handlePictures}
                    onReportEdited={handleReportEdited}
                    onDeleteElement={(id) => handleDeleteElement(id)}
                    onMoveElement={handleMoveElement}
                    onDuplicateElement={handleDuplicateElement}
                    onCopyElement={handleCopyElement}
                    onCutElement={(id) => void handleCutElement(id)}
                    onNewPage={(like, from) => setNewPage({ like, from })}
                    onSendReference={handleSendReference}
                    renameAsked={renameAsked}
                    onRenameTaken={() => setRenameAsked(null)}
                    onPasteElement={handlePasteElement}
                    onTableOp={handleTableOp}
                    onCreateDataSource={handleCreateDataSource}
                    onCreateDataSet={handleCreateDataSet}
                    onUpdateDataSet={handleUpdateDataSet}
                    onDataChanged={handleDataChanged}
                    onOpenScript={(id) => openScript(id)}
                    onBindTableColumn={handleBindTableColumn}
                    onManageTableGroup={handleManageTableGroup}
                  />
                  </TooWide.Provider>
                ) : null)}

              {key === 'preview' && (
                <PreviewPanel
                  appDark={theme === 'dark'}
                  onSettings={() => openSettings({ page: 'look', tab: 'preview' })}
                  format={format}
                  onFormatChange={setFormat}
                  autoRender={autoRender}
                  onAutoRenderChange={setAutoRender}
                  renderAsked={renderAsked}
                  onRenderTaken={() => setRenderAsked(false)}
                  onState={setPreview}
                  renderVersion={renderVersion}
                  reportPath={report?.path}
                  reportName={report?.fileName}
                  reportRevision={report?.revision}
                  parameters={previewParameters}
                  dataSets={report?.dataSets || []}
                  databases={databases}
                  nameOf={nameOfElement}
                  selectedId={selectedId}
                  onSelect={handleSelect}
                  onSendReference={handleSendReference}
                  revealAsked={revealAsked}
                  referenceOf={(id) => report && elementReference(report, id)}
                  onFix={askFix}
                  onOpenScript={openScript}
                  onFonts={() => openSettings({ page: 'fonts' })}
                  onAskText={(text, id) => askAi(previewRef(text, id === null || !report ? null : elementReference(report, id)))}
                  textOf={(id) => {
                    const node = report && findNodeInReport(report, id);
                    if (!node || (node.type !== 'Label' && node.type !== 'Text') || translationKey(node) != null || !node.text) return null;
                    // HTML is edited where its tags are seen
                    return node.type === 'Text' && /[<&]/.test(node.text) ? null : node.text;
                  }}
                  onEditText={(id, text) => {
                    const node = report && findNodeInReport(report, id);
                    return handleSetProperty(
                      id,
                      node?.type === 'Label' ? 'text' : 'content',
                      { value: text, was: node?.text ?? '', report: report!.path },
                    );
                  }}
                  t={t}
                />
              )}

              {key === 'ai' && <UiActions.Provider value={{ t, point: (id) => pointAt(UI_REFS[id]), startTour: setTour, elementName: chipName, elementType: (id) => (report && findNodeInReport(report, id)?.type) || '', showElement, runCommand: (command) => void typeCommand(command) }}><AiChatPanel onSettings={(tab = 'assistant') => openSettings({ page: 'ai', tab })} reportName={report?.fileName ?? ''} reportPath={report?.path ?? ''} reportXml={report?.xml ?? ''} report={report} diagnostics={diagnostics.result} selectedId={selectedId} onRevertTurn={revertTurn} selection={selectedId == null || selectedId === report?.id ? null : elementRefOf(selectedId)} axelor={axelor.forCurrentReport} lang={lang} t={t} insert={aiInsert} onInserted={() => setAiInsert(null)} /></UiActions.Provider>}
              </div>
              {key === 'visual' && shown && barVisible && statusBar}
            </div>

            {shown && idx < activePanels.length - 1 && (
              <div
                onPointerDown={(e) => startPanelResize(key, activePanels[idx + 1], e)}
                className="relative z-10 w-px shrink-0 touch-none cursor-col-resize bg-border transition-colors after:absolute after:inset-y-0 after:-inset-x-[3px] after:content-[''] hover:bg-primary"
              />
            )}
          </Fragment>
          );
        })}
      </main>
      </ReportNotes>
      </div>

      {pointed && <Spotlight key={pointed.n} what={pointed.what} onDone={() => setPointed(null)} t={t} />}
      {terminalOpen && (
        <Suspense fallback={null}>
          <TerminalPanel onClose={() => setTerminalOpen(false)} onSettings={() => openSettings({ page: 'look', tab: 'terminal' })} onAskAi={(ref) => askAi(ref)} t={t} />
        </Suspense>
      )}
      {!focusProperties && !visible.visual && !visible.code && barVisible && statusBar}
      {!barVisible && <span role="status" className="sr-only">{statusMsg}</span>}

      {barMenu && (
        <ContextMenu
          {...barMenu}
          items={[
            { label: t.settings.showNames, checked: paneLabels === 'on', onClick: () => setPaneLabels(paneLabels === 'on' ? 'off' : 'on') },
            { label: t.settings.openPanels, icon: <Settings aria-hidden />, dividerBefore: true, onClick: () => openSettings({ page: 'look', tab: 'panels' }) },
          ]}
          onClose={() => setBarMenu(null)}
        />
      )}

      {drawerOpen && report && (
        <DiagnosticsDrawer
          key={`check:${report.path}`}
          state={diagnostics}
          onClose={() => setDrawerOpen(false)}
          onSelect={showElement}
          nameOf={chipName}
          referenceOf={(id) => elementReference(report, id)}
          onFix={(refs, request) => {
            setDrawerOpen(false);
            askFix(refs, request);
          }}
          lang={lang}
          t={t}
        />
      )}
      {versionsOpen && report && (
        <Suspense fallback={null}>
          <VersionsDialog
            key={report.path}
            report={report}
            dirty={isDirty}
            lang={lang}
            t={t}
            onReady={applyTyped}
            onRestore={restoreVersion}
            onSave={() => handleSave()}
            onReload={() => requestOpen(report.path)}
            onCommand={(command) => {
              setVersionsOpen(false);
              void typeCommand(command);
            }}
            onSettings={() => {
              setVersionsOpen(false);
              openSettings({ page: 'versions' });
            }}
            onClose={() => setVersionsOpen(false)}
          />
        </Suspense>
      )}
      {settingsOpen && (
        <SettingsDialog
          place={settingsPlace}
          onPlace={setSettingsPlace}
          onClose={() => setSettingsOpen(false)}
          defaultDir={defaultWorkspaceDir}
          birtVersion={birtVersion}
          reportName={report?.fileName}
          onNewBirt={(template) => {
            setSettingsOpen(false);
            setNewBirt({ template });
          }}
          axelorTour={axelor.forWorkspaceUi}
          onTour={(id, from) => {
            setSettingsOpen(false);
            openTour(id, from);
          }}
          t={t}
        />
      )}

      <TrustDialog t={t} reportPath={report?.path} reportRevision={report?.revision} visit={visit} />

      {reward && <TourReward result={reward} axelor={axelor.forWorkspaceUi} t={t} onDismiss={dismissReward} onStart={setTour} />}
      {tour ? (
        <TourGuide
          key={tour}
          tour={tour}
          from={tourFrom}
          onFinish={(id) => {
            const result = finishTour(id, axelor.forWorkspaceUi);
            setCompletedTours(result.done);
            setReward(result);
          }}
          hasReport={report !== null}
          hasPdf={Boolean(preview?.hasPdf)}
          pdfBusy={Boolean(preview?.busy)}
          onClose={() => {
            setTour(null);
            setTourFrom(0);
          }}
          onRenderPdf={() => {
            if (format !== 'PDF') setFormat('PDF');
            askRender();
          }}
          onOpenDemo={() => void openDemoForTour(tour)}
          onOpenReport={() => {
            setTourAfterOpen({ id: tour, fromPath: report?.path ?? null });
            setTour(null);
            void openPicker();
          }}
          t={t}
        />
      ) : (
        (report || engine !== 'starting') && !tourAfterOpen && !pickerOpen && !newBirt && !settingsOpen && <TourOffer onStart={openTour} onAnswer={refreshTours} still={visible.ai} axelor={axelor.forWorkspaceUi} t={t} />
      )}

      {searchFrom && <GlobalSearchDialog folders={savedFolders} dir={searchFrom.dir} onClose={() => setSearchFrom(null)} onPick={pickMatch} />}

      {newBirt && (
        <NewBirtDialog
          template={newBirt.template}
          folders={[...new Set([...reportFolders(savedFolders, defaultWorkspaceDir), ...recentFiles.map(folderOf)])]}
          onClose={() => {
            setNewBirt(null);
            setTourAfterOpen(null);
          }}
          onCreated={(path) => {
            setNewBirt(null);
            void requestOpen(path);
          }}
          t={t}
        />
      )}

      {pickerOpen && (
        <OpenReportDialog studio={studio} />
      )}

      {/* Unsaved changes, before opening another report */}
      {other && report && !leaving && (
        <Dialog
          title={t.takenOver.title}
          closeLabel={t.closeDialog}
          onClose={showOther}
          // Neither Escape nor the cross may lose what is typed
          closeDisabled={hasTyped}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => answer('back')}>
                {t.takenOver.back.replace('{name}', report.fileName)}
              </Button>
              {hasTyped && <Button variant="outline" size="sm" onClick={copyTyped}>{t.draftCopy}</Button>}
              <Button
                variant={hasTyped ? 'outline' : 'primary'}
                className={hasTyped ? 'text-destructive' : undefined}
                size="sm"
                autoFocus={!hasTyped}
                onClick={showOther}
              >
                {t.takenOver.show.replace('{name}', other)}
              </Button>
            </>
          }
        >
          <p>{fill(owner !== 'here' && owner.why === 'typed' ? t.takenOver.typedOn : t.takenOver.text, { other, mine: report.fileName })}</p>
          {hasTyped && <p className="mt-2 text-warning">{fill(t.takenOver.loses, { other, mine: report.fileName })}</p>}
        </Dialog>
      )}
      {leaving && report && (
        <Dialog
          title={t.unsavedChanges}
          closeLabel={t.closeDialog}
          onClose={() => answer('cancel')}
          closeDisabled={saving}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => answer('cancel')}>
                {t.cancel}
              </Button>
              {lostInEngine && <Button variant="outline" size="sm" onClick={copyTyped}>{t.draftCopy}</Button>}
              <Button variant="outline" size="sm" className="text-destructive" disabled={saving} onClick={() => answer('discard')}>
                {t.discardAndOpen}
              </Button>
              {/* The engine does not have this report any more: there is nothing to save */}
              {(leaving.other || owner === 'here') && (
                <Button
                  variant="primary"
                  size="sm"
                  autoFocus
                  disabled={saving}
                  onClick={() => (leaving.other ? answer('saveOther') : answerSave())}
                >
                  {saving ? t.saving : leaving.next.close ? t.saveAndCloseReport : t.saveAndOpen}
                </Button>
              )}
            </>
          }
        >
          <p>{leaving.next.close ? fill(t.unsavedClosePrompt, { current: leaving.from }) : fill(t.unsavedOpenPrompt, { current: leaving.from, next: leaving.next.open.split('/').pop()! })}</p>
        </Dialog>
      )}

      {/* A save that would erase a file: the "save as" window comes back after "cancel" */}
      {renameAsk && (
        <Dialog
          title={renameAsk.left ? t.safety.renameRefusedTitle : renameAsk.uses ? t.styling.renameTitle : t.safety.renameTitle}
          closeLabel={t.closeDialog}
          onClose={() => setRenameAsk(null)}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => setRenameAsk(null)}>{renameAsk.left ? t.closeDialog : t.cancel}</Button>
              {!renameAsk.left && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    // First the answer: taking the question away says no
                    renameAsk.run().catch((e) => setErrorMsg(e.message));
                    setRenameAsk(null);
                  }}
                >
                  {t.safety.rename}
                </Button>
              )}
            </>
          }
        >
          {renameAsk.left ? (
            <p>
              {renameAsk.detail.ids?.length
                ? fill(t.safety.renameLeftIn, {
                    ids: renameAsk.detail.ids.map((id) => nameOfElement(id) || `#${id}`).join(', '),
                    name: renameAsk.detail.name,
                  })
                : fill(t.safety.renameLeft, { name: renameAsk.detail.name })}
            </p>
          ) : renameAsk.uses ? (
            <>
              <p>{fill(t.styling.renameTo, { old: renameAsk.detail.name, name: renameAsk.name })} {renameAsk.uses.count > 0 && t.styling.renameUses(renameAsk.uses.count)}</p>
              {renameAsk.uses.byName && <p className="mt-2 text-warning">{t.styling.renameByName}</p>}
            </>
          ) : (
            <>
              <p>{fill(t.safety.renameText, { old: renameAsk.detail.name, name: renameAsk.name, n: String(renameAsk.detail.ids.length) })}</p>
              <p className="mt-2 text-warning">{t.safety.renameWarning}</p>
            </>
          )}
        </Dialog>
      )}

      {deleteAsk && report && (
        <Dialog
          title={fill(t.safety.deleteTitle, { name: deleteAsk.detail.name })}
          closeLabel={t.closeDialog}
          onClose={() => setDeleteAsk(null)}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => setDeleteAsk(null)}>{t.cancel}</Button>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  setDeleteAsk(null);
                  if (deleteAsk.ids.length > 1) void handleDeleteMany(deleteAsk.ids, true);
                  else void handleDeleteElement(deleteAsk.ids[0], true);
                }}
              >
                {t.safety.deleteAnyway}
              </Button>
            </>
          }
        >
          <p>{t.safety.deleteText}</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {deleteAsk.detail.ids.slice(0, 12).map((id) => {
              const node = findNodeInReport(report, id);
              return <li key={id}>{id === report.id ? t.reportRoot : node ? elementName(t, node) : `#${id}`}</li>;
            })}
            {deleteAsk.detail.ids.length > 12 && <li>{fill(t.safety.andMore, { n: String(deleteAsk.detail.ids.length - 12) })}</li>}
          </ul>
        </Dialog>
      )}

      {newPage && report && (
        <NewPageDialog
          pages={report.masterPages}
          like={newPage.like}
          from={((node) => node && { id: node.id, label: elementName(t, node) })(newPage.from != null ? findNodeInReport(report, newPage.from) : null) || undefined}
          onCreate={handleNewPage}
          onClose={() => setNewPage(null)}
          t={t}
        />
      )}

      {pasteMissing && (
        <Dialog
          title={t.safety.notPastedTitle}
          closeLabel={t.closeDialog}
          onClose={() => setPasteMissing(null)}
          className="max-w-md"
          footer={<Button variant="ghost" size="sm" autoFocus onClick={() => setPasteMissing(null)}>{t.closeDialog}</Button>}
        >
          <p>{t.safety.notPastedText}</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {Object.entries(pasteMissing).map(([kind, names]) => (
              <li key={kind}>{fill(t.safety.missingLine, { kind: t.safety.missing[kind as keyof PasteMissing], names: names.join(', ') })}</li>
            ))}
          </ul>
          <p className="mt-2">{t.safety.notPastedHint}</p>
        </Dialog>
      )}

      {ask?.kind === 'overwrite' && report && (
        <Dialog
          title={ask.code === 'FILE_CHANGED' ? t.fileChangedTitle : t.fileExistsTitle}
          closeLabel={t.closeDialog}
          onClose={() => answer('cancel')}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => answer('cancel')}>
                {t.cancel}
              </Button>
              {ask.code === 'FILE_CHANGED' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  onClick={() => {
                    void reload();
                  }}
                >
                  {t.reloadFromDisk}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                disabled={saving}
                onClick={() => answerSave()}
              >
                {ask.code === 'FILE_CHANGED' ? t.overwrite : t.replace}
              </Button>
            </>
          }
        >
          <p className="break-words">
            {(ask.code === 'FILE_CHANGED' ? t.fileChangedPrompt : t.fileExistsPrompt).replace(
              '{name}',
              () => (ask.target ?? report.path).split('/').pop()!,
            )}
          </p>
          {ask.code === 'FILE_CHANGED' && <p className="mt-2 text-muted-foreground">{t.reloadLosesChanges}</p>}
        </Dialog>
      )}

      {/* The report needs a later BIRT than the one its file was made for */}
      {ask?.kind === 'version' && report && (
        <Dialog
          title={t.versionTitle}
          closeLabel={t.closeDialog}
          onClose={() => answer('cancel')}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => answer('cancel')}>
                {t.cancel}
              </Button>
              {(ask.need.keepable ? (['keep', 'raise'] as const) : (['raise'] as const)).map((version) => (
                <Button
                  key={version}
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => answerSave(version)}
                >
                  {(version === 'keep' ? t.versionKeep : t.versionRaise).replace(
                    '{version}',
                    version === 'keep' ? ask.need.from : ask.need.to,
                  )}
                </Button>
              ))}
            </>
          }
        >
          <p className="break-words">
            {(ask.need.features.length > 0 ? t.versionFeatures : t.versionTooOld)
              .replace('{list}', () => ask.need.features.join(', '))
              .replace('{from}', ask.need.from || '?')}
          </p>
          <p className="mt-2 text-muted-foreground">
            {t.versionRaiseEffect.replace('{version}', ask.need.to).replace('{birt}', ask.need.birt)}
            {ask.need.keepable && ` ${t.versionKeepEffect.replace('{version}', ask.need.from)}`}
          </p>
        </Dialog>
      )}

      {saveAs && ask?.kind !== 'overwrite' && ask?.kind !== 'version' && (
        <SaveAsDialog studio={studio} />
      )}
      {outsideAsks[0] && (
        <div className="fixed bottom-10 right-4 z-[70] w-96 max-w-[calc(100*var(--vw)-2rem)] space-y-1 rounded-card border border-border bg-background p-2 shadow-lg">
          <div className="px-1 text-detail text-muted-foreground">{t.aiAskExternal}</div>
          <ApprovalCard
            key={outsideAsks[0].id}
            approval={outsideAsks[0]}
            t={t}
            onAnswer={(decision) => {
              const { id } = outsideAsks[0];
              api.chatApprove(id, decision).catch(() => {}).finally(() => setOutsideAsks((all) => all.filter((a) => a.id !== id)));
            }}
          />
        </div>
      )}

      {/* The desktop window wants to close: above every other window. Cancel works while a save hangs */}
      {quitting && (
        <Dialog
          title={t.unsavedChanges}
          closeLabel={t.closeDialog}
          onClose={() => answerQuit(false)}
          closeOnBackdrop={false}
          className="max-w-md"
          layer="z-[90]"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus={quitting.formula} onClick={() => answerQuit(false)}>{t.cancel}</Button>
              <Button variant="outline" size="sm" className="text-destructive" onClick={() => answerQuit(true)}>{t.discardAndOpen}</Button>
              {owner === 'here' && !quitting.formula && (
                <Button variant="primary" size="sm" autoFocus disabled={saving} onClick={async () => answerQuit(await handleSave())}>
                  {saving ? t.saving : t.saveAndCloseReport}
                </Button>
              )}
            </>
          }
        >
          <p>{fill(quitting.formula ? t.unsavedFormulaPrompt : t.unsavedQuitPrompt, { current: quitting.name })}</p>
        </Dialog>
      )}
    </div>
    </ExpressionBuilder>
  );
}
