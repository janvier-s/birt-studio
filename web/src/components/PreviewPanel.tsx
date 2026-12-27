import { getSetting, useSetting } from '../lib/settings';
import { useCallback, useEffect, useRef, useState } from 'react';
import { printPdf, type PrintResult } from '../lib/print-pdf';
import { ChevronDown, ChevronUp, RefreshCw, Download, ExternalLink, FileText, Globe, MoreHorizontal, SlidersHorizontal, SquareDashedMousePointer, MessageSquareText, Contrast, Search, PanelLeft, Printer, Database, Zap, Sparkles, Settings, Sheet, Accessibility, AppWindow, ListTree, Presentation, SquareSplitHorizontal } from 'lucide-react';
import { extraText } from '../lib/extra-text';
import { previewExtrasText } from '../lib/preview-extras-text';
import { usePreviewShare } from '../lib/preview-share';
import type { PreviewSnapshot } from '../lib/preview-channel';
import { tellDone } from '../lib/notify-done';
import { ConnectionsDialog, connectionText, readOnlyMessage, useConnections } from './Connections';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { Menu, withKeys, type MenuEntry } from './ui/menu';
import { actionFor, useKeys } from '../lib/shortcuts';
import { EmptyState } from './ui/empty';
import { HtmlZoom, contentWidth } from './HtmlZoom';
import { Dialog } from './ui/dialog';
import { InlineAlert } from './ui/inline-alert';
import { Spinner } from './ui/spinner';
import { logEvent } from '../lib/log';
import { askTrust } from '../lib/trust';
import { isOwnAddress } from '../lib/page-key';
import { cn } from '../lib/cn';
import { renderProblem } from '../lib/plain-error';
import { problemsOf, type RenderProblem } from '../lib/render-problems';
import { renderText } from '../lib/render-text';
import { RenderProblems } from './RenderProblems';
import { RenderEnded, RenderProgress } from './RenderProgress';
import { stageOf, type RenderEnd } from '../lib/render-stages';
import { api, type ApiError, type ParameterChoices, type WritingQueries } from '../api';
import { agreeToConnect, mayConnect } from '../lib/database';
import { fill } from '../lib/data-text';
import { ContextMenu } from './ContextMenu';
import { ParameterBar } from './preview/ParameterBar';
import { PreviewTextBar, type PickedText } from './PreviewTextBar';
import { PdfViewer, type PdfHandle } from './PdfViewer';
import { chartsAsPictures, elementIdFromInstance, stripInstanceIds } from '../lib/element-ref';
import { boxesOf, type PdfArea } from '../lib/pdf-areas';
import { isPdfNote, nextNumber, noteRef, placeOf, spotOf, withFindings, type Note, type Rect, type Spot } from '../lib/annotations';
import type { ChatRef } from '../lib/chat-refs';
import { hoveredFrom, onHover } from '../lib/hover';
import { multiText } from '../lib/multi-annot-text';
import { NoteComposer, NotesPanel } from './PdfNotes';
import { useReportNotes } from './ReportNotes';
import { ReviewDialog, ReviewStatus, useReview } from './PdfReview';
import type { ReviewAgent } from '../lib/pdf-review';
import { reviewText } from '../lib/review-text';
import { answered, keepParams, keptParams, missingParameter, startingParams } from '../lib/preview';
import type { ElementNode, ParamValue } from '../types';
import type { Messages } from '../i18n';
import { addDownloadedFonts } from '../lib/font-library';


export type OutputFormat = 'PDF' | 'HTML';
/** Made to be downloaded, not shown. PDFUA: a PDF for screen readers, whatever the setting of the preview says */
export type OfficeFormat = 'DOCX' | 'XLSX' | 'PPTX' | 'PDFUA';

/** What the top bar and the status bar show of the preview */
export interface PreviewState {
  busy: boolean;
  error: string;
  rendered: boolean;
  hasPdf: boolean;
  download: (() => void) | null;
  /** Makes a Word, Excel, PowerPoint or accessible PDF file with the values of the preview, and downloads it */
  exportAs: (format: OfficeFormat) => void;
}

interface Props {
  /** The app is dark: the pages can follow */
  appDark: boolean;
  onSettings: () => void;
  format: OutputFormat;
  onFormatChange: (format: OutputFormat) => void;
  autoRender: boolean;
  onAutoRenderChange: (value: boolean) => void;
  /** Set by the Render button of the top bar, cleared once taken */
  renderAsked: boolean;
  onRenderTaken: () => void;
  onState: (state: PreviewState | null) => void;
  renderVersion: number;
  reportPath?: string;
  reportName?: string;
  parameters: ElementNode[];
  /** The name shown for an element, or null when the report no longer has it */
  nameOf: (id: number) => string | null;
  dataSets: ElementNode[];
  /** The databases the report reads: nothing is rendered by itself until the user agreed to connect */
  databases: string[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onSendReference: (id: number) => void;
  /** The link of an element for the AI, or null when the report no longer has it */
  referenceOf: (id: number) => string | null;
  /** Changes each time the selected element must come into view */
  revealAsked: number;
  /** Points the AI chat at text selected in the preview */
  onAskText: (text: string, id: number | null) => void;
  /** Sends errors of the preview to the AI, with what to do */
  onFix: (refs: ChatRef[], request: string) => void;
  onOpenScript: (id: number, place: { name: string; line: number }) => void;
  onFonts: () => void;
  /** The text of an element, when it is written in the report and can be typed over */
  textOf: (id: number) => string | null;
  onEditText: (id: number, text: string) => Promise<void>;
  t: Messages;
}

/** `own`: an address made for this download only */
function saveFile(url: string, name: string, own = false) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  if (own) setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PreviewPanel({ appDark, onSettings, format, onFormatChange, autoRender, onAutoRenderChange, renderAsked, onRenderTaken, onState, renderVersion, reportPath, reportName, parameters, nameOf, dataSets, databases, selectedId, onSelect, onSendReference, referenceOf, revealAsked, onAskText, onFix, onOpenScript, onFonts, textOf, onEditText, t }: Props) {
  const [paramValues, setParamValues] = useState<Record<string, ParamValue>>({});
  const [showParams, setShowParams] = useState(false);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState<{ id: string; since: number; format: string } | null>(null);
  /** The last render, when it gave nothing: where it ended */
  const [ended, setEnded] = useState<{ at: number; end: RenderEnd; format: string } | null>(null);
  /** The last stage the engine told */
  const reached = useRef(0);
  const runningId = useRef('');
  const [renderMs, setRenderMs] = useState<number | null>(null);
  const [errors, setErrors] = useState<string>('');
  const [problems, setProblems] = useState<RenderProblem[]>([]);
  // The last render failed: the pages on screen are those of the one before
  const [failed, setFailed] = useState(false);
  const [detail, setDetail] = useState(false);
  const [missingFonts, setMissingFonts] = useState<string[]>([]);
  // Said once per report and list of fonts
  const [fontsHidden, setFontsHidden] = useState('');
  const [renderLocale] = useSetting('renderLocale');
  const [renderTimeZone] = useSetting('renderTimeZone');
  const [renderedAt, setRenderedAt] = useState<Date | null>(null);
  // The parameters the report was missing. They stay in place while they are typed.
  const [needed, setNeeded] = useState<string[]>([]);
  const [otherParams, setOtherParams] = useState(false);
  const [pdf, setPdf] = useState<{ url: string; areas: PdfArea[] } | null>(null);
  const pdfUrl = pdf?.url ?? null;
  /** The last PDF of this report, and the one before it, to compare them */
  const lastPdf = useRef<Blob | null>(null);
  const [previousPdf, setPreviousPdf] = useState<Blob | null>(null);
  const [comparing, setComparing] = useState(false);
  const [outlineSize, setOutlineSize] = useState(0);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<PreviewSnapshot | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [accessibleSetting] = useSetting('pdfAccessible');
  const accessible = format === 'PDF' && accessibleSetting === 'on';
  const htmlFrame = useRef<HTMLIFrameElement>(null);
  const [htmlWidth, setHtmlWidth] = useState(0);
  const [html, setHtml] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);
  const [picked, setPicked] = useState<PickedText | null>(null);
  const forget = useCallback(() => setPicked(null), []);
  useEffect(forget, [format, renderVersion]);
  const renderSeq = useRef(0);
  const [pages, setPages] = useState<{ current: number; total: number } | null>(null);
  const viewer = useRef<PdfHandle>(null);
  const keys = useKeys();
  const [searching, setSearching] = useState(false);
  const all = useReportNotes();
  const { notes } = all;
  const [annotating, setAnnotating] = useState(false);
  const [listing, setListing] = useState(false);
  const [draft, setDraft] = useState<Spot | null>(null);
  const [activeNote, setActiveNote] = useState<string | null>(null);
  useEffect(() => {
    setAnnotating(false);
    setDraft(null);
    setActiveNote(null);
    setComparing(false);
  }, [reportPath, format]);
  // New pages while a note is being written: its zone follows
  useEffect(() => setDraft((old) => {
    const place = old && pdf && placeOf(old, pdf.areas, Infinity);
    return place ? { ...old, ...place } : null;
  }), [pdf]);
  useEffect(() => {
    if (!annotating || draft || all.writing) return;
    const stop = (e: KeyboardEvent) => e.key === 'Escape' && setAnnotating(false);
    window.addEventListener('keydown', stop);
    return () => window.removeEventListener('keydown', stop);
  }, [annotating, draft, all.writing]);
  const pdfNotes = notes.filter(isPdfNote);
  const places = new Map(pdfNotes.map((note) => [note.id, pdf && placeOf(note, pdf.areas, pages?.total ?? Infinity)]));
  const marks = pdfNotes.flatMap((note) => {
    const place = places.get(note.id);
    return place && note.state !== 'done' ? [{ id: note.id, n: note.n, state: note.state, by: note.by, ...place }] : [];
  });
  const openNotes = notes.filter((note) => note.state !== 'done').length;
  const labelOf = (spot: Spot) => `${spot.element == null ? t.notes.emptyPlace : nameOf(spot.element) ?? t.notes.emptyPlace} · ${t.notes.page(spot.page)}`;
  const copiesOf = (spot: Spot) => (spot.element == null || !pdf ? 0 : boxesOf(pdf.areas, spot.element).length);
  async function editNotes(change: (all: Note[]) => Note[]) {
    const saved = await all.change(change);
    if (!saved) setListing(true);
    return saved;
  }
  async function sendNotes(chosen: Note[]) {
    await all.send(chosen);
    // Room for the PDF: the chat opens beside it
    setListing(false);
  }
  // A note of the PDF is sent from any panel, with its picture while the PDF is here
  useEffect(() => {
    all.pdf.current = async (note) => {
      const place = pdf && placeOf(note, pdf.areas, pages?.total ?? Infinity);
      const picture = place ? await viewer.current?.picture(place.page, place.rect).catch(() => undefined) : undefined;
      return noteRef(note, { report: reportPath!, place, copies: copiesOf(note), reference: referenceOf, picture });
    };
    return () => {
      all.pdf.current = null;
    };
  });
  // Asked from the list of another panel, maybe before the pages are ready
  useEffect(() => {
    const { asked } = all;
    if (!asked || format !== 'PDF' || !isPdfNote(asked) || !pdf || !pages) return;
    all.taken();
    const place = placeOf(asked, pdf.areas, pages.total);
    setActiveNote(asked.id);
    if (place) viewer.current?.showZone(place.page, place.rect);
  }, [all.asked, format, pdf, pages !== null]);
  async function addNote(spot: Spot, text: string, send: boolean) {
    const id = crypto.randomUUID();
    const saved = await editNotes((all) => [...all, { ...spot, id, n: nextNumber(all), label: labelOf(spot), text, state: 'open' }]);
    const note = saved?.find((one) => one.id === id);
    if (!note) return;
    setDraft(null);
    setActiveNote(id);
    if (send) {
      setAnnotating(false);
      await sendNotes([note]);
    }
  }
  const review = useReview(reportPath);
  const [reviewAsked, setReviewAsked] = useState(false);
  const reviewing = review.state?.step === 'running';
  /** The notes point at the PDF the AI read, even when a new one was made meanwhile */
  function startReview(agent: ReviewAgent, numbers: number[]) {
    setReviewAsked(false);
    const areas = pdf?.areas ?? [];
    void review.start(agent, numbers, async (page, picture) => viewer.current?.sheet(page, picture), async (findings) => {
      const found = findings.map(({ page, rect, text }) => {
        const spot = spotOf(areas, page, rect);
        return { ...spot, text, label: labelOf(spot) };
      });
      const saved = await editNotes((all) => withFindings(all, found, numbers, () => crypto.randomUUID(), (note) => placeOf(note, areas, Infinity)?.page ?? note.page));
      if (saved && found.length) setListing(true);
      return saved !== null;
    });
  }
  function annotateElement(id: number) {
    const boxes = boxesOf(pdf?.areas ?? [], id);
    const area = boxes.find((a) => a[0] === pages?.current) ?? boxes[0];
    if (!area) return;
    const rect: Rect = [area[2], area[3], area[4], area[5]];
    setDraft({ page: area[0], rect, element: id, copy: boxes.indexOf(area), offset: [0, 0, area[4], area[5]], under: [] });
    viewer.current?.showZone(area[0], rect);
  }
  const [darkSetting, setDark] = useSetting('pdfDark');
  const dark = darkSetting === 'on' || (darkSetting === 'follow' && appDark);
  const [printNote, setPrintNote] = useState<Exclude<PrintResult, 'dialog'> | null>(null);
  async function print() {
    if (!pdfUrl) return;
    setPrintNote(null);
    const result = await printPdf(pdfUrl, (reportName || 'report').replace(/\.[^.]+$/, ''));
    if (result !== 'dialog') setPrintNote(result);
  }
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  const toggleDark = () => {
    setDark(dark ? 'off' : 'on');
  };
  const delayed = useRef<number>(undefined);
  // The HTML page keeps its listeners while the app changes
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const shownReport = useRef<string | undefined>(undefined);
  // Why a change was not rendered by itself
  const [paused, setPaused] = useState<'pausedStopped' | 'pausedOff' | 'pausedDatabase' | 'pausedWrites' | 'pausedTrust' | null>(null);
  // Queries that change the database wait for an answer, at every render
  const [writes, setWrites] = useState<(WritingQueries & { format: OutputFormat | OfficeFormat }) | null>(null);
  // Read by the delayed render, which must not use the values of the previous report
  const [saved, setSaved] = useConnections(reportPath);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const paramsRef = useRef<Record<string, ParamValue>>({});
  // The chosen connection refuses this BIRT: another try would say the same
  const [refusal, setRefusal] = useState('');
  const refused = !!errors && errors === refusal;
  const missingParam = missingParameter(errors);

  function updateParams(next: Record<string, ParamValue>) {
    paramsRef.current = next;
    setParamValues(next);
  }

  function typeParam(name: string, value: ParamValue) {
    updateParams(answered(parameters, paramsRef.current, name, value));
    if (reportPath) keepParams(reportPath, parameters, paramsRef.current);
  }

  function showPdf(url: string | null, areas: PdfArea[] = []) {
    if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
    prevUrlRef.current = url;
    setPdf(url ? { url, areas } : null);
    if (!url) setPages(null);
  }

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) {
        URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const sameReport = shownReport.current === reportPath;
    updateParams(startingParams(parameters, sameReport ? paramsRef.current : keptParams(reportPath, parameters), true));
    if (sameReport) return;
    // Never leave the pages of another report on screen
    shownReport.current = reportPath;
    renderSeq.current++;
    stop(runningId.current);
    runningId.current = '';
    showPdf(null);
    lastPdf.current = null;
    setPreviousPdf(null);
    setSnapshot(null);
    setHtml(null);
    setErrors('');
    setFailed(false);
    setRenderedAt(null);
    setNeeded([]);
    setWrites(null);
    setPaused(null);
    setEnded(null);
    setRenderMs(null);
    setLoading(false);
  }, [parameters, reportPath]);

  // ---- The lists that a query gives ----

  const queryLists = parameters.filter((p) => p.list);
  const [lists, setLists] = useState<Record<string, ParameterChoices>>({});
  const [readingLists, setReadingLists] = useState(false);
  /** The database or the report must first be agreed to */
  const [listsWait, setListsWait] = useState(false);
  const listSeq = useRef(0);
  // The answers that a list can depend on: the others do not read the lists again
  const drivers = parameters.filter((p) => parameters.some((q) => q.after === p.name) || dataSets.some((d) => d.inputParameters?.includes(p.name || '') && queryLists.some((q) => q.list!.dataSet === d.name)));
  const listsKey = JSON.stringify([reportPath, saved.chosen, renderVersion, queryLists.map((p) => [p.name, p.list, p.after]), drivers.map((p) => [p.name, paramValues[p.name || '']])]);

  async function readLists(askedByUser: boolean) {
    const seq = ++listSeq.current;
    if (askedByUser && reportPath) agreeToConnect(reportPath, databases);
    if (!mayConnect(reportPath || '', databases)) {
      setListsWait(true);
      return;
    }
    setListsWait(false);
    setReadingLists(true);
    try {
      const res = await api.parameterChoices(paramsRef.current);
      if (seq === listSeq.current) setLists(res.lists);
    } catch (e: any) {
      if (seq !== listSeq.current) return;
      const trust = (e as ApiError).code === 'REPORT_TRUST';
      if (trust && askedByUser) askTrust(e, () => void readLists(true));
      if (trust) setListsWait(true);
      else setLists(Object.fromEntries(queryLists.map((p) => [p.name, { choices: [], error: e.message }])));
    } finally {
      if (seq === listSeq.current) setReadingLists(false);
    }
  }

  useEffect(() => {
    listSeq.current++;
    if (!showParams || !queryLists.length) {
      setReadingLists(false);
      return;
    }
    const wait = window.setTimeout(() => void readLists(false), 250);
    return () => clearTimeout(wait);
  }, [showParams, listsKey]);

  useEffect(() => setLists({}), [reportPath]);

  /** Asked by the user, unlike the renders that follow a change */
  function renderNow() {
    if (reportPath) agreeToConnect(reportPath, databases);
    // The same agreement lets the lists be read
    if (showParams && listsWait) void readLists(false);
    void runRender(format);
  }

  /** Its work is not wanted any more: the engine is free for the next one */
  function stop(id: string) {
    if (id) void api.stopRender(id).catch(() => {});
  }

  /** What the last render was made from */
  const rendered = useRef('');

  function exportAs(target: OfficeFormat) {
    if (reportPath) agreeToConnect(reportPath, databases);
    void runRender(target);
  }

  async function runRender(targetFormat: OutputFormat | OfficeFormat = format, acceptWrites?: string, askedByUser = true) {
    const office = targetFormat !== 'PDF' && targetFormat !== 'HTML';
    const engineFormat = targetFormat === 'PDFUA' ? 'PDF' : targetFormat;
    // The engine makes one file at a time: a preview on its way starts again after this one
    const interrupted = office && loading;
    const since = Date.now();
    const seq = ++renderSeq.current;
    clearTimeout(delayed.current);
    stop(runningId.current);
    const id = crypto.randomUUID();
    runningId.current = id;
    setRunning({ id, since: Date.now(), format: engineFormat });
    setEnded(null);
    reached.current = 0;
    setLoading(true);
    setPaused(null);
    setWrites(null);
    if (!office) rendered.current = `${targetFormat} ${renderVersion} ${renderLocale} ${renderTimeZone} ${accessible}`;
    try {
      const res = await api.render(engineFormat, paramsRef.current, acceptWrites, id, {
        ...(renderLocale !== 'auto' && { locale: renderLocale }),
        ...(renderTimeZone !== 'auto' && { timeZone: renderTimeZone }),
        ...(targetFormat === 'XLSX' && getSetting('excelSheets') === 'one' && { singleSheet: true }),
        ...((targetFormat === 'PDFUA' || (targetFormat === 'PDF' && accessible)) && { pdfUa: true, appLocale: document.documentElement.lang === 'fr' ? 'fr-FR' : 'en-US' }),
      });
      // A newer render has started: ignore this late answer
      if (seq !== renderSeq.current) {
        if (res.pdfUrl) URL.revokeObjectURL(res.pdfUrl);
        return;
      }
      tellDone(extraText().settings.renderDone, since, reportName);
      if (!office) setRenderMs(res.renderMs);
      logEvent(res.errors ? 'warning' : 'info', fill(res.errors ? t.journal.renderedErrors : t.journal.rendered, { format: res.format, ms: String(Math.round(res.renderMs)) }), res.errors || undefined);
      setErrors(res.errors);
      setProblems(res.problems);
      const file = office ? res.file ?? res.pdf : null;
      if (file) {
        if (res.pdfUrl) URL.revokeObjectURL(res.pdfUrl);
        saveFile(URL.createObjectURL(file), targetFormat === 'PDFUA' ? `${baseName}-accessible.pdf` : `${baseName}.${res.format.toLowerCase()}`, true);
        if (interrupted) void runRender(format, undefined, false);
        return;
      }
      setMissingFonts(res.missingFonts);
      setFailed(false);
      setDetail(false);
      setRenderedAt(new Date());
      // The form that opened by itself makes room for the pages
      if (needed.length) {
        setNeeded([]);
        setShowParams(false);
      }
      if (targetFormat === 'PDF') {
        showPdf(res.pdfUrl, res.areas);
        setHtml(null);
        setPreviousPdf(lastPdf.current);
        lastPdf.current = res.pdf;
        setSnapshot({ report: reportName ?? '', format: 'PDF', pdf: res.pdf ?? undefined, at: Date.now() });
      } else {
        const page = res.html && chartsAsPictures(res.html);
        setHtml(page);
        showPdf(null);
        setSnapshot({ report: reportName ?? '', format: 'HTML', html: page ?? undefined, at: Date.now() });
      }
    } catch (e: any) {
      if (seq !== renderSeq.current) return;
      const { code, detail: asked, phase } = e as ApiError;
      const at = phase ? stageOf(phase as Parameters<typeof stageOf>[0]) : reached.current;
      if (code === 'DDL_BLOCKED' && asked) {
        setErrors('');
        if (askedByUser) setWrites({ ...(asked as unknown as WritingQueries), format: targetFormat });
        setPaused('pausedWrites');
        return;
      }
      if (code === 'RENDER_STOPPED') {
        setErrors('');
        setPaused('pausedStopped');
        // The pages on screen are still those of the report
        if (office) setPaused(null);
        else setEnded({ at, end: 'stopped', format: targetFormat });
        return;
      }
      if (code === 'REPORT_TRUST') {
        setErrors('');
        if (askedByUser) askTrust(e, () => void runRender(targetFormat, acceptWrites));
        setPaused('pausedTrust');
        return;
      }
      const message = code === 'READ_ONLY_CONNECTION' ? await readOnlyMessage() : e.message || 'Render failed';
      if (seq !== renderSeq.current) return;
      setRefusal(code === 'READ_ONLY_CONNECTION' ? message : '');
      setErrors(message);
      setProblems(code === 'READ_ONLY_CONNECTION' ? [] : problemsOf(e));
      tellDone(extraText().settings.renderFailed, since, reportName);
      const missing = missingParameter(message);
      if (!office) {
        setMissingFonts([]);
        setFailed(true);
        setRenderMs(null);
      }
      if (!missing && !office) setEnded({ at, end: 'failed', format: targetFormat });
      if (missing) {
        setNeeded(parameters.map((p) => p.name || '').filter((name) => name === missing || (!paramsRef.current[name] && parameters.some((p) => p.name === name && p.isRequired))));
        setShowParams(true);
      }
    } finally {
      if (runningId.current === id) runningId.current = '';
      if (seq === renderSeq.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (renderVersion === 0) return;
    if (!autoRender) {
      if (rendered.current && rendered.current !== `${format} ${renderVersion} ${renderLocale} ${renderTimeZone} ${accessible}`) setPaused('pausedOff');
      return;
    }
    const why = dataSets.some((d) => d.hasDdlStatements) ? 'pausedWrites' : mayConnect(reportPath || '', databases) ? null : 'pausedDatabase';
    setPaused(why);
    if (why) return;
    delayed.current = window.setTimeout(() => runRender(format, undefined, false), Number(getSetting('autoRenderDelay')));
    return () => clearTimeout(delayed.current);
  }, [renderVersion, format, autoRender, renderLocale, renderTimeZone, accessible]);

  useEffect(() => {
    if (!renderAsked) return;
    onRenderTaken();
    renderNow();
  }, [renderAsked]);

  useEffect(() => {
    if (!revealAsked) return;
    viewer.current?.reveal();
    markHtml()?.[0]?.scrollIntoView({ block: 'center' });
  }, [revealAsked]);

  // ---- Notes and the pointer of the outline, in the HTML preview ----

  const htmlNotes = notes.filter((note) => note.surface === 'html' && note.state !== 'done');
  /** What the listeners of the HTML page read: they stay while the app changes */
  const htmlRef = useRef({ annotating, all, htmlNotes });
  htmlRef.current = { annotating, all, htmlNotes };
  const htmlElements = (id: number) =>
    [...(htmlFrame.current?.contentDocument?.querySelectorAll<HTMLElement>('[iid]') ?? [])].filter((el) => elementIdFromInstance(el.getAttribute('iid')) === id);
  /** From a place in the HTML page to one in the window */
  function inWindow(frame: HTMLIFrameElement, r: DOMRect) {
    const box = frame.getBoundingClientRect();
    const scale = box.width / frame.offsetWidth;
    return { left: box.left + r.left * scale, top: box.top + r.top * scale, bottom: box.top + r.bottom * scale };
  }
  const annotateHtmlRef = useRef(annotateHtml);
  annotateHtmlRef.current = annotateHtml;
  function annotateHtml(id: number, el?: Element | null) {
    const target = el ?? htmlElements(id)[0];
    if (htmlFrame.current && target) all.write({ surface: 'html', elementId: id }, inWindow(htmlFrame.current, target.getBoundingClientRect()));
  }

  /** The numbered pins, drawn in the page itself so that they scroll with it */
  function pinHtml() {
    const doc = htmlFrame.current?.contentDocument;
    if (!doc?.body) return;
    doc.querySelectorAll('[data-birt-studio-pin]').forEach((pin) => pin.remove());
    doc.body.style.cursor = htmlRef.current.annotating ? 'crosshair' : '';
    const colors = getComputedStyle(document.documentElement);
    const taken = new Map<number, number>();
    for (const note of htmlRef.current.htmlNotes) {
      if (note.surface !== 'html') continue;
      const first = htmlElements(note.elementId)[0];
      if (!first) continue;
      const nth = taken.get(note.elementId) ?? 0;
      taken.set(note.elementId, nth + 1);
      const at = first.getBoundingClientRect();
      const pin = doc.createElement('button');
      pin.type = 'button';
      pin.textContent = String(note.n);
      pin.title = note.text;
      pin.setAttribute('data-birt-studio-pin', note.id);
      Object.assign(pin.style, {
        position: 'absolute', left: `${Math.max(0, at.left + (doc.defaultView?.scrollX ?? 0) - 8 + nth * 22)}px`, top: `${Math.max(0, at.top + (doc.defaultView?.scrollY ?? 0) - 10)}px`,
        minWidth: '20px', height: '20px', padding: '0 4px', border: '0', borderRadius: '10px', font: '600 11px sans-serif', cursor: 'pointer', zIndex: '2147483647',
        background: colors.getPropertyValue('--kind-media'), color: colors.getPropertyValue('--background'),
      });
      doc.body.append(pin);
    }
  }
  useEffect(pinHtml, [notes, annotating, html, htmlWidth, appDark]);

  /** A dashed line around an element, never over the one of the selection */
  const hoveredHtml = useRef<HTMLElement[]>([]);
  function hoverHtml(found: HTMLElement[]) {
    for (const el of hoveredHtml.current) if (!el.hasAttribute('data-birt-studio-selected')) el.style.outline = '';
    hoveredHtml.current = found.filter((el) => !el.hasAttribute('data-birt-studio-selected'));
    const color = getComputedStyle(document.documentElement).getPropertyValue('--primary');
    for (const el of hoveredHtml.current) el.style.outline = `1px dashed ${color}`;
  }
  useEffect(() => {
    if (format !== 'HTML' || !html) return;
    hoveredHtml.current = [];
    const show = () => {
      const id = hoveredFrom('outline');
      hoverHtml(id === null ? [] : htmlElements(id));
    };
    return onHover(show);
  }, [format, html]);

  /** Asked from the list of the notes, maybe before the page is ready */
  function showAskedHtml() {
    const { asked, taken } = htmlRef.current.all;
    if (asked?.surface !== 'html') return;
    const [el] = htmlElements(asked.elementId);
    if (!el) return;
    taken();
    setActiveNote(asked.id);
    el.scrollIntoView({ block: 'center' });
  }
  useEffect(showAskedHtml, [all.asked, html]);

  // Outline the selected element in the HTML preview
  function markHtml() {
    const doc = htmlFrame.current?.contentDocument;
    if (!doc) return;
    for (const el of doc.querySelectorAll<HTMLElement>('[data-birt-studio-selected]')) {
      el.removeAttribute('data-birt-studio-selected');
      el.style.outline = '';
    }
    if (selectedId == null) return;
    const found = [...doc.querySelectorAll<HTMLElement>('[iid]')].filter(
      (el) => elementIdFromInstance(el.getAttribute('iid')) === selectedId,
    );
    for (const el of found) {
      el.setAttribute('data-birt-studio-selected', '');
      el.style.outline = `2px solid ${getComputedStyle(document.documentElement).getPropertyValue('--primary')}`;
    }
    return found;
  }

  useEffect(() => {
    const found = markHtml();
    const height = htmlFrame.current?.clientHeight || 0;
    const visible = found?.some((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < height;
    });
    const doc = htmlFrame.current?.contentDocument;
    if (found?.length && !visible) doc?.defaultView?.scrollBy({ top: found[0].getBoundingClientRect().top - height / 3 });
  }, [selectedId]);

  // Clicks in the HTML preview: find the report element behind the clicked spot
  function watchHtml(frame: HTMLIFrameElement) {
    const doc = frame.contentDocument;
    if (!doc) return;
    addDownloadedFonts(doc);
    markHtml();
    pinHtml();
    showAskedHtml();
    /** The printed box of a report element around a place of the page */
    const boxOf = (el: Element | null | undefined) => {
      let hit = el?.closest('[iid]') || null;
      while (hit && elementIdFromInstance(hit.getAttribute('iid')) == null) {
        hit = hit.parentElement?.closest('[iid]') || null;
      }
      return hit;
    };
    const idOf = (el: Element | null | undefined) => elementIdFromInstance(boxOf(el)?.getAttribute('iid'));
    const idAt = (e: MouseEvent) => idOf(e.target as Element | null);
    // The sandbox opens no window: the app opens the links of the report itself, web addresses only
    const followLink = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest('a[href], area[href]');
      if (!link || e.button > 1) return false;
      e.preventDefault();
      const href = link.getAttribute('href') || '';
      if (href.startsWith('#')) {
        const name = href.slice(1);
        const plain = name.replace(/(%[0-9a-f]{2})+/gi, (code) => { try { return decodeURIComponent(code); } catch { return code; } });
        (doc.getElementById(name) || doc.getElementById(plain) || doc.getElementsByName(plain)[0])?.scrollIntoView();
        return true;
      }
      const url = URL.canParse(href, doc.baseURI) ? new URL(href, doc.baseURI) : null;
      if (url && ['http:', 'https:', 'mailto:'].includes(url.protocol) && !isOwnAddress(url.href)) window.open(url, '_blank', 'noopener');
      return true;
    };
    doc.addEventListener('mousedown', () => {
      setMenu(null);
      setPicked(null);
    });
    doc.addEventListener('scroll', () => setPicked(null));
    // Once the browser has the final selection
    doc.addEventListener('mouseup', () => setTimeout(() => {
      const selection = doc.getSelection();
      const text = selection?.toString().replace(/\s+/g, ' ').trim();
      if (!selection?.rangeCount || !text || htmlRef.current.annotating) return;
      const range = selection.getRangeAt(0);
      const box = frame.getBoundingClientRect();
      const r = range.getBoundingClientRect();
      const scale = box.width / frame.offsetWidth;
      const id = idOf(range.startContainer.parentElement);
      if (id != null) selectRef.current(id);
      setPicked({ text, id, box: { left: box.left + r.left * scale, top: box.top + r.top * scale, bottom: box.top + r.bottom * scale, width: r.width * scale } });
    }));
    doc.addEventListener('auxclick', followLink);
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setAnnotating(false);
    });
    // While annotating, the element that a click would take
    doc.addEventListener('mouseover', (e) => {
      if (!htmlRef.current.annotating) return;
      const el = boxOf(e.target as Element | null);
      hoverHtml(el ? [el as HTMLElement] : []);
    });
    doc.addEventListener('mouseleave', () => htmlRef.current.annotating && hoverHtml([]));
    doc.addEventListener('click', (e) => {
      const { annotating: writes, all: { edit, writing }, htmlNotes: pinned } = htmlRef.current;
      const pin = (e.target as Element | null)?.closest('[data-birt-studio-pin]');
      if (pin) {
        const note = pinned.find((one) => one.id === pin.getAttribute('data-birt-studio-pin'));
        if (note) edit(note, inWindow(frame, pin.getBoundingClientRect()));
        return;
      }
      if (writes) {
        e.preventDefault();
        const at = idAt(e);
        if (at === null || writing) return;
        hoverHtml([]);
        annotateHtmlRef.current(at, boxOf(e.target as Element | null));
        return;
      }
      if (followLink(e)) return;
      const id = idAt(e);
      // Dragging selects text
      if (id == null || doc.getSelection()?.toString()) return;
      selectRef.current(id);
    });
    doc.addEventListener('contextmenu', (e) => {
      const id = idAt(e);
      if (id == null) return;
      e.preventDefault();
      selectRef.current(id);
      const box = frame.getBoundingClientRect();
      const scale = box.width / frame.offsetWidth;
      setMenu({ x: box.left + e.clientX * scale, y: box.top + e.clientY * scale, id });
    });
  }

  const openDetached = usePreviewShare({ report: reportName ?? '', status: loading ? 'rendering' : failed ? 'failed' : 'idle', snapshot });
  const detach = () => setPopupBlocked(!openDetached());

  const baseName = (reportName || 'report').replace(/\.[^.]+$/, '');

  function handleDownload() {
    if (format === 'PDF' && pdfUrl) saveFile(pdfUrl, `${baseName}.pdf`);
    else if (format === 'HTML' && html) saveFile(URL.createObjectURL(new Blob([stripInstanceIds(html)], { type: 'text/html;charset=utf-8' })), `${baseName}.html`, true);
  }

  const shownOutput = format === 'PDF' ? pdfUrl : html;
  // Pages left from an earlier render are to look at only
  const output = failed ? null : shownOutput;

  useEffect(() => {
    onState({ busy: loading, error: errors, rendered: Boolean(output), hasPdf: format === 'PDF' && Boolean(pdfUrl && output), download: output ? handleDownload : null, exportAs });
    // With the values and the languages of now
  }, [loading, errors, output, pdfUrl, format, reportName, reportPath, renderVersion, renderLocale, renderTimeZone, accessible, databases]);

  useEffect(() => () => onState(null), []);

  const officeEntries: MenuEntry[] = [
    { id: 'docx', label: `${t.download} ${extraText().export.word}`, icon: <FileText aria-hidden />, onSelect: () => exportAs('DOCX') },
    { id: 'xlsx', label: `${t.download} ${extraText().export.excel}`, icon: <Sheet aria-hidden />, onSelect: () => exportAs('XLSX') },
    { id: 'pptx', label: `${t.download} ${previewExtrasText().export.pptx}`, icon: <Presentation aria-hidden />, onSelect: () => exportAs('PPTX') },
    { id: 'pdfua', label: `${t.download} ${previewExtrasText().export.accessible}`, icon: <Accessibility aria-hidden />, onSelect: () => exportAs('PDFUA') },
  ];
  const entries: MenuEntry[] = [];
  const usedConnection = saved.connections.find((c) => c.id === saved.chosen);
  const [thumbsSetting, setThumbnails] = useSetting('pdfThumbs');
  // One strip at a time on the left of the pages
  const outline = outlineOpen && outlineSize > 0;
  const thumbnails = thumbsSetting === 'on' && !outline;
  const toggleThumbnails = () => {
    setOutlineOpen(false);
    setThumbnails(thumbnails ? 'off' : 'on');
  };
  const toggleOutline = () => setOutlineOpen(!outline);
  const outlineLabel = previewExtrasText().outline.toggle(outlineSize);
  const compareLabel = previewExtrasText().compare.toggle;
  const paramsLabel = `${t.params} (${parameters.length})`;
  const openTab = () => window.open(pdfUrl!, '_blank', 'noopener');
  // A narrow panel moves the icons of the header into the menu, grouped by scope
  if (parameters.length > 0) {
    entries.push({ id: 'params', label: paramsLabel, icon: <SlidersHorizontal aria-hidden />, checked: showParams, onSelect: () => setShowParams((v) => !v) });
  }
  entries.push({
    id: 'database', label: connectionText().menu, hint: usedConnection?.name ?? connectionText().own, icon: <Database aria-hidden />,
    onSelect: () => setConnectionsOpen(true),
  });
  if (format === 'PDF' && pdfUrl) {
    entries.push({ id: 'search', label: t.pdfSearch, shortcut: keys('searchPdf'), icon: <Search aria-hidden />, dividerBefore: true, onSelect: () => setSearching(true) });
    entries.push({ id: 'annotate', label: t.notes.region, icon: <SquareDashedMousePointer aria-hidden />, checked: annotating, onSelect: () => setAnnotating((v) => !v) });
    entries.push({ id: 'notes', label: `${t.notes.title} (${openNotes})`, icon: <MessageSquareText aria-hidden />, checked: listing, onSelect: () => setListing((v) => !v) });
    entries.push({ id: 'review', label: reviewText().open, icon: <Sparkles aria-hidden />, disabled: reviewing || !pages, onSelect: () => setReviewAsked(true) });
    entries.push({ id: 'thumbnails', label: t.pdfThumbnails, icon: <PanelLeft aria-hidden />, checked: thumbnails, dividerBefore: true, onSelect: toggleThumbnails });
    if (outlineSize > 0) entries.push({ id: 'outline', label: outlineLabel, icon: <ListTree aria-hidden />, checked: outline, onSelect: toggleOutline });
    entries.push({ id: 'compare', label: compareLabel, icon: <SquareSplitHorizontal aria-hidden />, checked: comparing, disabled: !previousPdf, onSelect: () => setComparing((v) => !v) });
    entries.push({ id: 'dark', label: t.pdfDark, icon: <Contrast aria-hidden />, checked: dark, onSelect: toggleDark });
  }
  if (format === 'HTML' && html) {
    entries.push({ id: 'annotate', label: multiText().notes.annotate, icon: <SquareDashedMousePointer aria-hidden />, checked: annotating, dividerBefore: true, onSelect: () => setAnnotating((v) => !v) });
    entries.push({ id: 'notes', label: `${t.notes.title} (${openNotes})`, icon: <MessageSquareText aria-hidden />, checked: listing, onSelect: () => setListing((v) => !v) });
  }
  if (output) {
    let exportFirst = true;
    const exportDivider = () => {
      const d = exportFirst;
      exportFirst = false;
      return d;
    };
    if (format === 'PDF' && pdfUrl) {
      entries.push({ id: 'print', label: t.pdfPrint, icon: <Printer aria-hidden />, shortcut: keys('print'), dividerBefore: exportDivider(), onSelect: () => void print() });
    }
    entries.push({ id: 'download', label: `${t.download} ${format}`, icon: <Download aria-hidden />, dividerBefore: exportDivider(), onSelect: handleDownload });
    entries.push(...officeEntries);
    if (format === 'PDF') {
      entries.push({ id: 'open', label: t.pdfOpenTab, icon: <ExternalLink aria-hidden />, dividerBefore: exportDivider(), onSelect: openTab });
    }
  }
  entries.push({ id: 'detach', label: previewExtrasText().detached.open, icon: <AppWindow aria-hidden />, dividerBefore: !output, onSelect: detach });
  // Under 340px the arrows leave the bar, under 240px the total too
  if (format === 'PDF' && pdf && pages) {
    entries.push({ id: 'page', label: `${t.previewPage} ${pages.current} / ${pages.total}`, disabled: true, dividerBefore: true, onSelect: () => {} });
    entries.push({ id: 'previous', label: t.pagePrevious, icon: <ChevronUp aria-hidden />, disabled: pages.current <= 1, onSelect: () => viewer.current?.goTo(pages.current - 1) });
    entries.push({ id: 'next', label: t.pageNext, icon: <ChevronDown aria-hidden />, disabled: pages.current >= pages.total, onSelect: () => viewer.current?.goTo(pages.current + 1) });
  }
  entries.push({ id: 'format-pdf', label: 'PDF', icon: <FileText aria-hidden />, checked: format === 'PDF', dividerBefore: true, onSelect: () => onFormatChange('PDF') });
  entries.push({ id: 'format-html', label: 'HTML', icon: <Globe aria-hidden />, checked: format === 'HTML', onSelect: () => onFormatChange('HTML') });
  entries.push({ id: 'auto', label: t.autoRender, icon: <Zap aria-hidden />, checked: autoRender, dividerBefore: true, onSelect: () => onAutoRenderChange(!autoRender) });
  entries.push({ id: 'settings', label: t.settings.openPreview, icon: <Settings aria-hidden />, dividerBefore: true, onSelect: onSettings });

  return (
    <div
      className="flex flex-col h-full bg-background min-w-0 @container focus:outline-none"
      tabIndex={-1}
      onKeyDown={(e) => {
        const action = actionFor(e.nativeEvent, 'preview');
        if ((action !== 'searchPdf' && action !== 'print') || format !== 'PDF' || !pdfUrl || (action === 'print' && !output)) return;
        e.preventDefault();
        if (action === 'searchPdf') setSearching(true);
        else void print();
      }}
    >
      <div role="toolbar" aria-label={t.previewBar} className="flex h-9 shrink-0 items-center gap-0.5 border-b border-border bg-background px-1 @min-[340px]:gap-1 @min-[340px]:px-2">
        {format === 'PDF' && pdfUrl && (
          <>
            <IconButton label={t.pdfThumbnails} pressed={thumbnails} className="hidden @min-[520px]:inline-flex" onClick={toggleThumbnails}>
              <PanelLeft aria-hidden />
            </IconButton>
            {outlineSize > 0 && (
              <IconButton label={outlineLabel} pressed={outline} className="hidden @min-[520px]:inline-flex" onClick={toggleOutline}>
                <ListTree aria-hidden />
              </IconButton>
            )}
            {(renderMs !== null || parameters.length > 0) && (
              <span aria-hidden className="mx-0.5 hidden h-4 w-px shrink-0 bg-border @min-[520px]:block" />
            )}
          </>
        )}
        {format === 'HTML' && (
          <Badge className="font-mono" title={t.previewHtmlTip}>HTML</Badge>
        )}
        {renderMs !== null && (
          <Badge tone={errors ? 'warning' : 'success'} className="hidden font-mono @min-[440px]:inline-flex">
            {(renderMs / 1000).toLocaleString(document.documentElement.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s
          </Badge>
        )}
        {parameters.length > 0 && (
          <>
            {(format === 'HTML' || renderMs !== null) && (
              <span aria-hidden className="mx-0.5 hidden h-4 w-px shrink-0 bg-border @min-[560px]:block" />
            )}
            <IconButton label={paramsLabel} pressed={showParams} className="hidden @min-[560px]:inline-flex" onClick={() => setShowParams((v) => !v)}>
              <SlidersHorizontal aria-hidden />
            </IconButton>
          </>
        )}
        <span className="flex-1" />
        {format === 'PDF' && pdf && pages && (
          <div className="flex shrink-0 items-center">
            <IconButton label={t.pagePrevious} className="hidden @min-[340px]:inline-flex" disabled={pages.current <= 1} onClick={() => viewer.current?.goTo(pages.current - 1)}>
              <ChevronUp aria-hidden />
            </IconButton>
            <span className="flex items-center gap-1 whitespace-nowrap px-1 font-mono text-detail" data-testid="pdf-page-count">
              <input
                aria-label={t.previewPage}
                title={`${t.previewPage} / ${pages.total}`}
                inputMode="numeric"
                className="h-6 w-8 rounded-control border border-border bg-field text-center focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring"
                value={pageDraft ?? String(pages.current)}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, ''))}
                onBlur={() => setPageDraft(null)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  const page = Math.min(pages.total, Math.max(1, Number(pageDraft) || pages.current));
                  viewer.current?.goTo(page);
                  setPageDraft(null);
                }}
              />
              <span className="hidden @min-[240px]:inline">/ {pages.total}</span>
            </span>
            <IconButton label={t.pageNext} className="hidden @min-[340px]:inline-flex" disabled={pages.current >= pages.total} onClick={() => viewer.current?.goTo(pages.current + 1)}>
              <ChevronDown aria-hidden />
            </IconButton>
          </div>
        )}
        {format === 'PDF' && pdfUrl && (
          <IconButton label={withKeys({ label: t.pdfSearch, shortcut: keys('searchPdf') })} pressed={searching} className="hidden @min-[240px]:inline-flex" onClick={() => setSearching((v) => !v)}>
            <Search aria-hidden />
          </IconButton>
        )}
        {((format === 'PDF' && pdfUrl) || (format === 'HTML' && html)) && (
          <div className="hidden shrink-0 items-center gap-0.5 @min-[400px]:flex">
            <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
            <IconButton label={format === 'HTML' ? multiText().notes.annotate : t.notes.region} pressed={annotating} onClick={() => setAnnotating((v) => !v)}>
              <SquareDashedMousePointer aria-hidden />
            </IconButton>
            <IconButton label={`${t.notes.title} (${openNotes})`} pressed={listing} className="relative" onClick={() => setListing((v) => !v)}>
              <MessageSquareText aria-hidden />
              {openNotes > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-kind-media px-0.5 text-[9px] font-semibold text-background">{openNotes}</span>}
            </IconButton>
            {format === 'PDF' && (
              <IconButton label={reviewText().open} disabled={reviewing || !pages} onClick={() => setReviewAsked(true)}>
                <Sparkles aria-hidden />
              </IconButton>
            )}
          </div>
        )}
        {format === 'PDF' && pdfUrl && (
          <div className="hidden shrink-0 items-center gap-0.5 @min-[600px]:flex">
            <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
            <IconButton label={t.pdfDark} pressed={dark} onClick={toggleDark}>
              <Contrast aria-hidden />
            </IconButton>
            {previousPdf && (
              <IconButton label={compareLabel} pressed={comparing} onClick={() => setComparing((v) => !v)}>
                <SquareSplitHorizontal aria-hidden />
              </IconButton>
            )}
          </div>
        )}
        {format === 'PDF' && pdfUrl && output && (
          <span aria-hidden className="mx-0.5 hidden h-4 w-px shrink-0 bg-border @min-[480px]:block" />
        )}
        {format === 'PDF' && pdfUrl && output && (
          <IconButton label={withKeys({ label: t.pdfPrint, shortcut: keys('print') })} className="hidden @min-[480px]:inline-flex" onClick={() => void print()}>
            <Printer aria-hidden />
          </IconButton>
        )}
        {output && (
          <IconButton label={`${t.download} ${format}`} className="hidden @min-[640px]:inline-flex" onClick={handleDownload}>
            <Download aria-hidden />
          </IconButton>
        )}
        {format === 'PDF' && output && (
          <IconButton label={t.pdfOpenTab} className="hidden @min-[560px]:inline-flex" onClick={openTab}>
            <ExternalLink aria-hidden />
          </IconButton>
        )}
        {shownOutput && (
          <IconButton label={previewExtrasText().detached.open} className="hidden @min-[640px]:inline-flex" onClick={detach}>
            <AppWindow aria-hidden />
          </IconButton>
        )}
        <Menu
          entries={entries}
          trigger={
            <IconButton label={t.moreActions}>
              <MoreHorizontal aria-hidden />
            </IconButton>
          }
        />
      </div>

      {showParams && parameters.length > 0 && (
        <ParameterBar
          parameters={parameters}
          paramValues={paramValues}
          needed={needed}
          otherParams={otherParams}
          lists={lists}
          hasQueryLists={queryLists.length > 0}
          listsWait={listsWait}
          readingLists={readingLists}
          onAnswer={typeParam}
          onToggleOthers={() => setOtherParams((v) => !v)}
          onReadLists={() => void readLists(true)}
          onRender={renderNow}
          t={t}
        />
      )}

      {printNote && (
        <InlineAlert tone="warning" title={t.pdfPrintNotes[printNote]} actions={<Button variant="ghost" size="sm" onClick={() => setPrintNote(null)}>{t.closeDialog}</Button>} />
      )}

      {popupBlocked && (
        <InlineAlert tone="warning" title={previewExtrasText().detached.blocked} actions={<Button variant="ghost" size="sm" onClick={() => setPopupBlocked(false)}>{t.closeDialog}</Button>} />
      )}

      {review.state && <ReviewStatus state={review.state} onStop={review.stop} onClose={review.close} t={t} />}
      {reviewAsked && pages && (
        <ReviewDialog
          current={pages.current}
          total={pages.total}
          replaces={notes.some((note) => note.by === 'ai' && note.state === 'open')}
          onStart={startReview}
          onClose={() => setReviewAsked(false)}
          t={t}
        />
      )}

      {paused && !loading && (
        <InlineAlert
          tone="warning"
          className="m-2 shrink-0"
          title={t.safety[paused]}
          actions={<Button variant="outline" size="sm" onClick={renderNow}>{t.render}</Button>}
        />
      )}

      {errors && !(missingParam && showParams && needed.length > 0) && (
        <InlineAlert
          tone={failed ? 'destructive' : 'warning'}
          title={missingParam ? t.previewMissingParam.replace('{name}', missingParam) : refused ? errors : failed ? renderProblem(errors, t) : t.renderWithErrors}
          className="m-2 max-h-[60%] shrink-0 overflow-auto"
          actions={refused ? <Button variant="outline" size="sm" onClick={() => setConnectionsOpen(true)}>{connectionText().title}</Button> : (
            <>
              {failed && (
                <Button variant="outline" size="sm" disabled={loading} onClick={renderNow}>
                  {loading ? <Spinner /> : <RefreshCw aria-hidden />}
                  {t.retry}
                </Button>
              )}
              <Button variant="outline" size="sm" aria-expanded={detail} onClick={() => setDetail((v) => !v)}>
                {detail ? t.hideDetail : t.showDetail}
              </Button>
            </>
          )}
        >
          {problems.length > 0 && !missingParam && (
            <RenderProblems problems={problems} dataSets={dataSets} nameOf={nameOf} referenceOf={referenceOf} onSelect={onSelect} onOpenScript={onOpenScript} onFix={onFix} t={t} />
          )}
          {detail && !refused && <p className="whitespace-pre-wrap font-mono text-detail">{errors}</p>}
        </InlineAlert>
      )}
      {missingFonts.length > 0 && fontsHidden !== `${reportPath} ${missingFonts}` && (
        <InlineAlert
          tone="warning"
          className="m-2 shrink-0"
          title={(missingFonts.length === 1 ? renderText().missingFont : renderText().missingFonts).replace('{names}', missingFonts.join(', '))}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={onFonts}>{renderText().fonts}</Button>
              <Button variant="ghost" size="sm" onClick={() => setFontsHidden(`${reportPath} ${missingFonts}`)}>{renderText().hide}</Button>
            </>
          }
        />
      )}
      {failed && shownOutput && renderedAt && (
        <p className="shrink-0 px-3 pb-1.5 text-detail text-muted-foreground">
          {t.lastGoodRender.replace('{time}', renderedAt.toLocaleTimeString(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' }))}
        </p>
      )}

      <div className="flex-1 min-h-0 bg-desk relative">
        {loading && running && <RenderProgress key={running.id} {...running} over={Boolean(shownOutput)} onStage={(at) => { reached.current = at; }} onStop={() => stop(running.id)} t={t} />}
        {!loading && ended && !shownOutput && <RenderEnded {...ended} />}
        {/* Faded while they are not the pages of the report as it is now */}
        <div className={cn('h-full transition-opacity', (loading || failed) && 'opacity-50')}>
        {format === 'PDF' && pdf && (
          <PdfViewer
            dark={dark}
            searching={searching}
            thumbnails={thumbnails}
            outline={outline}
            onOutline={setOutlineSize}
            compareWith={comparing ? previousPdf : null}
            onCloseCompare={() => setComparing(false)}
            onCloseSearch={() => setSearching(false)}
            ref={viewer}
            url={pdf.url}
            areas={pdf.areas}
            selectedId={selectedId}
            onSelect={onSelect}
            onMenu={setMenu}
            onText={setPicked}
            notes={marks}
            activeNote={activeNote}
            onNote={(id) => { setActiveNote(id); setListing(true); }}
            annotating={annotating}
            onZone={(page, rect) => { setPicked(null); setDraft(spotOf(pdf.areas, page, rect)); }}
            draft={draft && {
              page: draft.page,
              rect: draft.rect,
              box: <NoteComposer target={labelOf(draft)} copies={copiesOf(draft)} onSave={(text, send) => void addNote(draft, text, send)} onCancel={() => setDraft(null)} t={t} />,
            }}
            onPage={(current, total) => setPages({ current, total })}
            t={t}
          />
        )}
        {format === 'HTML' && html && (
          <HtmlZoom needed={htmlWidth} t={t}>{(style) => (
          <iframe
            style={style}
            ref={htmlFrame}
            srcDoc={html}
            // No allow-scripts: a script in the report would act as the app. The app itself still reads the page.
            sandbox="allow-same-origin"
            title={t.previewFormat}
            onLoad={(e) => { setHtmlWidth(contentWidth(e.currentTarget)); watchHtml(e.currentTarget); }}
            className="origin-top-left border-0 bg-paper shadow"
          />
          )}</HtmlZoom>
        )}
        </div>
        {annotating && !draft && format === 'PDF' && pdf && (
          <p role="status" className="pointer-events-none absolute left-1/2 top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-border bg-raised px-3 py-1 text-detail text-foreground shadow-float">{t.notes.regionHint}</p>
        )}
        {annotating && !all.writing && format === 'HTML' && html && (
          <p role="status" className="pointer-events-none absolute left-1/2 top-2 z-10 max-w-full -translate-x-1/2 truncate rounded-full border border-border bg-raised px-3 py-1 text-detail text-foreground shadow-float">{multiText().notes.htmlHint}</p>
        )}
        {listing && (format === 'PDF' ? pdf : html) && (
          <NotesPanel
            notes={notes}
            active={activeNote}
            missing={new Set(notes.filter((note) => (format === 'PDF' && isPdfNote(note) ? !places.get(note.id) : all.isMissing(note))).map((note) => note.id))}
            canShow={(note) => !isPdfNote(note) && all.canShow(note)}
            labelOf={all.labelNow}
            problem={all.problem}
            empty={format === 'HTML' ? multiText().notes.empty : undefined}
            onGo={(note) => {
              if (format !== 'PDF' || !isPdfNote(note)) {
                setActiveNote(note.id);
                return all.go(note);
              }
              const place = places.get(note.id);
              setActiveNote(note.id);
              if (place) viewer.current?.showZone(place.page, place.rect);
            }}
            onChange={(change) => void editNotes(change)}
            onSend={(chosen) => void sendNotes(chosen)}
            onClose={() => setListing(false)}
            t={t}
          />
        )}
        {!pdfUrl && !html && !loading && !errors && !paused && (
          <EmptyState icon={<FileText />} title={t.renderEmptyHint} className="absolute inset-0" />
        )}
      </div>

      {writes && (
        <Dialog
          title={t.safety.writesTitle}
          closeLabel={t.closeDialog}
          onClose={() => setWrites(null)}
          closeOnBackdrop={false}
          className="max-w-2xl"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => setWrites(null)}>{t.safety.writesRefuse}</Button>
              <Button variant="outline" size="sm" className="text-destructive" onClick={() => void runRender(writes.format, writes.mark)}>{t.safety.writesRun}</Button>
            </>
          }
        >
          <p>{t.safety.writesText}</p>
          {writes.queries.map((q) => (
            <section key={q.name} className="mt-3">
              <h3 className="font-medium">{q.name}</h3>
              {q.source && <p className="text-detail text-muted-foreground">{fill(t.safety.writesSource, { source: usedConnection?.name ?? q.source })}</p>}
              <pre tabIndex={0} className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-control bg-field p-2 font-mono text-detail">{q.text}</pre>
            </section>
          ))}
        </Dialog>
      )}

      {picked && (
        <PreviewTextBar
          key={`${picked.id}/${picked.text}/${picked.box.top}`}
          picked={picked}
          editable={picked.id === null ? null : textOf(picked.id)}
          t={t}
          onAsk={() => onAskText(picked.text, picked.id)}
          onEdit={(text) => onEditText(picked.id!, text)}
          onClose={forget}
        />
      )}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          title={`#${menu.id}`}
          items={[
            { label: t.sendToAi, icon: <Sparkles aria-hidden />, onClick: () => onSendReference(menu.id) },
            { label: t.notes.annotate, icon: <MessageSquareText aria-hidden />, onClick: () => (format === 'PDF' ? annotateElement(menu.id) : annotateHtml(menu.id)) },
          ]}
          onClose={() => setMenu(null)}
        />
      )}
      {connectionsOpen && <ConnectionsDialog saved={saved} onChange={setSaved} onClose={() => setConnectionsOpen(false)} />}
    </div>
  );
}
