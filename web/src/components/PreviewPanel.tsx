import { getSetting, useSetting } from '../lib/settings';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { printPdf, type PrintResult } from '../lib/print-pdf';
import { ChevronDown, ChevronUp, RefreshCw, Download, ExternalLink, FileText, Globe, MoreHorizontal, SlidersHorizontal, SquareDashedMousePointer, MessageSquareText, Contrast, Search, PanelLeft, Printer, Database, Zap, Sparkles, Settings, Sheet, Accessibility, AppWindow, ListTree, Presentation, SquareSplitHorizontal } from 'lucide-react';
import { extraText } from '../lib/extra-text';
import { previewExtrasText } from '../lib/preview-extras-text';
import { previewHtml, remoteImageHosts } from '../lib/preview-html';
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
import { cn } from '../lib/cn';
import { renderProblem } from '../lib/plain-error';
import { problemsOf } from '../lib/render-problems';
import { isBusy, isOffice, nothingRendered, renderStep, startsIn, type OfficeFormat, type RenderEvent, type RenderTarget } from '../lib/render-state';
import { renderText } from '../lib/render-text';
import { RenderProblems } from './RenderProblems';
import { RenderEnded, RenderProgress } from './RenderProgress';
import { stageOf } from '../lib/render-stages';
import { api, type ApiError, type ParameterChoices, type WritingQueries } from '../api';
import { agreeToConnect, mayConnect } from '../lib/database';
import { fill } from '../lib/data-text';
import { ContextMenu } from './ContextMenu';
import { ParameterBar } from './preview/ParameterBar';
import { PreviewTextBar, type PickedText } from './PreviewTextBar';
import { PdfViewer, type PdfHandle } from './PdfViewer';
import { chartsAsPictures, stripInstanceIds } from '../lib/element-ref';
import { boxesOf, type PdfArea } from '../lib/pdf-areas';
import { isPdfNote, nextNumber, noteRef, placeOf, spotOf, withFindings, type Note, type Rect, type Spot } from '../lib/annotations';
import type { ChatRef } from '../lib/chat-refs';
import { multiText } from '../lib/multi-annot-text';
import { NoteComposer, NotesPanel } from './PdfNotes';
import { useReportNotes } from './ReportNotes';
import { ReviewDialog, ReviewStatus, useReview } from './PdfReview';
import type { ReviewAgent } from '../lib/pdf-review';
import { reviewText } from '../lib/review-text';
import { answered, keepParams, keptParams, missingParameter, startingParams } from '../lib/preview';
import type { ElementNode, ParamValue } from '../types';
import type { Messages } from '../i18n';
import { useHtmlPreview } from './preview/useHtmlPreview';
import type { OutputFormat } from './preview/output-format';
import { PageNavigation } from './preview/PageNavigation';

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
  reportRevision?: string;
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

export function PreviewPanel({ appDark, onSettings, format, onFormatChange, autoRender, onAutoRenderChange, renderAsked, onRenderTaken, onState, renderVersion, reportPath, reportName, reportRevision, parameters, nameOf, dataSets, databases, selectedId, onSelect, onSendReference, referenceOf, revealAsked, onAskText, onFix, onOpenScript, onFonts, textOf, onEditText, t }: Props) {
  const [paramValues, setParamValues] = useState<Record<string, ParamValue>>({});
  const [showParams, setShowParams] = useState(false);
  const [render, setRender] = useState(nothingRendered);
  /** The same, read at once by an answer that comes between two drawings */
  const live = useRef(render);
  const send = useCallback((event: RenderEvent) => {
    live.current = renderStep(live.current, event);
    setRender(live.current);
  }, []);
  const { run, last, pages: made, failed, question, needed, detail, previousPdf } = render;
  const busy = isBusy(render);
  const paused = render.next?.step === 'paused' ? render.next.why : null;
  const said = render.exported ?? (last && last.end !== 'stopped' ? last.said : null);
  const errors = said?.text ?? '';
  const missingParam = missingParameter(errors);
  /** The last preview, when it gave nothing: where it ended */
  const ended = last?.end === 'stopped' || (last?.end === 'failed' && !missingParameter(last.said.text)) ? last : null;
  const pdf = made?.format === 'PDF' ? made : null;
  const pdfUrl = pdf?.url ?? null;
  const html = made?.format === 'HTML' ? made.html : null;
  const htmlTrusted = made?.format === 'HTML' && Boolean(made.trusted);
  const remoteHosts = useMemo(() => (html && htmlTrusted ? remoteImageHosts(html) : []), [html, htmlTrusted]);
  const remoteKey = remoteHosts.length > 0 ? `${reportPath ?? ''}\n${remoteHosts.join('\n')}` : '';
  const [remoteChoice, setRemoteChoice] = useState<{ key: string; allow: boolean; at: number } | null>(null);
  const chooseRemoteImages = (allow: boolean) =>
    setRemoteChoice((prev) => ({ key: remoteKey, allow, at: Math.max(Date.now(), (made?.at ?? 0) + 1, (prev?.at ?? 0) + 1) }));
  const allowRemoteImages = Boolean(htmlTrusted && remoteKey && remoteChoice?.key === remoteKey && remoteChoice.allow);
  const askRemoteImages = Boolean(htmlTrusted && remoteKey && remoteChoice?.key !== remoteKey);
  const remoteHostSummary = remoteHosts.length > 3 ? `${remoteHosts.slice(0, 3).join(', ')} (+${remoteHosts.length - 3})` : remoteHosts.join(', ');
  const frameHtml = useMemo(() => (html ? previewHtml(html, allowRemoteImages) : ''), [html, allowRemoteImages]);
  const renderMs = made && !failed ? made.ms : null;
  const missingFonts = made && !failed ? made.fonts : [];
  // Said once per report and list of fonts
  const [fontsHidden, setFontsHidden] = useState('');
  const [renderLocale] = useSetting('renderLocale');
  const [renderTimeZone] = useSetting('renderTimeZone');
  const [otherParams, setOtherParams] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [outlineSize, setOutlineSize] = useState(0);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const snapshotAt = made ? Math.max(made.at, remoteChoice?.key === remoteKey ? remoteChoice.at : 0) : 0;
  const snapshot = useMemo<PreviewSnapshot | null>(
    () => made && { report: reportName ?? '', path: reportPath, at: snapshotAt, ...(made.format === 'PDF' ? { format: 'PDF', pdf: made.blob } : { format: 'HTML', html: made.html ?? undefined, trusted: made.trusted, remoteImages: allowRemoteImages }) },
    [made, reportName, reportPath, snapshotAt, allowRemoteImages],
  );
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [accessibleSetting] = useSetting('pdfAccessible');
  const accessible = format === 'PDF' && accessibleSetting === 'on';
  const [htmlWidth, setHtmlWidth] = useState(0);
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);
  const [picked, setPicked] = useState<PickedText | null>(null);
  const forget = useCallback(() => setPicked(null), []);
  useEffect(forget, [format, renderVersion]);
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
  useEffect(() => {
    setRemoteChoice(null);
  }, [reportPath]);
  useEffect(() => {
    if (html && !htmlTrusted) setRemoteChoice(null);
  }, [html, htmlTrusted]);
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
    setDraft((cur) => (cur === spot ? null : cur));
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
  const toggleDark = () => {
    setDark(dark ? 'off' : 'on');
  };
  const shownReport = useRef<string | undefined>(undefined);
  // Read by the delayed render, which must not use the values of the previous report
  const [saved, setSaved] = useConnections(reportPath);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const overridesRef = useRef<Record<string, ParamValue>>({});
  const paramsRef = useRef<Record<string, ParamValue>>({});
  function updateParams(next: Record<string, ParamValue>) {
    paramsRef.current = next;
    setParamValues(next);
  }

  function typeParam(name: string, value: ParamValue) {
    overridesRef.current = answered(parameters, overridesRef.current, name, value);
    updateParams(startingParams(parameters, overridesRef.current, true));
    if (reportPath) keepParams(reportPath, parameters, paramsRef.current);
  }

  // Its address is given back when other pages take its place, and at the end
  useEffect(() => {
    if (!pdfUrl) return setPages(null);
    return () => URL.revokeObjectURL(pdfUrl);
  }, [pdfUrl]);

  /** What was rendered of this report, and what is on its way, is not wanted any more */
  function forgetReport() {
    stopRun();
    send({ type: 'otherReport' });
  }

  useEffect(() => {
    return () => {
      listSeq.current++;
      // An answer to the trust question comes too late
      shownReport.current = undefined;
      forgetReport();
    };
  }, []);

  useEffect(() => {
    const sameReport = shownReport.current === reportPath;
    if (!sameReport) {
      overridesRef.current = keptParams(reportPath, parameters);
    } else {
      const names = new Set(parameters.map((p) => p.name).filter((n): n is string => Boolean(n)));
      overridesRef.current = Object.fromEntries(Object.entries(overridesRef.current).filter(([k]) => names.has(k)));
    }
    updateParams(startingParams(parameters, overridesRef.current, true));
    if (sameReport) return;
    // Never leave the pages of another report on screen
    shownReport.current = reportPath;
    forgetReport();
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
    const trustOrigin = { reportPath, revision: reportRevision };
    if (askedByUser && reportPath) agreeToConnect(reportPath, databases);
    if (!mayConnect(reportPath || '', databases)) {
      setListsWait(true);
      setReadingLists(false);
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
      if (trust && askedByUser) askTrust(e, () => { if (seq === listSeq.current) void readLists(true); }, trustOrigin);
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
    void startRender(format);
  }

  /** Its work is not wanted any more: the engine is free for the next one */
  function stopRun() {
    if (live.current.run) void api.stopRender(live.current.run.id).catch(() => {});
  }

  /** What a preview is made from now */
  const source = `${format} ${renderVersion} ${renderLocale} ${renderTimeZone} ${accessible}`;

  function exportAs(target: OfficeFormat) {
    if (reportPath) agreeToConnect(reportPath, databases);
    void startRender(target);
  }

  async function startRender(target: RenderTarget, acceptWrites?: string, askedByUser = true) {
    const since = Date.now();
    const id = crypto.randomUUID();
    const trustOrigin = { reportPath, revision: reportRevision };
    stopRun();
    send({ type: 'started', run: { id, since, target, at: 0 }, from: source });
    try {
      const res = await api.render(target === 'PDFUA' ? 'PDF' : target, paramsRef.current, acceptWrites, id, {
        ...(renderLocale !== 'auto' && { locale: renderLocale }),
        ...(renderTimeZone !== 'auto' && { timeZone: renderTimeZone }),
        ...(target === 'XLSX' && getSetting('excelSheets') === 'one' && { singleSheet: true }),
        ...((target === 'PDFUA' || (target === 'PDF' && accessible)) && { pdfUa: true, appLocale: document.documentElement.lang === 'fr' ? 'fr-FR' : 'en-US' }),
      });
      // A newer render has started: ignore this late answer
      if (live.current.run?.id !== id) {
        if (res.pdfUrl) URL.revokeObjectURL(res.pdfUrl);
        return;
      }
      tellDone(extraText().settings.renderDone, since, reportName);
      logEvent(res.errors ? 'warning' : 'info', fill(res.errors ? t.journal.renderedErrors : t.journal.rendered, { format: res.format, ms: String(Math.round(res.renderMs)) }), res.errors || undefined);
      const said = res.errors ? { text: res.errors, problems: res.problems } : null;
      if (isOffice(target)) {
        if (res.pdfUrl) URL.revokeObjectURL(res.pdfUrl);
        saveFile(URL.createObjectURL((res.file ?? res.pdf)!), target === 'PDFUA' ? `${baseName}-accessible.pdf` : `${baseName}.${res.format.toLowerCase()}`, true);
        send({ type: 'done', id, said, pages: null });
        return;
      }
      // The form that opened by itself makes room for the pages
      if (live.current.needed.length) setShowParams(false);
      const about = { ms: res.renderMs, fonts: res.missingFonts, at: Date.now() };
      send({
        type: 'done', id, said,
        pages: target === 'PDF' ? { ...about, format: 'PDF', url: res.pdfUrl!, areas: res.areas, blob: res.pdf! } : { ...about, format: 'HTML', html: res.html && chartsAsPictures(res.html), trusted: res.trusted },
      });
    } catch (e: any) {
      if (live.current.run?.id !== id) return;
      const { code, detail: asked, phase } = e as ApiError;
      const at = phase ? stageOf(phase as Parameters<typeof stageOf>[0]) : undefined;
      if (code === 'DDL_BLOCKED' && asked) {
        send({ type: 'refused', id, why: 'pausedWrites', question: askedByUser ? { ...(asked as unknown as WritingQueries), target } : null });
        return;
      }
      if (code === 'RENDER_STOPPED') {
        send({ type: 'stopped', id, at });
        return;
      }
      if (code === 'REPORT_TRUST') {
        send({ type: 'refused', id, why: 'pausedTrust', question: null });
        if (askedByUser) {
          askTrust(
            e,
            () => {
              if (shownReport.current !== reportPath) return;
              send({ type: 'trusted' });
              void startRender(target, acceptWrites);
            },
            trustOrigin,
          );
        }
        return;
      }
      const refused = code === 'READ_ONLY_CONNECTION';
      const text = refused ? await readOnlyMessage() : e.message || 'Render failed';
      if (live.current.run?.id !== id) return;
      tellDone(extraText().settings.renderFailed, since, reportName);
      const missing = missingParameter(text);
      if (missing) setShowParams(true);
      send({
        type: 'failed', id, at, said: { text, problems: refused ? [] : problemsOf(e), refused },
        needed: missing ? parameters.map((p) => p.name || '').filter((name) => name === missing || (!paramsRef.current[name] && parameters.some((p) => p.name === name && p.isRequired))) : [],
      });
    }
  }

  useEffect(() => {
    if (renderVersion === 0) return;
    if (!autoRender) return send({ type: 'changedOff', from: source });
    const why = dataSets.some((d) => d.hasDdlStatements) ? 'pausedWrites' : mayConnect(reportPath || '', databases) ? null : 'pausedDatabase';
    send({ type: 'changed', why, wait: Number(getSetting('autoRenderDelay')) });
  }, [renderVersion, format, autoRender, renderLocale, renderTimeZone, accessible]);

  // The only place where a preview starts by itself
  const wait = startsIn(render);
  useEffect(() => {
    if (wait === null) return;
    const timer = window.setTimeout(() => void startRender(format, undefined, false), wait);
    return () => clearTimeout(timer);
  }, [render.next, wait]);

  useEffect(() => {
    if (!renderAsked) return;
    onRenderTaken();
    renderNow();
  }, [renderAsked]);

  const { htmlFrame, watchHtml, markHtml, annotateHtml } = useHtmlPreview({
    html, htmlWidth, format, appDark, annotating, all, selectedId, onSelect,
    setActiveNote, setAnnotating, setMenu, setPicked,
  });

  useEffect(() => {
    if (!revealAsked) return;
    viewer.current?.reveal();
    markHtml()?.[0]?.scrollIntoView({ block: 'center' });
  }, [revealAsked]);

  const openDetached = usePreviewShare({ report: reportName ?? '', path: reportPath, status: busy ? 'rendering' : failed ? 'failed' : 'idle', snapshot });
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
    onState({ busy, error: errors, rendered: Boolean(output), hasPdf: format === 'PDF' && Boolean(pdfUrl && output), download: output ? handleDownload : null, exportAs });
    // With the values and the languages of now
  }, [busy, errors, output, pdfUrl, format, reportName, reportPath, renderVersion, renderLocale, renderTimeZone, accessible, databases]);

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
    if (htmlTrusted && remoteKey) {
      entries.push({
        id: 'remote-images',
        label: renderText().remoteImagesMenu,
        icon: <Globe aria-hidden />,
        checked: allowRemoteImages,
        onSelect: () => chooseRemoteImages(!allowRemoteImages),
      });
    }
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
          <PageNavigation pages={pages} goTo={(page) => viewer.current?.goTo(page)} t={t} />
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

      {paused && !busy && (
        <InlineAlert
          tone="warning"
          className="m-2 shrink-0"
          title={t.safety[paused]}
          actions={<Button variant="outline" size="sm" onClick={renderNow}>{t.render}</Button>}
        />
      )}

      {said && !(missingParam && showParams && needed.length > 0) && (
        <InlineAlert
          tone={failed ? 'destructive' : 'warning'}
          title={missingParam ? t.previewMissingParam.replace('{name}', missingParam) : said.refused ? errors : failed ? renderProblem(errors, t) : t.renderWithErrors}
          className="m-2 max-h-[60%] shrink-0 overflow-auto"
          actions={said.refused ? <Button variant="outline" size="sm" onClick={() => setConnectionsOpen(true)}>{connectionText().title}</Button> : (
            <>
              {failed && (
                <Button variant="outline" size="sm" disabled={busy} onClick={renderNow}>
                  {busy ? <Spinner /> : <RefreshCw aria-hidden />}
                  {t.retry}
                </Button>
              )}
              <Button variant="outline" size="sm" aria-expanded={detail} onClick={() => send({ type: 'detail' })}>
                {detail ? t.hideDetail : t.showDetail}
              </Button>
            </>
          )}
        >
          {said.problems.length > 0 && !missingParam && (
            <RenderProblems problems={said.problems} dataSets={dataSets} nameOf={nameOf} referenceOf={referenceOf} onSelect={onSelect} onOpenScript={onOpenScript} onFix={onFix} t={t} />
          )}
          {detail && !said.refused && <p className="whitespace-pre-wrap font-mono text-detail">{errors}</p>}
        </InlineAlert>
      )}
      {format === 'HTML' && askRemoteImages && (
        <InlineAlert
          tone="warning"
          className="m-2 shrink-0"
          title={renderText().remoteImagesTitle.replace('{hosts}', remoteHostSummary)}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => chooseRemoteImages(true)}>{renderText().remoteImagesShow}</Button>
              <Button variant="ghost" size="sm" onClick={() => chooseRemoteImages(false)}>{renderText().remoteImagesKeepBlocked}</Button>
            </>
          }
        />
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
      {failed && shownOutput && made && (
        <p className="shrink-0 px-3 pb-1.5 text-detail text-muted-foreground">
          {t.lastGoodRender.replace('{time}', new Date(made.at).toLocaleTimeString(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' }))}
        </p>
      )}

      <div className="flex-1 min-h-0 bg-desk relative">
        {run && <RenderProgress key={run.id} id={run.id} since={run.since} format={run.target === 'PDFUA' ? 'PDF' : run.target} over={Boolean(shownOutput)} onStage={(at) => send({ type: 'stage', id: run.id, at })} onStop={stopRun} t={t} />}
        {!busy && ended && !shownOutput && <RenderEnded at={ended.at} end={ended.end} format={ended.target} />}
        {/* Faded while they are not the pages of the report as it is now */}
        <div className={cn('h-full transition-opacity', (busy || failed) && 'opacity-50')}>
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
            srcDoc={frameHtml}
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
        {!pdfUrl && !html && !busy && !errors && !paused && (
          <EmptyState icon={<FileText />} title={t.renderEmptyHint} className="absolute inset-0" />
        )}
      </div>

      {question && (
        <Dialog
          title={t.safety.writesTitle}
          closeLabel={t.closeDialog}
          onClose={() => send({ type: 'declined' })}
          closeOnBackdrop={false}
          className="max-w-2xl"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => send({ type: 'declined' })}>{t.safety.writesRefuse}</Button>
              <Button variant="outline" size="sm" className="text-destructive" onClick={() => void startRender(question.target, question.mark)}>{t.safety.writesRun}</Button>
            </>
          }
        >
          <p>{t.safety.writesText}</p>
          {question.queries.map((q) => (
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
