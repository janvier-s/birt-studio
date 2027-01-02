// The status bar: shown, hidden, or shown only while it has something to say.
export type StatusBarSetting = 'shown' | 'auto' | 'hidden';

/** How long it stays after the last message or a successful render, in ms. */
export const STATUS_BAR_HOLD_MS = 4000;

export interface StatusBarNews {
  /** The message shown in the bar, empty when there is none. */
  message: string;
  /** A render is running. */
  busy: boolean;
  /** The last render failed. */
  failed: boolean;
  /** A render finished. */
  rendered: boolean;
}

/** Something worth showing: a message, a render running or done, or a failure. */
export function statusBarHasNews(news: StatusBarNews): boolean {
  return news.message.trim() !== '' || news.busy || news.failed || news.rendered;
}

/** It stays while the news lasts: a render in progress, or one that failed. */
export function statusBarStays(news: Pick<StatusBarNews, 'busy' | 'failed'>): boolean {
  return news.busy || news.failed;
}

/** Whether the bar is on screen. In `auto`, `awake` is true right after some news. */
export function statusBarShown(setting: StatusBarSetting, awake: boolean): boolean {
  return setting === 'shown' || (setting === 'auto' && awake);
}
