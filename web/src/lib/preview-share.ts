// The main window's side of the separate preview window: answers its questions, and tells it about each render.
import { useEffect, useRef } from 'react';
import { DETACHED_QUERY, openPreviewLink, type PreviewLink, type PreviewSnapshot, type PreviewStatus } from './preview-channel';

/** false: the browser blocked the window */
export type OpenDetached = () => boolean;

export function usePreviewShare({ report, path, status, snapshot }: { report: string; path?: string; status: PreviewStatus; snapshot: PreviewSnapshot | null }): OpenDetached {
  const id = useRef('');
  id.current ||= crypto.randomUUID();
  const link = useRef<PreviewLink | null>(null);
  const now = useRef({ report, path, status, snapshot });
  now.current = { report, path, status, snapshot };

  useEffect(() => {
    const from = id.current;
    const opened = openPreviewLink((message) => {
      if (message.type !== 'ask') return;
      const { snapshot, status, report, path } = now.current;
      // Asked every few seconds: the pages only go to a window that does not have them
      if ((snapshot?.at ?? 0) === message.have) opened?.send({ type: 'status', from, status, report, path });
      else opened?.send({ type: 'snapshot', from, snapshot, status, report, path });
    });
    link.current = opened;
    const leave = () => opened?.send({ type: 'bye', from });
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
      opened?.close();
      link.current = null;
    };
  }, []);

  useEffect(() => link.current?.send({ type: 'snapshot', from: id.current, snapshot, status: now.current.status, report, path }), [snapshot, report, path]);
  useEffect(() => link.current?.send({ type: 'status', from: id.current, status, report, path }), [status]);

  return () => window.open(`/?${DETACHED_QUERY}=1&from=${id.current}`, 'birt-studio-detached-preview', 'popup,width=900,height=1000') !== null;
}
