import { useEffect, useRef, useState } from 'react';
import { printPdf } from '../lib/print-pdf';
import { AlertTriangle, ChevronDown, ChevronUp, Download, ExternalLink, FileText, Globe, MoreHorizontal, SlidersHorizontal, Contrast,
  Search, PanelLeft, Printer } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { SegmentedControl } from './ui/segmented-control';
import { Menu, type MenuEntry } from './ui/menu';
import { api } from '../api';
import { ContextMenu } from './ContextMenu';
import { PdfViewer, type PdfHandle } from './PdfViewer';
import { chartsAsPictures, elementIdFromInstance, stripInstanceIds } from '../lib/element-ref';
import type { PdfArea } from '../lib/pdf-areas';
import { missingParameter, startingParams } from '../lib/preview';
import type { ElementNode } from '../types';
import type { Messages } from '../i18n';

const THUMBS_KEY = 'birt-studio-pdf-thumbs';

export type OutputFormat = 'PDF' | 'HTML';

/** What the top bar and the status bar show of the preview */
export interface PreviewState {
  busy: boolean;
  error: string;
  rendered: boolean;
  download: (() => void) | null;
}

interface Props {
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
  selectedId: number | null;
  onSelect: (id: number) => void;
  onCopyReference: (id: number) => void;
  onSendReference: (id: number) => void;
  t: Messages;
}

export function PreviewPanel({ format, onFormatChange, autoRender, onAutoRenderChange, renderAsked, onRenderTaken, onState, renderVersion, reportPath, reportName, parameters, selectedId, onSelect, onCopyReference, onSendReference, t }: Props) {
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [showParams, setShowParams] = useState(false);
  const [loading, setLoading] = useState(false);
  const [renderMs, setRenderMs] = useState<number | null>(null);
  const [errors, setErrors] = useState<string>('');
  const [pdf, setPdf] = useState<{ url: string; areas: PdfArea[] } | null>(null);
  const pdfUrl = pdf?.url ?? null;
  const htmlFrame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);
  const renderSeq = useRef(0);
  const [pages, setPages] = useState<{ current: number; total: number } | null>(null);
  const viewer = useRef<PdfHandle>(null);
  const [searching, setSearching] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('birt-studio-pdf-dark') === 'on');
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  const toggleDark = () => {
    setDark(!dark);
    localStorage.setItem('birt-studio-pdf-dark', dark ? 'off' : 'on');
  };
  const delayed = useRef<number>(undefined);
  // The HTML page keeps its listeners while the app changes
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const shownReport = useRef(reportPath);
  // Read by the delayed render, which must not use the values of the previous report
  const paramsRef = useRef<Record<string, string>>({});
  const missingParam = missingParameter(errors);

  function updateParams(next: Record<string, string>) {
    paramsRef.current = next;
    setParamValues(next);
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
    updateParams(startingParams(parameters, paramsRef.current, sameReport));
    if (sameReport) return;
    // Never leave the pages of another report on screen
    shownReport.current = reportPath;
    renderSeq.current++;
    showPdf(null);
    setHtml(null);
    setErrors('');
    setRenderMs(null);
    setLoading(false);
  }, [parameters, reportPath]);

  async function runRender(targetFormat = format) {
    const seq = ++renderSeq.current;
    clearTimeout(delayed.current);
    setLoading(true);
    setErrors('');
    try {
      const res = await api.render(targetFormat, paramsRef.current);
      // A newer render has started: ignore this late answer
      if (seq !== renderSeq.current) {
        if (res.pdfUrl) URL.revokeObjectURL(res.pdfUrl);
        return;
      }
      setRenderMs(res.renderMs);
      setErrors(res.errors);
      if (targetFormat === 'PDF') {
        showPdf(res.pdfUrl, res.areas);
        setHtml(null);
      } else {
        setHtml(res.html && chartsAsPictures(res.html));
        showPdf(null);
      }
    } catch (e: any) {
      if (seq !== renderSeq.current) return;
      const message = e.message || 'Render failed';
      setErrors(message);
      // The pages on screen no longer match the report
      showPdf(null);
      setHtml(null);
      setRenderMs(null);
      if (missingParameter(message)) setShowParams(true);
    } finally {
      if (seq === renderSeq.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (renderVersion === 0 || !autoRender) return;
    delayed.current = window.setTimeout(() => runRender(format), 200);
    return () => clearTimeout(delayed.current);
  }, [renderVersion, format, autoRender]);

  useEffect(() => {
    if (!renderAsked) return;
    onRenderTaken();
    runRender(format);
  }, [renderAsked]);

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
    markHtml();
    const idAt = (e: MouseEvent) => {
      let hit = (e.target as Element | null)?.closest('[iid]') || null;
      while (hit && elementIdFromInstance(hit.getAttribute('iid')) == null) {
        hit = hit.parentElement?.closest('[iid]') || null;
      }
      return elementIdFromInstance(hit?.getAttribute('iid'));
    };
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
      if (url && ['http:', 'https:', 'mailto:'].includes(url.protocol)) window.open(url, '_blank', 'noopener');
      return true;
    };
    doc.addEventListener('mousedown', () => setMenu(null));
    doc.addEventListener('auxclick', followLink);
    doc.addEventListener('click', (e) => {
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
      const box = frame.getBoundingClientRect();
      setMenu({ x: box.left + e.clientX, y: box.top + e.clientY, id });
    });
  }

  function handleDownload() {
    const base = (reportName || 'report').replace(/\.[^.]+$/, '');
    if (format === 'PDF' && pdfUrl) {
      const a = document.createElement('a');
      a.href = pdfUrl;
      a.download = `${base}.pdf`;
      a.click();
    } else if (format === 'HTML' && html) {
      const blob = new Blob([stripInstanceIds(html)], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  const output = format === 'PDF' ? pdfUrl : html;

  useEffect(() => {
    onState({ busy: loading, error: errors, rendered: Boolean(output), download: output ? handleDownload : null });
  }, [loading, errors, output, format, reportName]);

  useEffect(() => () => onState(null), []);

  const entries: MenuEntry[] = [];
  const [thumbnails, setThumbnails] = useState(() => localStorage.getItem(THUMBS_KEY) === 'on');
  const toggleThumbnails = () => {
    setThumbnails(!thumbnails);
    localStorage.setItem(THUMBS_KEY, thumbnails ? 'off' : 'on');
  };
  const paramsLabel = `${t.params} (${parameters.length})`;
  const openTab = () => window.open(pdfUrl!, '_blank', 'noopener');
  // A narrow panel moves the icons of the header into the menu
  if (parameters.length > 0) {
    entries.push({ id: 'params', label: paramsLabel, icon: <SlidersHorizontal aria-hidden />, checked: showParams, onSelect: () => setShowParams((v) => !v) });
  }
  if (format === 'PDF' && pdfUrl) {
    entries.push({ id: 'open', label: t.pdfOpenTab, icon: <ExternalLink aria-hidden />, onSelect: openTab });
  }
  if (format === 'PDF' && pdfUrl) {
    entries.push({ id: 'thumbnails', label: t.pdfThumbnails, icon: <PanelLeft aria-hidden />, checked: thumbnails, onSelect: toggleThumbnails });
    entries.push({ id: 'print', label: t.pdfPrint, icon: <Printer aria-hidden />, shortcut: 'Cmd+P', onSelect: () => printPdf(pdfUrl) });
    entries.push({ id: 'search', label: t.pdfSearch, icon: <Search aria-hidden />, onSelect: () => setSearching(true) });
    entries.push({ id: 'dark', label: t.pdfDark, icon: <Contrast aria-hidden />, checked: dark, onSelect: toggleDark });
  }
  if (output) {
    entries.push({ id: 'download', label: `${t.download} ${format}`, icon: <Download aria-hidden />, onSelect: handleDownload });
  }
  // Under 340px the arrows leave the bar, under 240px the total too
  if (format === 'PDF' && pdf && pages) {
    entries.push({ id: 'page', label: `${t.previewPage} ${pages.current} / ${pages.total}`, disabled: true, dividerBefore: true, onSelect: () => {} });
    entries.push({ id: 'previous', label: t.pagePrevious, icon: <ChevronUp aria-hidden />, disabled: pages.current <= 1, onSelect: () => viewer.current?.goTo(pages.current - 1) });
    entries.push({ id: 'next', label: t.pageNext, icon: <ChevronDown aria-hidden />, disabled: pages.current >= pages.total, onSelect: () => viewer.current?.goTo(pages.current + 1) });
  }
  entries.push({ id: 'auto', label: t.autoRender, checked: autoRender, dividerBefore: entries.length > 0, onSelect: () => onAutoRenderChange(!autoRender) });

  return (
    <div
      className="flex flex-col h-full bg-background min-w-0 @container focus:outline-none"
      tabIndex={-1}
      onKeyDown={(e) => {
        const key = e.key.toLowerCase();
        if (!(e.metaKey || e.ctrlKey) || (key !== 'f' && key !== 'p') || format !== 'PDF' || !pdfUrl) return;
        e.preventDefault();
        if (key === 'f') setSearching(true);
        else printPdf(pdfUrl);
      }}
    >
      <div role="toolbar" aria-label={t.previewBar} className="flex h-9 shrink-0 items-center gap-0.5 border-b border-border bg-background px-1 @min-[340px]:gap-1 @min-[340px]:px-2">
        <SegmentedControl
          label={t.previewFormat}
          value={format}
          onValueChange={onFormatChange}
          options={[
            { value: 'PDF', label: 'PDF', icon: <FileText aria-hidden className="hidden @min-[340px]:block" /> },
            { value: 'HTML', label: 'HTML', icon: <Globe aria-hidden className="hidden @min-[340px]:block" />, tooltip: t.previewHtmlTip },
          ]}
        />
        {renderMs !== null && (
          <Badge tone={errors ? 'warning' : 'success'} className="ml-1 hidden font-mono @min-[440px]:inline-flex">
            {(renderMs / 1000).toLocaleString(document.documentElement.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s
          </Badge>
        )}
        {format === 'PDF' && pdfUrl && (
          <IconButton label={t.pdfThumbnails} pressed={thumbnails} className="hidden @min-[400px]:inline-flex" onClick={toggleThumbnails}>
            <PanelLeft aria-hidden />
          </IconButton>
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
          <IconButton label={t.pdfSearch} pressed={searching} className="hidden @min-[240px]:inline-flex" onClick={() => setSearching((v) => !v)}>
            <Search aria-hidden />
          </IconButton>
        )}
        {format === 'PDF' && pdfUrl && (
          <IconButton label={t.pdfDark} pressed={dark} className="hidden @min-[600px]:inline-flex" onClick={toggleDark}>
            <Contrast aria-hidden />
          </IconButton>
        )}
        {format === 'PDF' && pdfUrl && (
          <IconButton label={`${t.pdfPrint} (Cmd+P)`} className="hidden @min-[480px]:inline-flex" onClick={() => printPdf(pdfUrl)}>
            <Printer aria-hidden />
          </IconButton>
        )}
        {output && (
          <IconButton label={`${t.download} ${format}`} className="hidden @min-[640px]:inline-flex" onClick={handleDownload}>
            <Download aria-hidden />
          </IconButton>
        )}
        <div className="hidden shrink-0 items-center gap-0.5 @min-[560px]:flex">
          {(parameters.length > 0 || pdfUrl) && <span aria-hidden className="mx-1 h-[18px] w-px bg-border" />}
          {parameters.length > 0 && (
            <IconButton label={paramsLabel} pressed={showParams} onClick={() => setShowParams((v) => !v)}>
              <SlidersHorizontal aria-hidden />
            </IconButton>
          )}
          {format === 'PDF' && pdfUrl && (
            <IconButton label={t.pdfOpenTab} onClick={openTab}>
              <ExternalLink aria-hidden />
            </IconButton>
          )}
        </div>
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
        <form
          className="flex flex-col border-b border-border bg-background shrink-0 max-h-[60%]"
          onSubmit={(e) => {
            e.preventDefault();
            runRender(format);
          }}
        >
          <div className="flex min-h-0 flex-col gap-1.5 overflow-auto p-3 pb-2">
            {parameters.map((p) => (
              <Field key={p.id} inline label={<span title={p.promptText || p.name || ''}>{p.name}{p.isRequired ? ' *' : ''}</span>}>
                {(id) => (
                  <Input
                    id={id}
                    className="font-mono"
                    value={paramValues[p.name || ''] || ''}
                    onChange={(e) => updateParams({ ...paramsRef.current, [p.name || '']: e.target.value })}
                    placeholder={p.dataType || 'value'}
                    aria-invalid={missingParam === p.name || undefined}
                  />
                )}
              </Field>
            ))}
          </div>
          <div className="flex shrink-0 justify-end px-3 pb-2 pt-1">
            <Button type="submit" variant="outline" size="sm">
              {t.applyAndRender}
            </Button>
          </div>
        </form>
      )}

      {errors && (
        <div role="alert" className="flex items-start gap-2 px-3 py-2 text-dense bg-warning/10 text-warning border-b border-border shrink-0">
          <AlertTriangle aria-hidden className="size-4 shrink-0 mt-0.5" />
          <span className="min-w-0 break-words">{missingParam ? t.previewMissingParam.replace('{name}', missingParam) : errors}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 bg-desk relative">
        {loading && (
          <div role="status" className="absolute top-2 right-4 z-10 px-2.5 py-1 text-detail rounded-full bg-raised border border-border text-link shadow-float">
            {t.rendering}
          </div>
        )}
        {format === 'PDF' && pdf && (
          <PdfViewer
            dark={dark}
            searching={searching}
            thumbnails={thumbnails}
            onCloseSearch={() => setSearching(false)}
            ref={viewer}
            url={pdf.url}
            areas={pdf.areas}
            selectedId={selectedId}
            onSelect={onSelect}
            onMenu={setMenu}
            onPage={(current, total) => setPages({ current, total })}
            t={t}
          />
        )}
        {format === 'HTML' && html && (
          <iframe
            ref={htmlFrame}
            srcDoc={html}
            // No allow-scripts: a script in the report would act as the app. The app itself still reads the page.
            sandbox="allow-same-origin"
            title="BIRT HTML Preview"
            onLoad={(e) => watchHtml(e.currentTarget)}
            className="w-full h-full border-0 bg-paper"
          />
        )}
        {!pdfUrl && !html && !loading && !errors && (
          <div className="flex flex-col items-center justify-center gap-3 h-full text-dense text-muted-foreground p-6 text-center">
            <FileText aria-hidden className="size-8 opacity-50" />
            <p className="max-w-64">{t.renderEmptyHint}</p>
          </div>
        )}
      </div>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          title={`#${menu.id}`}
          items={[
            { label: t.copyReference, onClick: () => onCopyReference(menu.id) },
            { label: t.sendToAi, onClick: () => onSendReference(menu.id) },
            { label: t.selectInOutline, onClick: () => onSelect(menu.id) },
          ]}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
