import { useEffect, useLayoutEffect, useRef } from 'react';
import { elementIdFromInstance } from '../../lib/element-ref';
import { addDownloadedFonts } from '../../lib/font-library';
import { hoveredFrom, onHover } from '../../lib/hover';
import { isOwnAddress } from '../../lib/page-key';
import { outsideLink } from '../../lib/preview-html';
import type { OutputFormat } from './output-format';
import type { PickedText } from '../PreviewTextBar';
import type { useReportNotes } from '../ReportNotes';

interface Options {
  html: string | null;
  htmlWidth: number;
  format: OutputFormat;
  appDark: boolean;
  annotating: boolean;
  all: ReturnType<typeof useReportNotes>;
  selectedId: number | null;
  onSelect: (id: number) => void;
  setActiveNote: (id: string) => void;
  setAnnotating: (active: boolean) => void;
  setMenu: (menu: { x: number; y: number; id: number } | null) => void;
  setPicked: (text: PickedText | null) => void;
}

/** Keep the report iframe in sync with the outline, selection and notes. */
export function useHtmlPreview({
  html, htmlWidth, format, appDark, annotating, all, selectedId, onSelect,
  setActiveNote, setAnnotating, setMenu, setPicked,
}: Options) {
  const { notes } = all;
  const htmlFrame = useRef<HTMLIFrameElement>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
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
    const unsubscribe = onHover(show);
    return () => {
      unsubscribe();
      hoveredHtml.current = [];
    };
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

  const htmlListeners = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => {
    htmlListeners.current?.abort();
    htmlListeners.current = null;
  }, [html, format]);

  // Clicks in the HTML preview: find the report element behind the clicked spot
  function watchHtml(frame: HTMLIFrameElement) {
    htmlListeners.current?.abort();
    const doc = frame.contentDocument;
    if (!doc) return;
    const listeners = new AbortController();
    htmlListeners.current = listeners;
    const listen = <K extends keyof DocumentEventMap>(event: K, handler: (e: DocumentEventMap[K]) => void) => {
      doc.addEventListener(event, handler, { signal: listeners.signal });
    };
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
      // A relative one leads nowhere: the report is not a page of the app, nor of a site it would name
      const url = outsideLink(href);
      if (url && !isOwnAddress(url.href)) window.open(url, '_blank', 'noopener');
      return true;
    };
    listen('mousedown', () => {
      setMenu(null);
      setPicked(null);
    });
    listen('scroll', () => setPicked(null));
    // Once the browser has the final selection
    let pending: number | undefined;
    listeners.signal.addEventListener('abort', () => clearTimeout(pending), { once: true });
    listen('mouseup', () => {
      clearTimeout(pending);
      pending = window.setTimeout(readSelection);
    });
    const readSelection = () => {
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
    };
    listen('auxclick', followLink);
    listen('keydown', (e) => {
      if (e.key === 'Escape') setAnnotating(false);
    });
    // While annotating, the element that a click would take
    listen('mouseover', (e) => {
      if (!htmlRef.current.annotating) return;
      const el = boxOf(e.target as Element | null);
      hoverHtml(el ? [el as HTMLElement] : []);
    });
    listen('mouseleave', () => htmlRef.current.annotating && hoverHtml([]));
    listen('click', (e) => {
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
    listen('contextmenu', (e) => {
      const id = idAt(e);
      if (id == null) return;
      e.preventDefault();
      selectRef.current(id);
      const box = frame.getBoundingClientRect();
      const scale = box.width / frame.offsetWidth;
      setMenu({ x: box.left + e.clientX * scale, y: box.top + e.clientY * scale, id });
    });
  }

  return { htmlFrame, watchHtml, markHtml, annotateHtml };
}
