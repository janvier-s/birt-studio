import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { getMessages } from '../i18n';
import { addDownloadedFonts } from '../lib/font-library';
import { isDark, watchLook } from '../lib/look';
import { ASK_EVERY, openPreviewLink, type PreviewSnapshot, type PreviewStatus } from '../lib/preview-channel';
import { previewHtml } from '../lib/preview-html';
import { previewExtrasText } from '../lib/preview-extras-text';
import { useSetting } from '../lib/settings';
import { HtmlZoom, contentWidth } from './HtmlZoom';
import { PdfViewer } from './PdfViewer';
import { Badge } from './ui/badge';
import { EmptyState } from './ui/empty';
import { InlineAlert } from './ui/inline-alert';

const NONE: never[] = [];
const nothing = () => {};

/** The preview alone in its window. It asks the main window for the pages, and follows each new render. */
export function DetachedPreview() {
  const [lang] = useSetting('lang');
  document.documentElement.lang = lang;
  const t = getMessages(lang);
  const s = previewExtrasText().detached;
  const [snapshot, setSnapshot] = useState<PreviewSnapshot | null>(null);
  const shownHtml = snapshot?.format === 'HTML' ? snapshot.html : null;
  const shownRemote = Boolean(snapshot?.trusted && snapshot?.remoteImages);
  const frameHtml = useMemo(() => (shownHtml ? previewHtml(shownHtml, shownRemote) : ''), [shownHtml, shownRemote]);
  const [status, setStatus] = useState<PreviewStatus>('idle');
  const [connected, setConnected] = useState(false);
  const [works, setWorks] = useState(true);
  const [report, setReport] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [pages, setPages] = useState<{ current: number; total: number } | null>(null);
  const [htmlWidth, setHtmlWidth] = useState(0);
  const [appDark, setAppDark] = useState(isDark);
  const [pdfDark] = useSetting('pdfDark');
  const heard = useRef(0);
  const shownAt = useRef(0);
  const shownReport = useRef('');
  const shownPath = useRef('');
  /** BIRT Studio can be open in several tabs: this window follows the one that opened it, until it closes */
  const followed = useRef(new URLSearchParams(location.search).get('from'));

  useEffect(() => watchLook(() => setAppDark(isDark())), []);

  useEffect(() => {
    const link = openPreviewLink((message) => {
      if (message.type === 'ask') return;
      const silent = Date.now() - heard.current > ASK_EVERY * 3;
      if (followed.current && message.from !== followed.current && !(heard.current && silent)) return;
      if (message.type === 'bye') {
        followed.current = null;
        return setConnected(false);
      }
      followed.current = message.from;
      heard.current = Date.now();
      setConnected(true);
      setStatus(message.status);
      if (message.report) setReport(message.report);
      if (message.type !== 'snapshot') return;
      // The same pages again: nothing moves
      if (message.snapshot && message.snapshot.at === shownAt.current) return;
      // The main window was reloaded: its last pages stay here until it has new ones, unless it opens another report
      const sameReport = message.path
        ? message.path === shownPath.current
        : !message.report || message.report === shownReport.current;
      if (!message.snapshot && sameReport) return;
      shownAt.current = message.snapshot?.at ?? 0;
      shownReport.current = message.snapshot?.report ?? '';
      shownPath.current = message.snapshot?.path ?? '';
      setSnapshot(message.snapshot);
    });
    if (!link) return setWorks(false);
    const ask = () => link.send({ type: 'ask', have: shownAt.current });
    // Without an answer from the tab that opened this window, any other will do
    heard.current = Date.now();
    ask();
    // The main window may be reloaded, or open later
    const timer = window.setInterval(() => {
      if (Date.now() - heard.current > ASK_EVERY * 3) setConnected(false);
      ask();
    }, ASK_EVERY);
    return () => {
      window.clearInterval(timer);
      link.close();
    };
  }, []);

  useEffect(() => {
    setPages(null);
    if (!snapshot?.pdf) return setUrl(null);
    const made = URL.createObjectURL(snapshot.pdf);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [snapshot]);

  const name = report || snapshot?.report || '';
  useEffect(() => {
    document.title = name ? `${name} · ${s.title}` : `${s.title} · BIRT Studio`;
  }, [name, lang]);

  const state = !connected ? 'waiting' : status === 'rendering' ? 'rendering' : 'live';
  return (
    <div className="flex flex-col bg-background text-foreground" style={{ height: 'calc(100vh / var(--app-zoom, 1))' }} data-testid="detached-preview">
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3 text-dense">
        <h1 className="min-w-0 truncate font-medium" title={name}>{name || s.title}</h1>
        {snapshot && <Badge className="font-mono">{snapshot.format}</Badge>}
        {pages && snapshot?.format === 'PDF' && <span className="whitespace-nowrap text-detail text-muted-foreground" data-testid="detached-pages">{s.pages(pages.current, pages.total)}</span>}
        <span className="flex-1" />
        {snapshot && <span className="hidden whitespace-nowrap text-detail text-muted-foreground sm:inline">{s.updated(new Date(snapshot.at).toLocaleTimeString(lang))}</span>}
        <Badge role="status" tone={state === 'live' ? 'success' : 'warning'}>{s[state]}</Badge>
      </header>
      {!works && <InlineAlert tone="warning" className="m-2 shrink-0" title={s.unsupported} />}
      {connected && status === 'failed' && snapshot && <InlineAlert tone="warning" className="m-2 shrink-0" title={s.failed} />}
      <main className="relative min-h-0 flex-1 bg-desk">
        {snapshot?.format === 'PDF' && url && (
          <PdfViewer
            url={url}
            areas={NONE}
            notes={NONE}
            activeNote={null}
            onNote={nothing}
            annotating={false}
            onZone={nothing}
            draft={null}
            selectedId={null}
            onSelect={nothing}
            onMenu={nothing}
            onText={nothing}
            onPage={(current, total) => setPages({ current, total })}
            dark={pdfDark === 'on' || (pdfDark === 'follow' && appDark)}
            searching={false}
            onCloseSearch={nothing}
            t={t}
          />
        )}
        {snapshot?.format === 'HTML' && snapshot.html && (
          <HtmlZoom needed={htmlWidth} t={t}>{(style) => (
            <iframe
              style={style}
              srcDoc={frameHtml}
              // As in the main window: a script in the report would act as the app
              sandbox="allow-same-origin"
              title={t.previewFormat}
              onLoad={(e) => {
                const doc = e.currentTarget.contentDocument;
                if (doc) {
                  addDownloadedFonts(doc);
                  // A link would replace the report with a page inside the app
                  doc.addEventListener('click', (click) => (click.target as Element | null)?.closest('a[href], area[href]') && click.preventDefault());
                }
                setHtmlWidth(contentWidth(e.currentTarget));
              }}
              className="origin-top-left border-0 bg-paper shadow"
            />
          )}</HtmlZoom>
        )}
        {!snapshot && works && <EmptyState icon={<FileText />} title={s.empty} className="absolute inset-0" />}
      </main>
    </div>
  );
}
