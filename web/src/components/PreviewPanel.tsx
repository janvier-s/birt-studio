import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Download, FileText, Globe, RefreshCw, Sliders } from 'lucide-react';
import { api } from '../api';
import { ContextMenu } from './ContextMenu';
import { PdfViewer } from './PdfViewer';
import { chartsAsPictures, elementIdFromInstance, stripInstanceIds } from '../lib/element-ref';
import type { PdfArea } from '../lib/pdf-areas';
import { missingParameter, startingParams } from '../lib/preview';
import type { ElementNode } from '../types';
import type { Messages } from '../i18n';

interface Props {
  renderVersion: number;
  reportPath?: string;
  reportName?: string;
  parameters: ElementNode[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onCopyReference: (id: number) => void;
  t: Messages;
}

export function PreviewPanel({ renderVersion, reportPath, reportName, parameters, selectedId, onSelect, onCopyReference, t }: Props) {
  const [format, setFormat] = useState<'PDF' | 'HTML'>('PDF');
  const [autoRender, setAutoRender] = useState(true);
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
    const tmr = setTimeout(() => {
      runRender(format);
    }, 200);
    return () => clearTimeout(tmr);
  }, [renderVersion, format, autoRender]);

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
      el.style.outline = '2px solid #3b82f6';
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
    doc.addEventListener('mousedown', () => setMenu(null));
    doc.addEventListener('click', (e) => {
      const id = idAt(e);
      // Links keep working, and dragging selects text
      if (id == null || (e.target as Element).closest('a[href]') || doc.getSelection()?.toString()) return;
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

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 min-w-0">
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 shrink-0 gap-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setFormat('PDF')}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
              format === 'PDF'
                ? 'bg-rose-600/15 dark:bg-rose-600/25 text-rose-700 dark:text-rose-300 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            onClick={() => setFormat('HTML')}
            title={t.previewHtmlTip}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
              format === 'HTML'
                ? 'bg-sky-600/15 dark:bg-sky-600/25 text-sky-700 dark:text-sky-300 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            HTML
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {renderMs !== null && (
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/60 px-1.5 py-0.5 rounded">
              {renderMs} ms
            </span>
          )}
          <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRender}
              onChange={(e) => setAutoRender(e.target.checked)}
              className="accent-blue-600"
            />
            {t.autoRender}
          </label>
          {parameters.length > 0 && (
            <button
              onClick={() => setShowParams((v) => !v)}
              className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded ${
                showParams
                  ? 'bg-purple-600/20 text-purple-700 dark:text-purple-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3 h-3" />
              {t.params} ({parameters.length})
            </button>
          )}
          {((format === 'PDF' && pdfUrl) || (format === 'HTML' && html)) && (
            <button
              onClick={handleDownload}
              className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
              title={`${t.download} ${format}`}
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => runRender(format)}
            disabled={loading}
            className="flex items-center gap-1 px-2 py-0.5 text-xs rounded bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            {t.render}
          </button>
        </div>
      </div>

      {showParams && parameters.length > 0 && (
        <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-1.5 shrink-0">
          {parameters.map((p) => (
            <div key={p.id} className="grid grid-cols-[120px_1fr] items-center gap-2 text-xs">
              <span className="text-slate-700 dark:text-slate-300 truncate" title={p.promptText || p.name || ''}>
                {p.name}
                {p.isRequired ? ' *' : ''}
              </span>
              <input
                type="text"
                value={paramValues[p.name || ''] || ''}
                onChange={(e) => updateParams({ ...paramsRef.current, [p.name || '']: e.target.value })}
                placeholder={p.dataType || 'value'}
                className={`px-2 py-0.5 text-xs font-mono bg-white dark:bg-slate-950 border rounded text-slate-900 dark:text-slate-200 ${
                  missingParam === p.name ? 'border-amber-500 ring-1 ring-amber-500' : 'border-slate-300 dark:border-slate-700'
                }`}
              />
            </div>
          ))}
          <div className="flex justify-end pt-1">
            <button
              onClick={() => runRender(format)}
              className="px-2.5 py-0.5 text-xs rounded bg-purple-600 hover:bg-purple-500 text-white"
            >
              {t.applyAndRender}
            </button>
          </div>
        </div>
      )}

      {errors && (
        <div className="flex items-start gap-1.5 px-3 py-1.5 text-xs bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200 border-b border-amber-200 dark:border-amber-800 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="break-words">{missingParam ? t.previewMissingParam.replace('{name}', missingParam) : errors}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 bg-slate-200 dark:bg-slate-900 relative">
        {loading && (
          <div className="absolute top-2 right-2 z-10 px-2 py-0.5 text-[11px] rounded bg-white/95 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-300 shadow">
            {t.rendering}
          </div>
        )}
        {format === 'PDF' && pdf && (
          <PdfViewer url={pdf.url} areas={pdf.areas} selectedId={selectedId} onSelect={onSelect} onMenu={setMenu} t={t} />
        )}
        {format === 'HTML' && html && (
          <iframe
            ref={htmlFrame}
            srcDoc={html}
            title="BIRT HTML Preview"
            onLoad={(e) => watchHtml(e.currentTarget)}
            className="w-full h-full border-0 bg-white"
          />
        )}
        {!pdfUrl && !html && !loading && !errors && (
          <div className="flex items-center justify-center h-full text-xs text-slate-500 p-4 text-center">
            {t.renderEmptyHint}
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
            { label: t.selectInOutline, onClick: () => onSelect(menu.id) },
          ]}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
