import { useEffect, useState } from 'react';
import type { Messages } from '../i18n';
import { api } from '../api';
import { waitText, type RenderStatus } from '../lib/render-wait';
import { Button } from './ui/button';
import { Spinner } from './ui/spinner';

/** While pages are made. A long wait says how long and what is going on, and can be stopped. */
export function RenderProgress({ id, since, onStop, t }: { id: string; since: number; onStop: () => void; t: Messages }) {
  const [now, setNow] = useState(since);
  const [status, setStatus] = useState<RenderStatus | null>(null);
  const [stopping, setStopping] = useState(false);
  const seconds = Math.floor((now - since) / 1000);
  const long = seconds >= 20;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!long) return;
    let live = true;
    const ask = () => void api.renderStatus(id).then((answer) => live && setStatus(answer), () => {});
    ask();
    const timer = setInterval(ask, 2000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, long]);
  return (
    <div className="absolute right-4 top-2 z-10 flex max-w-[calc(100%-2rem)] items-center gap-1.5 rounded-full border border-border bg-raised px-2.5 py-1 text-detail text-link shadow-float">
      <Spinner className="size-3.5 shrink-0" />
      {/* Read aloud when the work changes, not at each second */}
      <span role="status" className="truncate">{stopping ? t.renderWait.stopping : long ? waitText(status, t.renderWait) : t.rendering}</span>
      {long && <span className="shrink-0 tabular-nums text-muted-foreground">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
      {long && (
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={stopping}
          onClick={() => {
            setStopping(true);
            onStop();
          }}
        >
          {t.renderWait.stop}
        </Button>
      )}
    </div>
  );
}
