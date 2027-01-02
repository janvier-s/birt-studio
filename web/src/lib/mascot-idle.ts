/**
 * The small things Birtie does now and then while nobody touches anything (played by mascot-life.ts).
 * They go by quick moves with real stops in between, like a frog, or a fly: a stop costs nothing (see mascot-stage.ts).
 */
import { MOUTH, REACH, type Look, type Point } from './mascot-draw.ts';
import type { Ease, Frame, Move, Moves } from './mascot-stage.ts';

/** Turns an eye (0 or 1) towards a point of the drawing: how far its pupil moves */
export type Turn = (eye: number, to: Point) => Point;
export type Scene = { duration: number; moves: Moves };

/** How long each one lasts */
const IDLES = { firefly: 5800, raindrop: 2900, puff: 2300, stretch: 2400, bubble: 3500, butterfly: 5200, blep: 3000, yawn: 3000 };
export type Idle = keyof typeof IDLES;
/** The yawn is never picked at random: it comes just before the frog gets sleepy */
export const YAWN_TIME = IDLES.yawn;
/** An eye that turns */
export const GLANCE = 90;

const FALL: Ease = 'cubic-bezier(.5, 0, 1, .6)';
/** The bubble leaves the mouth sideways, so that it does not hide an eye, and rises beside the head */
const BUBBLE = [{ x: 70, y: 68 }, { x: 98, y: 68 }, { x: 128, y: 54 }, { x: 138, y: 28 }, { x: 132, y: 2 }];
/** The butterfly always lands on the big eye, from the left or from the right, and leaves on the other side */
const PERCH = { x: 39, y: -4 };
const FROM_LEFT = [{ x: -62, y: 34 }, { x: -44, y: 6 }, { x: -16, y: 6 }, { x: 10, y: -14 }, PERCH];
const FROM_RIGHT = [{ x: 186, y: 34 }, { x: 160, y: 4 }, { x: 122, y: -4 }, { x: 76, y: -18 }, PERCH];

/** A smooth curve through the points (Catmull-Rom), from 0 to 1 */
function along(points: Point[], progress: number): Point {
  const place = Math.max(0, Math.min(1, progress)) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(place));
  const t = place - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((n) => points[Math.max(0, Math.min(points.length - 1, i + n))]);
  const curve = (k: 'x' | 'y') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
  return { x: curve('x'), y: curve('y') };
}

let last: Idle | undefined;
let bag: Idle[] = [];

/** One that ends within this time, in a random order: each one is seen before any comes back */
export function pickIdle(within: number): Idle | undefined {
  if (!bag.length) bag = (Object.keys(IDLES) as Idle[]).filter((kind) => kind !== 'yawn');
  const fit = bag.filter((kind) => kind !== last && IDLES[kind] <= within);
  const kind = fit[Math.floor(Math.random() * fit.length)];
  bag = bag.filter((other) => other !== kind);
  last = kind ?? last;
  return kind;
}

/** A blink: the eyelids unroll and roll up again */
export const blink = (at = 0): Moves => {
  const lid: Move[] = [[at, 210, [[0.33, { sy: 1 }, 'ease-in'], [0.48, {}], [1, { sy: 0 }, 'ease-out']]]];
  return { lid0: lid, lid1: lid, lash: [[at, 210, [[0.2, { o: 0 }], [0.33, { o: 1 }], [0.48, {}], [0.62, { o: 0 }]]]] };
};
/** Eyes closed between these moments */
export const shut = (from: number, to: number): Moves => {
  const lid: Move[] = [[from, 80, { sy: 1 }, 'ease-in'], [to, 120, { sy: 0 }]];
  return { lid0: lid, lid1: lid, lash: [[from, 80, [[0.7, { o: 0 }], [1, { o: 1 }]]], [to, 120, [[0.4, { o: 0 }]]]] };
};
/** One breath is this long unless the sleep is deep */
export const BREATH_TIME = 5000;
/**
 * A breath: the frog swells slowly, crests, sighs out, and rests. As the exhale begins, three small letters
 * drift softly up from its head one after the other, grow a little, and fade away before the next breath.
 * Each part is a single move starting at 0, so the graphics card plays the whole breath without timers.
 */
export const breath = (cycle = BREATH_TIME): Moves => {
  const body: Move[] = [[0, cycle, [
    [0.36, { sx: 1.018, sy: 1.03 }, 'cubic-bezier(.45, 0, .55, 1)'],
    [0.42, { sx: 1.016, sy: 1.028 }, 'ease-in-out'],
    [0.88, { sx: 1, sy: 1 }, 'cubic-bezier(.35, 0, .65, 1)'],
    [1, { sx: 1, sy: 1 }, 'linear'],
  ]]];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const float = cycle * 0.4;
  const letters = Object.fromEntries([0, 1, 2].map((i): [string, Move[]] => {
    const leaves = cycle * (0.38 + i * 0.1);
    const ms = leaves + float;
    const born = leaves / ms;
    const fan = (i - 1) * 1.1;
    const arc = i % 2 ? -1.4 : 1.4;
    const drift = Array.from({ length: 16 }, (_, k): Frame => {
      const part = (k + 1) / 16;
      const rise = 1 - (1 - part) ** 1.25;
      const size = 0.65 + 0.5 * part;
      const o = part < 0.22 ? smooth(part / 0.22) : part < 0.45 ? 1 : 1 - smooth((part - 0.45) / 0.55);
      return [
        Math.min(1, born + (part * float) / ms),
        { o, x: (3.2 + fan) * part + arc * Math.sin(part * Math.PI), y: 2 - 38 * rise, sx: size, sy: size },
        'linear',
      ];
    });
    return [`z${i}`, [[0, 0, { o: 0, x: 0, y: 2, sx: 0.65, sy: 0.65 }], [0, ms, [[born, {}, 'linear'] as Frame, ...drift]]]];
  }));
  return { body, ...letters };
};
/** All these moves, one after the other for each part */
export function join(...all: Moves[]): Moves {
  const joined: Moves = {};
  for (const moves of all) for (const [name, list] of Object.entries(moves) as [keyof Moves, Move[]][]) joined[name] = [...(joined[name] ?? []), ...list].sort((a, b) => a[0] - b[0]);
  return joined;
}

/** What happens in one, `mirrored` when it plays on the other side */
export function sceneOf(kind: Idle, turn: Turn, mirrored = Math.random() < 0.5): Scene {
  const flip = mirrored ? -1 : 1;
  /** Where a point is when the scene plays on the other side */
  const side = ({ x, y }: Point) => ({ x: mirrored ? 2 * MOUTH.x - x : x, y });
  const at = (point: Point, scale = 1): Omit<Look, 'o'> => ({ ...side(point), sx: scale * flip, sy: scale });
  const size = (sx: number, sy = sx) => ({ sx, sy });
  /** Where the eyes look, and from when */
  const look = (...steps: [number, Point | ((eye: number) => Point)][]): Moves => Object.fromEntries([0, 1].map((eye) => [`eye${eye}`,
    steps.map(([start, to]): Move => [start, GLANCE, turn(eye, typeof to === 'function' ? to(eye) : to)])]));
  /** The smile gives way to another mouth between these moments */
  const noSmile = (from: number, to: number): Moves => ({ smile: [[from, 60, { o: 0 }], [to, 60, { o: 1 }]] });
  /** The whole frog is squashed for a moment */
  const squash = (start: number, ms = 360, sx = 1.03, sy = 0.95): Moves => ({ body: [[start, ms, [[0.35, size(sx, sy)], [1, size(1), 'ease-in-out']]]] });
  /** Two small drops leave this point */
  const splash = (from: Point, start: number): Moves => Object.fromEntries([-1, 1].map((out, i) => [`splash${i}`, [
    [start, 0, { ...from, o: 1 }],
    [start, 340, [[0.4, { x: from.x + out * 11, y: from.y - 15 }, 'ease-out'], [1, { x: from.x + out * 19, y: from.y - 2, o: 0 }, 'ease-in']]],
  ]]));
  const ahead = { x: 64, y: 32 };
  const scene = (...moves: Moves[]): Scene => ({ duration: IDLES[kind], moves: join(...moves) });

  if (kind === 'firefly') {
    const STRIKE = 4100;
    // It darts from place to place, and ends beside the cheek, so that the tongue does not cross an eye
    const stops: [number, number, Point][] = [[0, 380, { x: 150, y: 12 }], [900, 300, { x: 104, y: -10 }], [1650, 300, { x: 40, y: -12 }], [2500, 300, { x: -16, y: 18 }], [3200, 260, REACH]];
    return scene({
      firefly: [
        [0, 0, { ...at({ x: 182, y: 24 }), o: 0 }],
        ...stops.map(([start, ms, to]): Move => [start, ms, { ...at(to), o: 1 }, 'ease-in-out']),
        [STRIKE + 150, 150, { ...at(MOUTH, 0.5) }, 'ease-in'],
        [STRIKE + 300, 0, { o: 0 }],
      ],
      mouth: [[STRIKE - 30, 0, { o: 1 }], [STRIKE + 330, 60, { o: 0 }]],
      tongue: [[STRIKE, 0, { o: 1, sx: 0.04 * flip }], [STRIKE, 100, { sx: flip }], [STRIKE + 150, 150, { sx: 0.04 * flip }, 'ease-in'], [STRIKE + 300, 0, { o: 0 }]],
    }, look(...stops.map(([start, , to]): [number, Point] => [start + 60, side(to)]), [STRIKE + 150, { x: MOUTH.x, y: 110 }], [IDLES.firefly - 500, ahead]),
    // It crouches before it strikes, then swallows with its eyes closed
    squash(STRIKE - 220), squash(STRIKE + 420), shut(STRIKE + 380, STRIKE + 900));
  }
  if (kind === 'raindrop') {
    const top = { x: 66, y: -14 };
    const brow = { x: 66, y: 22 };
    const cross = (eye: number) => ({ x: eye ? -11 : 140, y: 24 });
    return scene({
      drop: [[0, 0, { ...top, ...size(0.3), o: 0 }], [0, 300, { ...size(1), o: 1 }], [900, 260, brow, FALL], [1160, 0, { o: 0 }]],
    }, splash(brow, 1160), look([80, { x: 66, y: -60 }], [1040, cross], [1680, { x: 66, y: -60 }], [2700, ahead]), squash(1160), shut(1160, 1500));
  }
  if (kind === 'puff') {
    return scene({
      throat: [
        [0, 0, { ...size(0.3), o: 0 }], [0, 340, { ...size(1), o: 1 }, 'ease-in-out'], [700, 260, size(0.6), 'ease-in-out'],
        [1200, 260, size(0.85), 'ease-in-out'], [1700, 280, { ...size(0.3), o: 0 }, 'ease-in-out'],
      ],
    }, look([0, ahead], [700, { x: 190, y: 70 }], [1980, ahead]));
  }
  if (kind === 'bubble') {
    const POP = 2300;
    const path = [1, 2, 3, 4, 5, 6, 7, 8].map((i): Frame => [i / 8, { ...at(along(BUBBLE, i / 8)) }, 'linear']);
    return scene({
      pout: [[80, 60, { o: 1 }], [1000, 60, { o: 0 }]],
      bubble: [[200, 0, { ...at(BUBBLE[0], 0.1), o: 1 }], [200, 600, at(BUBBLE[0], 0.9)], [1000, 1000, path], [POP, 90, { ...at(BUBBLE[4], 1.25), o: 0 }]],
    }, noSmile(80, 1000), splash(side(BUBBLE[4]), POP),
    look([80, { x: MOUTH.x, y: 110 }], [1150, side(BUBBLE[2])], [1500, side(BUBBLE[3])], [1850, side(BUBBLE[4])], [3200, ahead]), blink(POP + 60));
  }
  if (kind === 'butterfly') {
    const LEAVES = 3900;
    const FLIES = 900;
    const arrival = mirrored ? FROM_RIGHT : FROM_LEFT;
    const departure = [...(mirrored ? FROM_LEFT : FROM_RIGHT)].reverse();
    const fly = (points: Point[], opacity: (part: number) => number, flap: boolean) => Array.from({ length: 10 }, (_, i): Frame => {
      const part = (i + 1) / 10;
      return [part, { ...along(points, part), o: opacity(part), ...(flap && { sx: i % 2 ? 1 : 0.35 }) }, 'linear'];
    });
    const flight = (flap: boolean): Move[] => [
      [0, 0, { ...arrival[0], o: 0, sx: 1 }],
      [0, FLIES, fly(arrival, (part) => Math.min(1, part * 3), flap)],
      ...(flap ? [1700, 2800].map((from): Move => [from, 360, [[0.5, { sx: 0.35 }, 'ease-in-out'], [1, { sx: 1 }, 'ease-in-out']]]) : []),
      [LEAVES, FLIES, fly(departure, (part) => Math.min(1, (1 - part) * 3), flap)],
    ];
    // The big eye looks up at what sits on it, and the small one turns to it: they cross
    const perched = (eye: number) => (eye ? PERCH : { x: 52, y: -60 });
    return scene(
      // The eyelid gives way a little under its feet
      { wings: flight(true), butterfly: flight(false), lid0: [[FLIES - 60, 120, { sy: 0.2 }], [LEAVES, 120, { sy: 0 }]] },
      look([60, arrival[1]], [400, arrival[3]], [FLIES, perched], [LEAVES + 200, departure[2]], [LEAVES + 600, departure[4]]), blink(LEAVES + 700));
  }
  if (kind === 'blep') {
    const aside = side({ x: 200, y: 20 });
    // Looks elsewhere, notices, slurps, and looks elsewhere again
    return scene({
      blep: [[0, 0, { sy: 0, o: 1 }], [0, 200, { sy: 1 }], [1950, 90, { sy: 1.2 }], [2040, 130, { sy: 0 }, 'ease-in'], [2170, 0, { o: 0 }]],
    }, look([0, aside], [1300, { x: MOUTH.x, y: 130 }], [2420, aside]), squash(2040, 300), shut(2000, 2200));
  }
  if (kind === 'yawn') {
    return scene({
      yawn: [[250, 0, { ...size(0.6, 0.12), o: 0 }], [250, 60, { o: 1 }], [310, 760, size(1.2), 'ease-in-out'], [1850, 520, size(0.6, 0.12), 'ease-in-out'], [2370, 60, { o: 0 }]],
      body: [[310, 760, size(0.97, 1.06), 'ease-in-out'], [1850, 520, size(1), 'ease-in-out']],
    }, noSmile(250, 2370), shut(400, 2450));
  }
  return scene({
    body: [[0, 850, [[0.4, size(1.04, 0.93), 'ease-in-out'], [1, size(0.96, 1.08), 'ease-in-out']]], [1500, 480, [[0.6, size(1.015, 0.985), 'ease-in-out'], [1, size(1), 'ease-in-out']]]],
  }, look([0, ahead]), shut(360, 1560));
}
