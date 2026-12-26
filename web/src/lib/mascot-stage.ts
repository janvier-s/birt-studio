/**
 * Moves the pictures of Birtie. Whatever draws a frame, showing it costs the same: about 5 million cycles of the processor.
 * So each move is short, at the full rate of the screen, and given whole to the graphics card: no script runs while it plays.
 * Between two moves nothing runs at all.
 */
import { FEET, isSolid, NAMES, pictureOf, restOf, type Look, type PartName } from './mascot-draw.ts';

export type Ease = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | `cubic-bezier(${string})`;
/** The part of the move (0 to 1) when it looks like this, and how it gets there. What is not said stays as it was. */
export type Frame = [at: number, look: Partial<Look>, ease?: Ease];
/** When it starts, how long it takes (0: at once), and where it goes */
export type Move = [start: number, ms: number, to: Partial<Look> | Frame[], ease?: Ease];
export type Moves = Partial<Record<PartName, Move[]>>;
export type Stage = {
  /** Plays these moves from now on. Those that wait for their time go on, unless `rest` is called. */
  play(moves: Moves): void;
  /** Whatever is going on ends here: what was shown fades, and the frog eases back. Its eyes stay. */
  rest(ms: number): void;
};

const EASE: Ease = 'ease-out';
/** Every look of a move, from the one it starts with */
export function framesOf(from: Look, [, , to, ease = EASE]: Move): [number, Look, Ease][] {
  const frames: [number, Look, Ease][] = [[0, from, 'linear']];
  for (const [at, look, way] of Array.isArray(to) ? to : [[1, to, ease] as Frame]) frames.push([at, { ...frames[frames.length - 1][1], ...look }, way ?? ease]);
  return frames;
}

/** Puts the frog in this element, as large as it is */
export function createStage(host: HTMLElement): Stage & { stop(): void; repaint(): void } {
  const frog = document.createElement('div');
  host.append(frog);
  const nodes = new Map<PartName, HTMLElement>([['body', frog]]);
  const looks = new Map<PartName, Look>();
  const playing = new Map<PartName, Animation>();
  const timers = new Set<number>();
  let unit = 0;
  let sharp = 1;
  let font = '';

  const lookOf = (name: PartName) => looks.get(name) ?? restOf(name);
  // In pixels: with percentages the browser would have to compute each frame itself
  const transform = ({ x, y, sx, sy }: Look) => `translate(${x * unit}px, ${y * unit}px) scale(${sx}, ${sy})`;
  const style = (name: PartName, look: Look) => (isSolid(name) ? { transform: transform(look) } : { transform: transform(look), opacity: look.o });
  const place = (name: PartName) => {
    const old = nodes.get(name);
    if (old || !unit) return old;
    const node = pictureOf(name, unit, sharp, font);
    node.style.zIndex = String(NAMES.indexOf(name));
    Object.assign(node.style, style(name, lookOf(name)));
    nodes.set(name, node);
    frog.append(node);
    return node;
  };
  // Not there at all while it is not seen: nothing to keep in the memory of the graphics card
  const drop = (name: PartName) => {
    if (restOf(name).o || lookOf(name).o) return;
    playing.get(name)?.cancel();
    playing.delete(name);
    nodes.get(name)?.remove();
    nodes.delete(name);
  };

  const start = (name: PartName, move: Move) => {
    const [, ms] = move;
    const frames = framesOf(lookOf(name), move);
    const last = frames[frames.length - 1][1];
    const before = playing.get(name);
    // Still on its way: it leaves from where it is
    const now = before?.playState === 'running' ? getComputedStyle(nodes.get(name)!) : null;
    const from = now && { transform: now.transform, ...(!isSolid(name) && { opacity: now.opacity }) };
    looks.set(name, last);
    const node = place(name);
    if (!node) return;
    if (!ms) {
      before?.cancel();
      playing.delete(name);
      Object.assign(node.style, style(name, last));
      return drop(name);
    }
    const animation = node.animate(frames.map(([offset, look], i) => ({ ...(!i && from ? from : style(name, look)), offset, easing: frames[i + 1]?.[2] ?? 'linear' })), { duration: ms, fill: 'both' });
    before?.cancel();
    playing.set(name, animation);
    if (!last.o) animation.onfinish = () => drop(name);
  };

  const repaint = () => {
    for (const name of NAMES) {
      playing.get(name)?.cancel();
      playing.delete(name);
      if (name !== 'body') nodes.get(name)?.remove();
      if (name !== 'body') nodes.delete(name);
    }
    if (!unit) return;
    frog.querySelector('canvas')?.remove();
    frog.prepend(pictureOf('body', unit, sharp, font));
    frog.style.transformOrigin = `${FEET[0] * unit}px ${FEET[1] * unit}px`;
    frog.style.transform = transform(lookOf('body'));
    for (const name of NAMES) if (lookOf(name).o) place(name);
  };
  // As sharp as the screen, whatever the size of the frog or the zoom
  const resized = new ResizeObserver(([entry]) => {
    const { width } = entry.contentRect;
    const pixels = entry.devicePixelContentBoxSize?.[0]?.inlineSize ?? 0;
    unit = width / 128;
    // The first one counts the zoom of the app, the second one is right when the browser simulates a screen
    sharp = width ? Math.max(pixels / width, devicePixelRatio) : 1;
    font = getComputedStyle(host).fontFamily;
    repaint();
  });
  try {
    resized.observe(host, { box: 'device-pixel-content-box' });
  } catch {
    resized.observe(host);
  }

  return {
    repaint,
    play(moves) {
      const times = new Map<number, [PartName, Move][]>();
      for (const [name, list] of Object.entries(moves) as [PartName, Move[]][]) for (const move of list) {
        const together = times.get(move[0]);
        if (together) together.push([name, move]);
        else times.set(move[0], [[name, move]]);
      }
      for (const [at, together] of times) {
        const go = () => together.forEach(([name, move]) => start(name, move));
        if (!at) {
          go();
          continue;
        }
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          go();
        }, at);
        timers.add(timer);
      }
    },
    rest(ms) {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      for (const [name, look] of looks) {
        const rest = restOf(name);
        if (name === 'eye0' || name === 'eye1' || JSON.stringify({ ...rest, ...look }) === JSON.stringify(rest) || (!rest.o && !look.o)) continue;
        // What goes away fades where it is, but no line stays on eyes that open
        start(name, [0, name === 'lash' ? 0 : ms, rest.o ? rest : { o: 0 }]);
      }
    },
    stop() {
      timers.forEach((timer) => window.clearTimeout(timer));
      resized.disconnect();
      frog.remove();
    },
  };
}
