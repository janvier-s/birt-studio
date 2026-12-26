// Adapted from Oleafly (src/components/tour/TourGuide.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Compass, Play, X } from 'lucide-react';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { cardPlace, rememberTour, sidebar, stepAfter, TOUR_IDS, TOURS, toursSeen, type TourId } from '../lib/tours';
import { Modal } from './Modal';
import { SettingRow } from './settings/SettingRow';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { IconButton } from './ui/icon-button';

/** A panel takes a moment to appear after its button is pressed */
const WAIT_MS = 700;
/** Nothing had to be opened: a target that is not there will not come */
const ABSENT_MS = 150;
const FOLLOW_MS = 150;
const MARGIN = 5;

type Box = { left: number; top: number; width: number; height: number };

function onScreen(selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      const box = el.getBoundingClientRect();
      if (box.width > 4 && box.height > 4) return el;
    }
  }
  return null;
}

/** In a narrow window the sidebar lies over the panels: it would hide the target */
function uncover(target: HTMLElement, t: Messages) {
  const side = document.querySelector<HTMLElement>('[data-tour="sidebar"]');
  if (!side || side.contains(target) || getComputedStyle(side).position !== 'absolute') return;
  const button = onScreen([sidebar(t)]);
  if (button?.getAttribute('aria-pressed') === 'true') button.click();
}

/** The part of an element inside the window */
function boxOf(el: HTMLElement): Box {
  const box = el.getBoundingClientRect();
  const left = Math.max(MARGIN, box.left - MARGIN);
  const top = Math.max(MARGIN, box.top - MARGIN);
  return { left, top, width: Math.min(innerWidth - MARGIN, box.right + MARGIN) - left, height: Math.min(innerHeight - MARGIN, box.bottom + MARGIN) - top };
}

/** One tour. It only shows and hides panels: it never touches the report, and its card keeps the keys and the clicks for itself. */
export function TourGuide({ tour, hasReport, onClose, t }: { tour: TourId; hasReport: boolean; onClose: () => void; t: Messages }) {
  const { needsReport, steps } = TOURS[tour];
  const texts = t.tour.list[tour];
  // The step looked for, and the one on the card: they differ until the target is found
  const [index, setIndex] = useState(0);
  const [at, setAt] = useState(0);
  const way = useRef<1 | -1>(1);
  const [missing, setMissing] = useState<ReadonlySet<number>>(new Set());
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const closed = needsReport && !hasReport;
  const step = steps[index];

  // Finds the target, after showing the panel it is in. A step without a target is skipped
  useEffect(() => {
    if (closed) return;
    let timer = 0;
    const start = Date.now();
    const pressed = new Set<string>();
    const look = () => {
      for (const selector of step.show?.(t) ?? []) {
        const button = onScreen([selector]);
        if (!button || pressed.has(selector)) continue;
        if ((button.getAttribute('aria-pressed') ?? button.getAttribute('aria-expanded')) === 'false') {
          pressed.add(selector);
          button.click();
          break;
        }
      }
      const found = onScreen(step.target(t));
      // A panel just opened is not laid out yet
      if (found && !pressed.size) return show(found);
      if (found && Date.now() > start + 200) return show(found);
      if (Date.now() < start + (pressed.size ? WAIT_MS : ABSENT_MS)) return void (timer = window.setTimeout(look, 50));
      const without = new Set(missing).add(index);
      const next = stepAfter(index, way.current, steps.length, without) ?? stepAfter(index, way.current === 1 ? -1 : 1, steps.length, without);
      setMissing(without);
      if (next === null) onClose();
      else setIndex(next);
    };
    const show = (found: HTMLElement) => {
      uncover(found, t);
      found.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      setAt(index);
      setTarget(found);
      setBox(boxOf(found));
    };
    look();
    return () => clearTimeout(timer);
  }, [index, closed]);

  // The page still moves under the tour: a preview arrives, the window changes size
  useEffect(() => {
    if (!target) return;
    const follow = () => {
      const now = target.isConnected && target.getClientRects().length ? target : onScreen(step.target(t));
      if (!now) return;
      const next = boxOf(now);
      setBox((before) => (before && (['left', 'top', 'width', 'height'] as const).every((side) => Math.abs(before[side] - next[side]) < 1) ? before : next));
    };
    const timer = window.setInterval(follow, FOLLOW_MS);
    addEventListener('resize', follow);
    return () => {
      clearInterval(timer);
      removeEventListener('resize', follow);
    };
  }, [target]);

  useLayoutEffect(() => {
    if (box && card.current) setPlace(cardPlace(box, { width: card.current.offsetWidth, height: card.current.offsetHeight }, { width: innerWidth, height: innerHeight }));
  }, [box, at]);
  useEffect(() => main.current?.focus({ preventScroll: true }), [target, at, place === null]);

  const shown = steps.map((_, i) => i).filter((i) => !missing.has(i));
  const before = stepAfter(at, -1, steps.length, missing);
  const after = stepAfter(at, 1, steps.length, missing);
  function go(next: number | null, direction: 1 | -1) {
    if (next === null) return;
    way.current = direction;
    setIndex(next);
  }
  function forward() {
    if (after !== null) return go(after, 1);
    rememberTour(tour);
    onClose();
  }

  if (closed) {
    return (
      <Dialog title={t.tour.needsBirt} closeLabel={t.closeDialog} onClose={onClose} className="max-w-md" footer={<Button variant="primary" size="sm" autoFocus onClick={onClose}>{t.tour.understood}</Button>}>
        <p>{t.tour.needsBirtText}</p>
      </Dialog>
    );
  }
  const [title, text] = texts.steps[steps[at].id];
  return (
    <Modal
      label={`${t.tour.tours} : ${texts.title}`}
      onClose={onClose}
      closeOnBackdrop={false}
      className="z-[80] bg-transparent! backdrop-blur-none!"
      onKey={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return false;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'ArrowRight') {
          if (after !== null) go(after, 1);
        } else go(before, -1);
        return true;
      }}
    >
      {box && (
        <div
          aria-hidden
          data-tour-light
          style={box}
          className="pointer-events-none fixed rounded-card shadow-[0_0_0_9999px_rgb(0_0_0/0.55)] outline-2 outline-primary outline-solid transition-[left,top,width,height] duration-300 motion-reduce:transition-none"
        />
      )}
      <div
        ref={card}
        data-tour-card={steps[at].id}
        style={place ?? { left: 0, top: 0, visibility: 'hidden' }}
        className="fixed flex w-[min(23rem,calc(100vw-24px))] flex-col rounded-dialog border border-border bg-raised p-4 text-foreground shadow-float transition-[left,top] duration-300 motion-reduce:transition-none"
      >
        <div aria-live="polite">
          <p className="text-detail font-semibold text-link">{texts.title}</p>
          <h2 className="mt-0.5 text-ui font-semibold">{title}</h2>
          <p className="mt-1 text-dense text-muted-foreground">{text}</p>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <Progress index={shown.indexOf(at)} total={shown.length} label={fill(t.tour.step, { n: String(shown.indexOf(at) + 1), total: String(shown.length) })} />
          <span className="flex-1" />
          {after !== null && <Button variant="ghost" size="sm" onClick={onClose}>{t.tour.leave}</Button>}
          {before !== null && <IconButton label={t.tour.back} variant="secondary" onClick={() => go(before, -1)}><ArrowLeft aria-hidden /></IconButton>}
          <Button ref={main} variant="primary" size="sm" onClick={forward}>{after === null ? t.tour.finish : t.tour.next}</Button>
        </div>
      </div>
    </Modal>
  );
}

function Progress({ index, total, label }: { index: number; total: number; label: string }) {
  return (
    <span role="img" aria-label={label} title={label} className="flex items-center gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn('h-1.5 rounded-full transition-all motion-reduce:transition-none', i === index ? 'w-4 bg-primary' : 'w-1.5 bg-muted-foreground/30')} />
      ))}
    </span>
  );
}

/** Offered at the first opening, in a corner: the app can be used without answering. */
export function TourOffer({ onStart, t }: { onStart: () => void; t: Messages }) {
  const [open, setOpen] = useState(() => !toursSeen().offered);
  if (!open) return null;
  const answer = () => {
    rememberTour();
    setOpen(false);
  };
  return (
    <aside aria-label={t.tour.offerTitle} className="fixed bottom-10 left-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-dialog border border-border bg-raised p-4 text-foreground shadow-float">
      <div className="flex items-start gap-2">
        <Compass aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
        <h2 className="flex-1 text-ui font-semibold">{t.tour.offerTitle}</h2>
        <IconButton label={t.closeDialog} className="-mr-1 -mt-1" onClick={answer}><X aria-hidden /></IconButton>
      </div>
      <p className="mt-1 text-dense text-muted-foreground">{t.tour.offerText}</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={answer}>{t.tour.later}</Button>
        <Button variant="primary" size="sm" onClick={() => { answer(); onStart(); }}>{t.tour.accept}</Button>
      </div>
    </aside>
  );
}

/** The page of the settings */
export function ToursPage({ onStart, t }: { onStart: (tour: TourId) => void; t: Messages }) {
  const { done } = toursSeen();
  return (
    <>
      <p className="text-dense text-muted-foreground">{t.tour.intro}</p>
      {TOUR_IDS.map((id) => (
        <SettingRow
          key={id}
          title={t.tour.list[id].title}
          hint={t.tour.list[id].about}
          control={
            <span className="flex items-center gap-2">
              {done.includes(id) && <Badge tone="success">{t.tour.done}</Badge>}
              <Button variant="outline" size="sm" aria-label={fill(t.tour.startOne, { name: t.tour.list[id].title })} onClick={() => onStart(id)}>
                <Play aria-hidden />{done.includes(id) ? t.tour.again : t.tour.start}
              </Button>
            </span>
          }
        />
      ))}
    </>
  );
}
