// What the main window tells the separate preview window. Both come from this computer, in the same browser.

export interface PreviewSnapshot {
  report: string;
  /** Stable report path identity so two reports sharing a filename never collide */
  path?: string;
  format: 'PDF' | 'HTML';
  pdf?: Blob;
  html?: string;
  trusted?: boolean;
  /** True only when the user explicitly allowed remote http(s) images for this trusted HTML preview */
  remoteImages?: boolean;
  /** When the render ended */
  at: number;
}

export type PreviewStatus = 'idle' | 'rendering' | 'failed';

export type PreviewMessage =
  /** From the separate window, every few seconds. `have`: the time of the render it shows, 0 for none */
  | { type: 'ask'; have: number }
  /** From a main window, `from`: `snapshot` is null when the open report has no preview yet */
  | { type: 'snapshot'; from: string; snapshot: PreviewSnapshot | null; status: PreviewStatus; report: string; path?: string }
  | { type: 'status'; from: string; status: PreviewStatus; report: string; path?: string }
  /** The main window, or its preview, closes */
  | { type: 'bye'; from: string };

export const PREVIEW_CHANNEL = 'birt-studio-preview';
export const DETACHED_QUERY = 'detachedPreview';
/** Without news of the main window, the separate one asks again */
export const ASK_EVERY = 2000;

export const isDetached = (search: string) => new URLSearchParams(search).get(DETACHED_QUERY) === '1';
export const channelWorks = () => typeof BroadcastChannel === 'function';

export interface PreviewLink {
  send: (message: PreviewMessage) => void;
  close: () => void;
}

/** null when the browser has no channel between windows */
export function openPreviewLink(onMessage: (message: PreviewMessage) => void): PreviewLink | null {
  if (!channelWorks()) return null;
  const channel = new BroadcastChannel(PREVIEW_CHANNEL);
  channel.onmessage = (e: MessageEvent<PreviewMessage>) => {
    if (typeof e.data?.type === 'string') onMessage(e.data);
  };
  return { send: (message) => channel.postMessage(message), close: () => channel.close() };
}
