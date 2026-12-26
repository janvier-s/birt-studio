import { useEffect, useRef, useState, type RefObject } from 'react';
import { cn } from '../lib/cn';
import { useSetting } from '../lib/settings';
import { animateFrog } from '../lib/mascot-life';

const REDUCED = '(prefers-reduced-motion: reduce)';

type Area = { left: number; top: number; width: number; height: number };

// A chat can remain mounted while hidden or scrolled past the welcome card.
// The frog then stops altogether: no clock, no listener.
function useMotion(ref: RefObject<HTMLDivElement | null>, still: boolean) {
  const [preference] = useSetting('motion');
  const [motion, setMotion] = useState<'hidden' | 'reduced' | 'active'>('hidden');
  useEffect(() => {
    const frog = ref.current;
    if (still || !frog) return;
    const reduced = window.matchMedia(REDUCED);
    let visible = false;
    const update = () => setMotion(!visible || document.hidden ? 'hidden' : reduced.matches ? 'reduced' : 'active');
    const observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      update();
    });
    observer.observe(frog);
    document.addEventListener('visibilitychange', update);
    reduced.addEventListener('change', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      reduced.removeEventListener('change', update);
    };
  }, [ref, still]);
  if (still || motion === 'hidden') return 'hidden';
  return preference === 'reduced' ? 'reduced' : motion;
}

/** The eyes inspect what the guide is showing: they stay its way, and move over it a little */
function watchArea(frog: ReturnType<typeof animateFrog>, host: HTMLDivElement, { left, top, width, height }: Area, still: boolean) {
  let timer = 0;
  const look = (dx: number, dy: number) => {
    const box = host.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    // Never so far from the middle that the eyes seem to look elsewhere
    const most = 0.7 * Math.hypot(x - box.left - box.width / 2, y - box.top - box.height / 2);
    frog.look(x + dx * Math.min(width * 0.5, most), y + dy * Math.min(height * 0.5, most));
  };
  const inspect = (ms: number) => {
    timer = window.setTimeout(() => {
      look(Math.random() * 2 - 1, Math.random() * 2 - 1);
      inspect(1200 + Math.random() * 1600);
    }, ms);
  };
  look(0, 0);
  // The frog's card slides to its place: look again once it has arrived
  timer = window.setTimeout(() => {
    look(0, 0);
    if (!still) inspect(700);
  }, 350);
  return () => window.clearTimeout(timer);
}

/** The BIRT Studio frog. How it is drawn: lib/mascot-draw.ts. How it moves: lib/mascot-stage.ts. What it does: lib/mascot-life.ts and lib/mascot-idle.ts. */
export function Mascot({ className, still = false, watch }: {
  className?: string;
  /** Does not move at all */
  still?: boolean;
  /** A guide: inspects this part of the window (straight ahead when null), never the cursor */
  watch?: Area | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frog = useRef<ReturnType<typeof animateFrog> | null>(null);
  const motion = useMotion(ref, still);
  const moves = motion === 'active';
  const follows = watch === undefined;
  useEffect(() => {
    const animated = animateFrog(ref.current!, { moves, follows });
    frog.current = animated;
    return () => animated.stop();
  }, [moves, follows]);
  const { left, top, width, height } = watch ?? {};
  useEffect(() => {
    if (motion === 'hidden' || left === undefined || top === undefined || width === undefined || height === undefined) return;
    return watchArea(frog.current!, ref.current!, { left, top, width, height }, !moves);
  }, [motion, moves, left, top, width, height]);
  return <div ref={ref} aria-hidden className={cn('mascot', className)} />;
}
