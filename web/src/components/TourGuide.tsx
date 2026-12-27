// Adapted from Oleafly (src/components/tour/TourGuide.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { ArrowLeft, Building2, Check, CodeXml, Database, Dumbbell, FileDown, Footprints, GraduationCap, History, LayoutTemplate, ListChecks, Play, SlidersHorizontal, Sparkles, SquareFunction, TableProperties, Wand2, Wrench, X } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { axelorText } from '../lib/axelor-mode';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { useSetting } from '../lib/settings';
import { cardPlace, hasPractice, nextTour, pauseTour, pausedTour, rememberTour, sidebar, stepAfter, tourIds, TOUR_TOPICS, TOURS, toursSeen, type PracticeId, type TourId } from '../lib/tours';
import { DataPractice } from './DataPractice';
import { LayoutPractice } from './LayoutPractice';
import { Modal } from './Modal';
import type { PracticeProps } from './PracticeDialog';
import { TablesPractice } from './TablesPractice';
import { RulesPractice } from './RulesPractice';
import { ScriptsPractice } from './ScriptsPractice';
import { AxelorPractice } from './AxelorPractice';
import { CodePractice } from './CodePractice';
import { VersionsPractice } from './VersionsPractice';
import { AiExplorePractice } from './AiExplorePractice';
import { AiBulkPractice } from './AiBulkPractice';
import { AiProPractice } from './AiProPractice';
import { SettingRow } from './settings/SettingRow';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { IconButton } from './ui/icon-button';
import { TopicHeading, TourProgress } from './TourReward';
import { Mascot } from './Mascot';
import type { UiRef } from '../lib/ui-refs';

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

/** Lights a control for a moment, without taking the clicks: the next click or key puts it out */
export function Spotlight({ what, onDone, t }: { what: Pick<UiRef, 'target' | 'show'>; onDone: () => void; t: Messages }) {
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const ref = what;
    let timer = 0;
    const start = Date.now();
    const pressed = new Set<string>();
    const done = () => onDone();
    const look = () => {
      for (const selector of ref.show?.(t) ?? []) {
        const button = onScreen([selector]);
        if (!button || pressed.has(selector)) continue;
        if ((button.getAttribute('aria-pressed') ?? button.getAttribute('aria-expanded')) === 'false') {
          pressed.add(selector);
          button.click();
          break;
        }
      }
      const found = onScreen(ref.target(t));
      if (found && (!pressed.size || Date.now() > start + 200)) {
        uncover(found, t);
        found.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        setBox(boxOf(found));
      } else if (Date.now() < start + WAIT_MS) return void (timer = window.setTimeout(look, 50));
      else setMissing(true);
      timer = window.setTimeout(done, 4000);
      addEventListener('pointerdown', done, true);
      addEventListener('keydown', done, true);
    };
    look();
    return () => {
      clearTimeout(timer);
      removeEventListener('pointerdown', done, true);
      removeEventListener('keydown', done, true);
    };
    // One look per thing asked for
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [what]);
  if (missing) return <p role="status" className="fixed bottom-10 left-4 z-[80] rounded-dialog tour-pop bg-raised px-4 py-2 text-dense text-foreground">{t.tour.notOnScreen}</p>;
  // Dimmed for a moment, and still: a pulsing veil is tiring to watch
  return box && <div aria-hidden style={box} className="pointer-events-none fixed z-[80] rounded-card shadow-[0_0_0_9999px_rgb(0_0_0/0.4)] outline-3 outline-primary outline-solid" />;
}

const PRACTICES: Record<PracticeId, { Practice: ComponentType<PracticeProps>; copy: (t: Messages) => { intro: string; start: string } }> = {
  layout: { Practice: LayoutPractice, copy: (t) => t.tour.layoutPractice },
  data: { Practice: DataPractice, copy: (t) => t.tour.practice },
  ai: { Practice: AiExplorePractice, copy: (t) => t.tour.aiExplorePractice },
  tables: { Practice: TablesPractice, copy: (t) => t.tour.tablesPractice },
  axelor: { Practice: AxelorPractice, copy: (t) => t.tour.axelorPractice },
  scripts: { Practice: ScriptsPractice, copy: (t) => t.tour.scriptsPractice },
  rules: { Practice: RulesPractice, copy: (t) => t.tour.rulesPractice },
  aiBulk: { Practice: AiBulkPractice, copy: (t) => t.tour.aiBulkPractice },
  code: { Practice: CodePractice, copy: (t) => t.tour.codePractice },
  versions: { Practice: VersionsPractice, copy: (t) => t.tour.versionsPractice },
  aiPro: { Practice: AiProPractice, copy: (t) => t.tour.aiProPractice },
};

/** One tour. It only shows and hides panels: it never touches the report, and its card keeps the keys and the clicks for itself. */
export function TourGuide({
  tour,
  hasReport,
  hasPdf = false,
  pdfBusy = false,
  onClose,
  onFinish,
  onOpenDemo,
  onOpenReport,
  onRenderPdf,
  from = 0,
  t,
}: {
  tour: TourId;
  /** The step to start at, when a tour is taken up again */
  from?: number;
  hasReport: boolean;
  hasPdf?: boolean;
  pdfBusy?: boolean;
  onClose: () => void;
  onFinish: (tour: TourId) => void;
  onOpenDemo?: () => void;
  onOpenReport?: () => void;
  onRenderPdf?: () => void;
  t: Messages;
}) {
  const { needsReport, steps } = TOURS[tour];
  const texts = t.tour.list[tour];
  // The step looked for, and the one on the card: they differ until the target is found
  const [index, setIndex] = useState(from);
  const [at, setAt] = useState(from);
  const way = useRef<1 | -1>(1);
  const [missing, setMissing] = useState<ReadonlySet<number>>(new Set());
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const [practicing, setPracticing] = useState(false);
  const [skipPdfGate, setSkipPdfGate] = useState(false);
  const [waitingForPdf, setWaitingForPdf] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);
  const sawBusy = useRef(false);
  const closed = needsReport && !hasReport;
  const pdfGate = tour === 'pdf' && hasReport && !hasPdf && !skipPdfGate;
  const step = steps[index];

  // Once the user clicks Render PDF in the pre-tour dialog, wait for the render to finish (or report failure)
  useEffect(() => {
    if (!waitingForPdf) return;
    if (hasPdf) {
      setWaitingForPdf(false);
      setPdfFailed(false);
      return;
    }
    if (pdfBusy) {
      sawBusy.current = true;
    } else if (sawBusy.current) {
      sawBusy.current = false;
      setWaitingForPdf(false);
      setPdfFailed(true);
    }
  }, [waitingForPdf, hasPdf, pdfBusy]);

  // Finds the target, after showing the panel it is in. A step without a target is skipped
  useEffect(() => {
    if (closed || practicing || pdfGate) return;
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
      if (next === null) leave();
      else setIndex(next);
    };
    const show = (found: HTMLElement) => {
      uncover(found, t);
      found.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      setAt(index);
      pauseTour({ tour, step: index });
      setTarget(found);
      setBox(boxOf(found));
    };
    look();
    return () => clearTimeout(timer);
  }, [index, closed, practicing, pdfGate]);

  // The page still moves under the tour: a preview arrives, the window changes size
  useEffect(() => {
    if (!target || practicing || pdfGate) return;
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
  }, [target, practicing]);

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
    finish();
  }
  function finish() {
    onFinish(tour);
    leave();
  }
  // Left on purpose: nothing to take up again
  function leave() {
    pauseTour(null);
    onClose();
  }

  const exercise = hasPractice(tour) ? PRACTICES[tour] : undefined;
  if (practicing && exercise) return <exercise.Practice t={t} onClose={leave} onFinish={finish} />;
  const practice = exercise && (
    <Button className="mt-3" size="sm" variant="outline" onClick={() => {
      pauseTour(null);
      setPracticing(true);
    }}>{exercise.copy(t).start}</Button>
  );
  if (closed) {
    const canAct = Boolean(onOpenDemo || onOpenReport);
    return (
      <Dialog
        title={practice ? texts.title : t.tour.needsBirt}
        closeLabel={t.closeDialog}
        onClose={leave}
        className="max-w-lg"
        footer={
          canAct ? (
            <>
              <Button variant="ghost" size="sm" onClick={leave}>{t.cancel}</Button>
              {onOpenReport && <Button variant="outline" size="sm" onClick={onOpenReport}>{t.tour.openOwn}</Button>}
              {onOpenDemo && <Button variant="primary" size="sm" autoFocus onClick={onOpenDemo}>{t.tour.openDemo}</Button>}
            </>
          ) : (
            <Button variant="primary" size="sm" autoFocus onClick={leave}>{t.tour.understood}</Button>
          )
        }
      >
        <p>{exercise ? exercise.copy(t).intro : t.tour.needsBirtText}</p>
        {practice}
      </Dialog>
    );
  }
  if (pdfGate) {
    const busy = waitingForPdf || pdfBusy;
    return (
      <Dialog
        title={t.tour.needsPdf}
        closeLabel={t.closeDialog}
        onClose={leave}
        className="max-w-lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setSkipPdfGate(true)}>
              {t.tour.continueWithoutPdf}
            </Button>
            {onOpenDemo && (
              <Button variant="outline" size="sm" disabled={busy} onClick={onOpenDemo}>
                {t.tour.openDemo}
              </Button>
            )}
            {onRenderPdf && (
              <Button
                variant="primary"
                size="sm"
                autoFocus
                disabled={busy}
                onClick={() => {
                  sawBusy.current = false;
                  setPdfFailed(false);
                  setWaitingForPdf(true);
                  onRenderPdf();
                }}
              >
                {busy ? t.tour.renderingPdf : t.tour.renderPdf}
              </Button>
            )}
          </>
        }
      >
        <p>{t.tour.needsPdfText}</p>
        {pdfFailed && <p className="mt-2 text-detail text-warning">{t.tour.needsPdfFailed}</p>}
      </Dialog>
    );
  }
  const [title, text] = texts.steps[steps[at].id];
  return (
    <Modal
      label={`${t.tour.tours} : ${texts.title}`}
      onClose={leave}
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
        className="fixed flex w-[min(23rem,calc(100*var(--vw)-24px))] flex-col rounded-dialog tour-pop bg-raised p-4 text-foreground transition-[left,top] duration-300 motion-reduce:transition-none"
      >
        <div aria-live="polite">
          <div className="flex items-center gap-2">
            <Mascot watch={box} className="w-12 shrink-0" />
            <div>
              <p className="text-detail font-semibold text-link">{texts.title}</p>
              <h2 className="mt-0.5 text-ui font-semibold">{title}</h2>
            </div>
          </div>
          <p className="mt-2 text-dense text-muted-foreground"><TourText>{text}</TourText></p>
        </div>
        {before === null && practice}
        <div className="mt-4 flex items-center gap-2">
          <Progress index={shown.indexOf(at)} total={shown.length} label={fill(t.tour.step, { n: String(shown.indexOf(at) + 1), total: String(shown.length) })} />
          <span className="flex-1" />
          {after !== null && <Button variant="ghost" size="sm" onClick={leave}>{t.tour.leave}</Button>}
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

/**
 * In a corner, and never in the way: a tour left in the middle can be taken up again, and a first
 * opening is offered one. The app can be used without answering.
 */
/** Puts the drawing of the header button where the sentence says {icon} */
function withHelpIcon(text: string, label: string) {
  const [before, after] = text.split('{icon}');
  return <>{before}<GraduationCap role="img" aria-label={label} className="inline size-4 align-text-bottom text-foreground" />{after}</>;
}

/** Changes what the app shows, never whether the tour goes on: the card can be answered without it */
function AxelorQuestion() {
  const [lang] = useSetting('lang');
  const [mode, setMode] = useSetting('axelorMode');
  const text = axelorText(lang);
  return (
    <div role="group" aria-label={text.ask} className="mt-2 flex items-center gap-1.5 text-detail text-muted-foreground">
      <span className="flex-1">{text.ask}</span>
      {(['on', 'off'] as const).map((value) => (
        <Button key={value} variant={mode === value ? 'outline' : 'ghost'} size="sm" className="h-6 px-2 text-detail" aria-pressed={mode === value} onClick={() => setMode(value)}>
          {text.options[value]}
        </Button>
      ))}
    </div>
  );
}

export function TourOffer({ onStart, onAnswer, still, axelor, t }: { onStart: (tour: TourId, from: number) => void; onAnswer: () => void; still: boolean; axelor: boolean; t: Messages }) {
  const [paused, setPaused] = useState(() => {
    const left = pausedTour();
    return left && tourIds(axelor).includes(left.tour) ? left : null;
  });
  const [open, setOpen] = useState(() => paused !== null || !toursSeen().offered);
  if (!open) return null;
  const answer = () => {
    rememberTour();
    pauseTour(null);
    setPaused(null);
    setOpen(false);
    onAnswer();
  };
  const start = (tour: TourId, from: number) => {
    answer();
    onStart(tour, from);
  };
  const title = paused ? t.tour.resumeTitle : t.tour.offerTitle;
  return (
    <aside aria-label={title} className="fixed bottom-10 left-4 z-40 w-80 max-w-[calc(100*var(--vw)-2rem)] rounded-dialog tour-pop bg-raised p-4 text-foreground">
      <div className="flex items-start gap-2">
        <Mascot still={still} className="w-12 shrink-0 self-center" />
        <h2 className="flex-1 self-center text-ui font-semibold">{title}</h2>
        <IconButton label={t.closeDialog} className="-mr-1 -mt-1" onClick={answer}><X aria-hidden /></IconButton>
      </div>
      <p className="mt-1 text-dense text-muted-foreground">{paused ? fill(t.tour.resumeText, { name: t.tour.list[paused.tour].title }) : withHelpIcon(t.tour.offerText, t.tour.help)}</p>
      {!paused && <AxelorQuestion />}
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={answer}>{paused ? t.tour.dismiss : t.tour.later}</Button>
        {paused && <Button variant="outline" size="sm" onClick={() => start(paused.tour, 0)}>{t.tour.restart}</Button>}
        <Button variant="primary" size="sm" onClick={() => start(paused?.tour ?? 'start', paused?.step ?? 0)}>{paused ? t.tour.resume : t.tour.accept}</Button>
      </div>
    </aside>
  );
}

export const TOUR_ICONS: Record<TourId, typeof Footprints> = { start: Footprints, layout: LayoutTemplate, data: Database, tables: TableProperties, properties: SlidersHorizontal, rules: ListChecks, scripts: SquareFunction, ai: Sparkles, aiBulk: Wand2, aiPro: Wrench, pdf: FileDown, axelor: Building2, code: CodeXml, versions: History };

export function StepCount({ id, t }: { id: TourId; t: Messages }) {
  return <span className="shrink-0 text-detail font-normal text-muted-foreground">{fill(t.tour.stepCount, { n: String(TOURS[id].steps.length) })}</span>;
}

/** On the tours that also have an exercise */
function PracticeBadge({ t }: { t: Messages }) {
  return <Badge className="shrink-0"><Dumbbell aria-hidden className="size-3" />{t.tour.exercise}</Badge>;
}

/** The page of the settings */
export function ToursPage({ onStart, axelor, t }: { onStart: (tour: TourId, from?: number) => void; axelor: boolean; t: Messages }) {
  const [lang] = useSetting('lang');
  const { done } = toursSeen();
  const next = nextTour(done, pausedTour(), axelor);
  const row = (id: TourId) => {
    const Icon = TOUR_ICONS[id];
    return (
      <SettingRow
        key={id}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <Icon aria-hidden className="size-4 shrink-0 text-primary" />{t.tour.list[id].title}
            <StepCount id={id} t={t} />
            {hasPractice(id) && <PracticeBadge t={t} />}
          </span>
        }
        hint={t.tour.list[id].about}
        control={
          <span className="flex items-center gap-2">
            {done.includes(id) && <Badge tone="success"><Check aria-hidden className="size-3" />{t.tour.done}</Badge>}
            <Button variant="outline" size="sm" aria-label={fill(t.tour.startOne, { name: t.tour.list[id].title })} onClick={() => onStart(id)}>
              <Play aria-hidden />{done.includes(id) ? t.tour.again : t.tour.start}
            </Button>
          </span>
        }
      />
    );
  };
  return (
    <>
      <p className="text-dense text-muted-foreground">{t.tour.intro}</p>
      <TourProgress done={done} axelor={axelor} t={t} />
      {next && (
        <div className="flex items-center gap-3 rounded-card border border-border bg-raised p-3">
          <span className="min-w-0 flex-1">
            <span className="block text-ui font-semibold">{fill(next.resume ? t.tour.resumeOne : t.tour.nextOne, { name: t.tour.list[next.tour].title })}</span>
            <span className="block text-dense text-muted-foreground">{t.tour.list[next.tour].about}</span>
          </span>
          <StepCount id={next.tour} t={t} />
          <Button variant="primary" size="sm" onClick={() => onStart(next.tour, next.step)}><Play aria-hidden />{next.resume ? t.tour.resume : t.tour.start}</Button>
        </div>
      )}
      {TOUR_TOPICS.map((topic) => (
        <section key={topic.id} aria-label={t.tour.topics[topic.id]} className="mt-2 flex flex-col gap-2">
          <h3 data-setting={t.tour.topics[topic.id]} className="scroll-mt-4"><TopicHeading topic={topic} done={done} axelor={axelor} t={t} /></h3>
          {topic.tours.filter((id) => tourIds(axelor).includes(id)).map(row)}
        </section>
      ))}
      {!axelor && (
        <details className="mt-2 text-dense">
          <summary className="cursor-pointer text-muted-foreground">{axelorText(lang).optionalTour}</summary>
          <div className="mt-2">{row('axelor')}</div>
        </details>
      )}
    </>
  );
}
