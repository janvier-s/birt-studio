// The zoom of the whole app: the CSS `zoom` of the page. The steps come from Oleafly (src/lib/app-zoom.tsx, commit fde5a8e),
// Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later; Oleafly asks its window for the zoom, a web page cannot.
//
// With a CSS zoom, sizes given in styles are those before the zoom, but the browser still answers positions (mouse, boxes, window)
// after the zoom. The panels, the code editor, the menus and the terminal all mix the two. So the answers are corrected here, once:
// the whole app then sees a smaller or larger window, exactly as with the zoom of the browser.
import { APP_ZOOMS, getSetting, setSetting } from './settings';

/** Widths where the bars change, in the pixels of the app: see `under-960` and the others in index.css */
const WIDTHS = [820, 960, 1100, 1280];
export const NARROW = 1100;

let zoom = 1;
/** 1 for a browser that already answers the boxes before the zoom (old Safari) */
let boxes = 1;

/** Replaces what a getter answers. A browser without it is left alone. */
function getter(owner: object | undefined, name: string, change: (value: number) => number) {
  const own = owner && Object.getOwnPropertyDescriptor(owner, name);
  if (!own?.get || !own.configurable) return;
  Object.defineProperty(owner, name, {
    ...own,
    get() {
      const value = own.get!.call(this);
      return typeof value === 'number' && zoom !== 1 ? change(value) : value;
    },
  });
}

const smaller = (box: DOMRect) => new DOMRect(box.x / boxes, box.y / boxes, box.width / boxes, box.height / boxes);

function install() {
  for (const type of [Element, Range]) {
    const { getBoundingClientRect, getClientRects } = type.prototype;
    type.prototype.getBoundingClientRect = function (this: Element & Range) {
      const box = getBoundingClientRect.call(this);
      return boxes === 1 ? box : smaller(box);
    };
    type.prototype.getClientRects = function (this: Element & Range) {
      const list = getClientRects.call(this);
      if (boxes === 1) return list;
      const all = Array.from(list, smaller);
      return Object.assign(all, { item: (i: number) => all[i] ?? null }) as unknown as DOMRectList;
    };
  }
  const divide = (n: number) => n / zoom;
  // Some browsers keep a few of them on the parent of the mouse events
  for (const name of ['clientX', 'clientY', 'pageX', 'pageY', 'x', 'y', 'offsetX', 'offsetY', 'layerX', 'layerY', 'movementX', 'movementY']) for (const type of [MouseEvent, UIEvent]) getter(type.prototype, name, divide);
  for (const name of ['innerWidth', 'innerHeight']) getter(window, name, divide);
  for (const name of ['width', 'height']) getter(window.VisualViewport?.prototype, name, divide);
  getter(Element.prototype, 'currentCSSZoom', divide);
  // Sharp PDF pages: they are drawn with as many points as the screen has
  getter(window, 'devicePixelRatio', (n) => n * zoom);
  // Only the page itself answers with the size of the window
  for (const name of ['clientWidth', 'clientHeight'] as const) {
    const { get } = Object.getOwnPropertyDescriptor(Element.prototype, name)!;
    Object.defineProperty(document.documentElement, name, { configurable: true, get: () => Math.round(get!.call(document.documentElement) / zoom) });
  }
  const points = Document.prototype as unknown as Record<string, ((x: number, y: number, ...rest: unknown[]) => unknown) | undefined>;
  for (const name of ['elementFromPoint', 'elementsFromPoint', 'caretRangeFromPoint', 'caretPositionFromPoint']) {
    const original = points[name];
    if (original) points[name] = function (this: Document, x, y, ...rest) { return original.call(this, x * zoom, y * zoom, ...rest); };
  }
}

let installed = false;

function markWidth() {
  document.documentElement.dataset.under = WIDTHS.filter((width) => window.innerWidth < width).join(' ');
}

export function applyZoom() {
  const next = Number(getSetting('zoom')) / 100;
  if (!installed) {
    installed = true;
    install();
    window.addEventListener('resize', markWidth);
    markWidth();
  }
  if (next === zoom) return;
  const root = document.documentElement;
  root.style.zoom = next === 1 ? '' : String(next);
  // For the sizes counted from the window: see --vh and --vw
  root.style.setProperty('--app-zoom', String(next));
  boxes = 1;
  zoom = 1;
  // The width of the page before the correction, compared with what its style gives
  const answered = document.body.getBoundingClientRect().width / document.body.offsetWidth;
  boxes = Math.abs(answered - next) < Math.abs(answered - 1) ? next : 1;
  zoom = next;
  window.dispatchEvent(new Event('resize'));
}

/** One step up or down, or back to 100 % */
export function zoomStep(direction: 1 | -1 | 0) {
  const at = APP_ZOOMS.indexOf(getSetting('zoom')) + direction;
  setSetting('zoom', direction === 0 ? '100' : APP_ZOOMS[Math.min(APP_ZOOMS.length - 1, Math.max(0, at))]);
}

/** A browser has its own zoom keys, and keeps them. The window of the app has none. */
export function zoomKeys(e: KeyboardEvent) {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
  const direction = e.key === '+' || e.key === '=' ? 1 : e.key === '-' ? -1 : e.key === '0' ? 0 : null;
  if (direction === null) return;
  e.preventDefault();
  zoomStep(direction);
}
export const OWN_WINDOW = '__TAURI_INTERNALS__' in globalThis;
