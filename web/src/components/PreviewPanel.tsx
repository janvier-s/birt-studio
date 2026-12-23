import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, FileText, Globe, RefreshCw, Sliders } from 'lucide-react';
import { api } from '../api';
import type { ElementNode } from '../types';

interface Props {
  renderVersion: number;
  parameters: ElementNode[];
}

export function PreviewPanel({ renderVersion, parameters }: Props) {
  const [format, setFormat] = useState<'PDF' | 'HTML'>('PDF');
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [showParams, setShowParams] = useState(false);
  const [loading, setLoading] = useState(false);
  const [renderMs, setRenderMs] = useState<number | null>(null);
  const [errors, setErrors] = useState<string>('');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);

  // Pre-populate defaults when report parameters change
  useEffect(() => {
    const defaults: Record<string, string> = {};
    for (const p of parameters) {
      if (p.name && p.defaultValue) defaults[p.name] = p.defaultValue;
    }
    setParamValues((prev) => ({ ...defaults, ...prev }));
  }, [parameters]);

  async function runRender(targetFormat = format) {
    setLoading(true);
    setErrors('');
    try {
      const res = await api.render(targetFormat, paramValues);
      setRenderMs(res.renderMs);
      setErrors(res.errors);
      if (targetFormat === 'PDF') {
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = res.pdfUrl;
        setPdfUrl(res.pdfUrl);
        setHtml(null);
      } else {
        setHtml(res.html);
        setPdfUrl(null);
      }
    } catch (e: any) {
      setErrors(e.message || 'Render failed');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (renderVersion === 0) return;
    const t = setTimeout(() => {
      runRender(format);
    }, 200);
    return () => clearTimeout(t);
  }, [renderVersion, format]);

  return (
    <div className="flex flex-col h-full bg-slate-950 border-r border-slate-800 min-w-0">
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-800 bg-slate-900/70 shrink-0 gap-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setFormat('PDF')}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
              format === 'PDF' ? 'bg-rose-600/25 text-rose-300 font-medium' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            onClick={() => setFormat('HTML')}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
              format === 'HTML' ? 'bg-sky-600/25 text-sky-300 font-medium' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            HTML
          </button>
        </div>

        <div className="flex items-center gap-2">
          {renderMs !== null && (
            <span className="text-[11px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-1.5 py-0.5 rounded">
              {renderMs} ms
            </span>
          )}
          {parameters.length > 0 && (
            <button
              onClick={() => setShowParams((v) => !v)}
              className={`flex items-center gap-1 px-2 py-0.5 text-xs rounded ${
                showParams ? 'bg-purple-600/30 text-purple-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3 h-3" />
              Params ({parameters.length})
            </button>
          )}
          <button
            onClick={() => runRender(format)}
            disabled={loading}
            className="flex items-center gap-1 px-2 py-0.5 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Re-render now"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            Render
          </button>
        </div>
      </div>

      {showParams && parameters.length > 0 && (
        <div className="p-2.5 border-b border-slate-800 bg-slate-900/50 space-y-1.5 shrink-0">
          {parameters.map((p) => (
            <div key={p.id} className="grid grid-cols-[120px_1fr] items-center gap-2 text-xs">
              <span className="text-slate-300 truncate" title={p.promptText || p.name || ''}>
                {p.name}
                {p.isRequired ? ' *' : ''}
              </span>
              <input
                type="text"
                value={paramValues[p.name || ''] || ''}
                onChange={(e) => setParamValues((prev) => ({ ...prev, [p.name || '']: e.target.value }))}
                placeholder={p.dataType || 'value'}
                className="px-2 py-0.5 text-xs font-mono bg-slate-950 border border-slate-700 rounded text-slate-200"
              />
            </div>
          ))}
          <div className="flex justify-end pt-1">
            <button
              onClick={() => runRender(format)}
              className="px-2.5 py-0.5 text-xs rounded bg-purple-600 hover:bg-purple-500 text-white"
            >
              Apply & Render
            </button>
          </div>
        </div>
      )}

      {errors && (
        <div className="flex items-start gap-1.5 px-3 py-1.5 text-xs bg-amber-950/80 text-amber-200 border-b border-amber-800 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="break-words">{errors}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 bg-slate-900 relative">
        {loading && (
          <div className="absolute top-2 right-2 z-10 px-2 py-0.5 text-[11px] rounded bg-slate-950/90 border border-slate-700 text-blue-300">
            Rendering...
          </div>
        )}
        {format === 'PDF' && pdfUrl && (
          <iframe src={pdfUrl} title="BIRT PDF Preview" className="w-full h-full border-0 bg-white" />
        )}
        {format === 'HTML' && html && (
          <iframe srcDoc={html} title="BIRT HTML Preview" className="w-full h-full border-0 bg-white" />
        )}
        {!pdfUrl && !html && !loading && (
          <div className="flex items-center justify-center h-full text-xs text-slate-500">
            Click Render to preview via warm BIRT ReportEngine.
          </div>
        )}
      </div>
    </div>
  );
}
