import { Check, Dumbbell, GraduationCap, Play, RotateCcw } from 'lucide-react';
import type { Messages } from '../../i18n';
import { axelorText } from '../../lib/axelor-mode';
import { cn, FOCUS_RING } from '../../lib/cn';
import { fill } from '../../lib/data-text';
import { useSetting } from '../../lib/settings';
import { hasPractice, nextTour, pausedTour, tourIds, TOUR_TOPICS, TOURS, toursSeen, type TourId } from '../../lib/tours';
import { Mascot } from '../Mascot';
import { TOPIC_COLOR, TourPicture } from '../TourPicture';
import { countText, TopicCount } from '../TourReward';
import { Button } from '../ui/button';

type Start = (tour: TourId, from?: number) => void;

/** In a list of tours, "Tuto" in front of each name says nothing */
const shortTitle = (id: TourId, t: Messages) => t.tour.list[id].title.replace(/^Tuto /, '');

/** One mark for each tour */
function Marks({ ids, done, className }: { ids: readonly TourId[]; done: readonly TourId[]; className?: string }) {
  // Filled from the left, whatever the order they were taken in
  const n = ids.filter((id) => done.includes(id)).length;
  return (
    <span aria-hidden className={cn('flex h-1.5 gap-1', className)}>
      {ids.map((id, i) => <span key={id} className={cn('flex-1 rounded-full', i < n ? 'bg-success' : 'bg-muted-foreground/25')} />)}
    </span>
  );
}

/** What to do now: the tour left in the middle, or the next one */
function Hero({ done, axelor, onStart, t }: { done: readonly TourId[]; axelor: boolean; onStart: Start; t: Messages }) {
  const own = t.tour;
  const ids = tourIds(axelor);
  const next = nextTour(done, pausedTour(), axelor);
  const steps = next && TOURS[next.tour].steps;
  return (
    <section aria-label={next ? own.list[next.tour].title : own.graduated} className="shrink-0 overflow-hidden rounded-dialog border border-primary/25 bg-primary/8">
      <div className="flex items-center gap-5 px-6 py-5">
        <div className="min-w-0 flex-1">
          {next && steps ? (
            <>
              <p className="text-dense font-medium text-link">{next.resume ? own.hero.resume : done.length ? own.hero.next : own.hero.first}</p>
              <h3 className="mt-0.5 text-[22px] font-semibold leading-7 tracking-tight">{shortTitle(next.tour, t)}</h3>
              <p className="mt-1 max-w-[52ch] text-dense text-muted-foreground">{own.list[next.tour].about}</p>
              <ol aria-label={own.hero.steps} className="mt-3.5 grid max-w-[480px] gap-x-6 gap-y-1.5 text-dense @lg:grid-cols-2">
                {steps.map(({ id }, i) => {
                  const seen = i < next.step;
                  const here = next.resume && i === next.step;
                  return (
                    <li key={id} aria-current={here ? 'step' : undefined} className={cn('flex items-center gap-2', seen && 'text-muted-foreground', here && 'font-semibold')}>
                      <span aria-hidden className={cn('flex size-4.5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums', seen ? 'bg-success/15 text-success' : here ? 'bg-link text-background' : 'bg-background text-muted-foreground')}>
                        {seen ? <Check className="size-3" /> : i + 1}
                      </span>
                      {/* A few names already carry a number */}
                      <span className="min-w-0 truncate">{own.list[next.tour].steps[id][0].replace(/^\d+\. /, '')}</span>
                    </li>
                  );
                })}
              </ol>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={() => onStart(next.tour, next.step)}><Play aria-hidden />{next.resume ? own.resume : own.start}</Button>
                {next.resume && <Button variant="ghost" onClick={() => onStart(next.tour, 0)}>{own.restart}</Button>}
              </div>
            </>
          ) : (
            <>
              <h3 className="text-[22px] font-semibold leading-7 tracking-tight">{own.graduated}</h3>
              <p className="mt-1 max-w-[52ch] text-dense text-muted-foreground">{own.hero.all}</p>
            </>
          )}
        </div>
        <div aria-hidden className="relative hidden shrink-0 @lg:block @2xl:pr-3">
          <Mascot className={next ? 'w-24 @2xl:w-32' : 'w-24'} />
          {!next && <GraduationCap className="absolute -top-5 right-0 size-11 rotate-12 fill-background text-foreground" />}
        </div>
      </div>
      <div className="flex items-center gap-4 border-t border-primary/20 px-6 py-3">
        <Marks ids={ids} done={done} className="flex-1" />
        <span className="shrink-0 text-dense font-medium tabular-nums">{countText(ids.filter((id) => done.includes(id)).length, ids.length, t)}</span>
      </div>
    </section>
  );
}

/** The whole tile starts the tour */
function TourTile({ id, done, calm, next, onStart, t }: { id: TourId; done: boolean; /** Done, while others still wait */ calm: boolean; next: boolean; onStart: Start; t: Messages }) {
  const own = t.tour;
  const { title, about } = own.list[id];
  return (
    <button
      type="button"
      data-setting={title}
      aria-label={fill(done ? own.againOne : own.startOne, { name: title })}
      aria-describedby={`tour-about-${id}`}
      onClick={() => onStart(id)}
      className={cn('group flex h-full w-full cursor-pointer flex-col rounded-card border bg-background p-2 text-left transition-colors hover:border-muted-foreground/60', next ? 'border-primary/70' : 'border-border', FOCUS_RING)}
    >
      <TourPicture id={id} className={cn('transition-opacity', calm && 'opacity-50 group-hover:opacity-100')} />
      <span id={`tour-about-${id}`} className="flex w-full flex-1 flex-col px-1.5 pb-1 pt-2.5">
        <span className="text-ui font-semibold leading-5 text-foreground">{shortTitle(id, t)}</span>
        <span className="mt-1 text-detail text-muted-foreground">{about}</span>
        <span className="mt-auto flex items-center gap-3 pt-3 text-detail text-muted-foreground">
          {done
            ? <span className="flex items-center gap-1 text-success"><Check aria-hidden className="size-3.5" />{own.done}</span>
            : <span>{fill(own.stepCount, { n: String(TOURS[id].steps.length) })}</span>}
          {!done && hasPractice(id) && <span className="flex items-center gap-1"><Dumbbell aria-hidden className="size-3.5" />{own.exercise}</span>}
          <span aria-hidden className="ml-auto flex items-center gap-1 transition-colors group-hover:text-foreground group-focus-visible:text-foreground">
            {done && own.again}{done ? <RotateCcw className="size-3.5" /> : <Play className="size-3.5" />}
          </span>
        </span>
      </span>
    </button>
  );
}

/** The page of the settings. `axelor`: the tour about Axelor is one of the tours, not an optional one. */
export function ToursPage({ onStart, axelor, t }: { onStart: Start; axelor: boolean; t: Messages }) {
  const [lang] = useSetting('lang');
  const { done } = toursSeen();
  const next = nextTour(done, pausedTour(), axelor)?.tour;
  const tiles = (ids: readonly TourId[], color: string) => (
    <ul className={cn('grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3', color)}>
      {ids.map((id) => <li key={id}><TourTile id={id} done={done.includes(id)} calm={Boolean(next) && done.includes(id)} next={id === next} onStart={onStart} t={t} /></li>)}
    </ul>
  );
  return (
    <>
      <Hero done={done} axelor={axelor} onStart={onStart} t={t} />
      {TOUR_TOPICS.map((topic) => {
        const ids = topic.tours.filter((id) => tourIds(axelor).includes(id));
        return (
          <section key={topic.id} aria-label={t.tour.topics[topic.id]} className="flex shrink-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <h3 data-setting={t.tour.topics[topic.id]} className="scroll-mt-4 text-ui font-semibold">{t.tour.topics[topic.id]}</h3>
              <span className="flex items-center gap-2.5">
                <Marks ids={ids} done={done} className="w-24" />
                <TopicCount topic={topic} done={done} axelor={axelor} t={t} />
              </span>
            </div>
            {tiles(ids, TOPIC_COLOR[topic.id])}
          </section>
        );
      })}
      {!axelor && (
        <details className="shrink-0">
          <summary className={cn('w-fit cursor-pointer rounded-control text-dense text-muted-foreground', FOCUS_RING)}>{axelorText(lang).optionalTour}</summary>
          <div className="mt-3">{tiles(['axelor'], TOPIC_COLOR.expert)}</div>
        </details>
      )}
    </>
  );
}
