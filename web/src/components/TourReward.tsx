import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowRight, Award, GraduationCap, X } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { keysText } from '../lib/keys';
import { keysOf } from '../lib/shortcuts';
import { tourIds, type finishTour, type TOUR_TOPICS, type TourId } from '../lib/tours';
import { Mascot } from './Mascot';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import './TourReward.css';

/** `axelor`: the tour about Axelor counts too */
export function TourProgress({ done, axelor, t }: { done: readonly TourId[]; axelor: boolean; t: Messages }) {
  const ids = tourIds(axelor);
  const total = ids.length;
  const count = ids.filter((id) => done.includes(id)).length;
  return (
    <span className="block min-w-48 py-1 text-detail font-semibold text-muted-foreground">
      <span className="flex items-center justify-between gap-3">
        {t.tour.tours}
        <span className="flex items-center gap-1 text-foreground">
          {count === total && <GraduationCap aria-hidden className="size-4 text-link" />}
          {fill(t.tour.completed, { n: String(count), total: String(total) })}
        </span>
      </span>
      <span aria-hidden className="mt-1.5 flex h-1 gap-1">
        {ids.map((id, i) => <span key={id} className={i < count ? 'flex-1 rounded-full bg-success' : 'flex-1 rounded-full bg-muted-foreground/25'} />)}
      </span>
    </span>
  );
}

type TopicProps = { topic: (typeof TOUR_TOPICS)[number]; done: readonly TourId[]; axelor: boolean; t: Messages };

/** How many tours of a topic are done */
export function TopicCount({ topic, done, axelor, t }: TopicProps) {
  const ids = tourIds(axelor).filter((id) => (topic.tours as readonly TourId[]).includes(id));
  const n = ids.filter((id) => done.includes(id)).length;
  const total = ids.length;
  return (
    <span className={cn('flex items-center gap-1 text-detail tabular-nums text-muted-foreground', n === total && 'text-success')}>
      {n === total && <Award aria-hidden className="size-4" />}
      <span aria-hidden>{n}/{total}</span>
      <span className="sr-only">{fill(t.tour.topicCount, { n: String(n), total: String(total) })}</span>
    </span>
  );
}

export function TopicHeading({ topic, done, axelor, t }: TopicProps) {
  return (
    <span className={cn(SECTION_TITLE_CLASS, 'flex items-center justify-between gap-3 text-muted-foreground')}>
      {t.tour.topics[topic.id]}
      <TopicCount topic={topic} done={done} axelor={axelor} t={t} />
    </span>
  );
}

function Confetti({ pieces }: { pieces: number }) {
  return Array.from({ length: pieces }, (_, i) => {
    const angle = (i / (pieces - 1) - 0.5) * 2.8;
    const distance = 55 + (i * 19) % 46;
    return (
      <span key={i} className="tour-confetti" style={{
        '--x': Math.sin(angle) * distance + 'px',
        '--y': -Math.cos(angle) * distance + 'px',
        background: ['#ffb126', '#06be9c', '#f96996', '#739aff'][i % 4],
        animationDelay: (i % 3) * 45 + 'ms',
      } as CSSProperties} />
    );
  });
}

export function TourReward({ result, axelor, t, onDismiss, onStart }: {
  result: ReturnType<typeof finishTour>;
  axelor: boolean;
  t: Messages;
  onDismiss: () => void;
  onStart: (tour: TourId) => void;
}) {
  const { id, next, done, topic } = result;
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (hover || focus) return;
    const timer = window.setTimeout(onDismiss, 9000);
    return () => clearTimeout(timer);
  }, [hover, focus, onDismiss]);
  const tipKeys = keysOf(id === 'start' ? 'save' : 'render');
  return (
    <aside
      className="fixed bottom-10 left-4 z-40 w-96 max-w-[calc(100*var(--vw)-2rem)] rounded-dialog tour-pop bg-raised p-4 text-foreground"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      onKeyDown={(e) => { if (e.key === 'Escape') onDismiss(); }}
    >
      <div role="status">
        <div className="flex items-center gap-3 pr-7">
          <div className="relative shrink-0" aria-hidden>
            <Confetti pieces={!next ? 28 : topic ? 20 : 14} />
            <div className="tour-hop">
              <Mascot still className={next ? 'w-12' : 'w-16'} />
              {!next && <GraduationCap className="absolute -top-5 right-0 size-9 rotate-12 fill-raised text-foreground" />}
              {next && topic && <Award className="absolute -top-5 -right-3 size-6 rotate-12 fill-raised text-success" />}
            </div>
          </div>
          <div>
            <p className="text-ui font-semibold">{!next ? t.tour.graduated : topic ? fill(t.tour.topicDone, { name: t.tour.topics[topic] }) : t.tour.congratulations}</p>
            {/* The user may have left this action without keys */}
            {(tipKeys || !t.tour.tips[id].includes('{keys}')) && <p className="text-dense text-muted-foreground"><strong className="block text-foreground">{t.tour.takeaway}</strong><TourText>{fill(t.tour.tips[id], { keys: keysText(tipKeys) })}</TourText></p>}
          </div>
        </div>
        <TourProgress done={done} axelor={axelor} t={t} />
      </div>
      <IconButton label={t.closeDialog} className="absolute top-2 right-2" onClick={onDismiss}><X aria-hidden /></IconButton>
      {next && (
        <Button size="sm" variant="outline" className="mt-2 h-auto min-h-7 w-full whitespace-normal" onClick={() => { onDismiss(); onStart(next); }}>
          {fill(t.tour.upNext, { name: t.tour.list[next].title })}<ArrowRight aria-hidden />
        </Button>
      )}
    </aside>
  );
}
