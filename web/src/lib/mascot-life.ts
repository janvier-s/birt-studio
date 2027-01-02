/** What Birtie does, and when: she looks around, follows the cursor, gets bored, falls asleep and wakes up */
import { BIRTIE_CHANGED } from './birtie-colors.ts';
import { EYES, restOf, type Point } from './mascot-draw.ts';
import { blink, breath, BREATH_TIME, GLANCE, pickIdle, sceneOf, YAWN_TIME, type Idle } from './mascot-idle.ts';
import { createStage, type Move, type Stage } from './mascot-stage.ts';

/** How long the cursor rests before the frog looks around on its own */
const BORED_AFTER = 2500;
/** Without any sign of life: the eyelids grow heavy, then the frog falls asleep */
const SLEEPY_AFTER = 45_000;
const FALLS_ASLEEP = 14_000;
/** The start, the blinks and the glances around, before the cursor matters again */
const WAKING = 1200;
/** Between two breaths, and after a long time in a deep sleep */
const BREATH = BREATH_TIME;
const DEEP_AFTER = 60_000;
const DEEP_BREATH = BREATH_TIME * 1.3;
/** Eyes do not glide after what they follow: they jump, and rest. Between two jumps, while the cursor moves on, never twice the same. */
const followsEvery = () => 700 + Math.random() * 600;
/** The cursor has stopped: they look at once where it is */
const STOPPED = 90;

const NEVER = Infinity;

/** Turns an eye towards a point (in the drawing's units), as far as its white allows */
export function turnEye(eye: number, to: Point): Point {
  const { x, y, r, pupil } = EYES[eye];
  const distance = Math.hypot(to.x - x, to.y - y);
  const reach = (r - pupil.r - 1.5) * Math.min(1, distance / 60);
  return {
    x: x + (distance ? ((to.x - x) / distance) * reach : 0) - pupil.x,
    y: y + (distance ? ((to.y - y) / distance) * reach : 0) - pupil.y,
  };
}

/** Between the eyes: they cross */
const inBetween = ({ x, y }: Point) => Math.abs(x - 66) < 16 && Math.abs(y - 34) < 18;

/** The life of one frog, without any clock of its own. `follows`: it looks at the cursor, gets bored and falls asleep. */
export function createLife(now: number, follows: boolean, stage: Stage, random = Math.random) {
  /** When each of these happens */
  const at = { blink: NEVER, glance: NEVER, scene: NEVER, sceneEnd: NEVER, yawn: NEVER, drowsy: NEVER, asleep: NEVER, breath: NEVER, awake: NEVER };
  let mood: 'awake' | 'drowsy' | 'asleep' | 'waking' = 'awake';
  let since = now;
  let cursor: Point | null = null;
  let again = false;
  let scene: Idle | null = null;
  let eyes = [restOf('eye0'), restOf('eye1')] as Point[];

  const look = (point: (eye: number) => Point, ms = GLANCE) => {
    const to = [0, 1].map((eye) => turnEye(eye, point(eye)));
    // Too small a change to be worth a move
    if (to.every(({ x, y }, eye) => Math.hypot(x - eyes[eye].x, y - eyes[eye].y) < 1.8)) return;
    eyes = to;
    stage.play({ eye0: [[0, ms, to[0]]], eye1: [[0, ms, to[1]]] });
  };
  /** How long a jump after the cursor takes: some are snappy, some lazier */
  const jump = () => 60 + random() * 100;
  const blinkLater = (t: number) => { at.blink = t + 4000 + random() * 5000; };
  const sceneLater = (t: number) => { at.scene = t + 13_000 + random() * 6000; };
  const play = (kind: Idle, t: number) => {
    at.glance = at.blink = NEVER;
    scene = kind;
    const { duration, moves } = sceneOf(kind, turnEye, random() < 0.5);
    stage.play(moves);
    // Where the eyes will be in the end
    eyes = (['eye0', 'eye1'] as const).map((name, eye) => ({ ...eyes[eye], ...(moves[name]?.at(-1)?.[2] as Point | undefined) }));
    at.sceneEnd = t + duration;
  };
  const endScene = () => {
    at.scene = at.sceneEnd = NEVER;
    if (!scene) return;
    scene = null;
    // Its eyes stopped somewhere on the way
    eyes = [{ x: NEVER, y: 0 }, { x: NEVER, y: 0 }];
    stage.rest(160);
  };
  const feel = (next: typeof mood, t: number) => {
    mood = next;
    since = t;
  };
  /** Nobody is there: scenes now and then, a big yawn, and the eyelids grow heavy */
  const rest = (t: number) => {
    sceneLater(t);
    at.yawn = t + SLEEPY_AFTER - YAWN_TIME - 100;
    at.drowsy = at.asleep = at.breath = NEVER;
  };
  const attend = (t: number) => {
    if (at.blink === NEVER) blinkLater(t);
    if (cursor && inBetween(cursor)) {
      // They stay crossed until the cursor leaves
      look((eye) => ({ x: EYES[eye].x + (eye ? -100 : 100), y: EYES[eye].y + 30 }), jump());
      at.glance = NEVER;
    } else {
      if (cursor) look(() => cursor!, jump());
      at.glance = t + (cursor ? BORED_AFTER : 0);
    }
  };

  const happens: Record<keyof typeof at, (t: number) => void> = {
    blink: (t) => {
      if (mood !== 'awake') return;
      stage.play(blink());
      // Sometimes twice in a row
      again = !again && random() < 0.15;
      if (again) at.blink = t + 330;
      else blinkLater(t);
    },
    glance: (t) => {
      // Now and then a glance at whoever is in front of the screen, never a stare
      const ahead = random() < 0.15;
      const to = ahead ? { x: 64, y: 32 } : { x: -80 + random() * 290, y: -60 + random() * 220 };
      look(() => to);
      // As ours do, its eyes often blink when they turn
      if (at.blink - t < 3000) at.blink = t;
      at.glance = t + (ahead ? 900 + random() * 500 : 2300 + random() * 4000);
    },
    scene: (t) => {
      const kind = cursor && inBetween(cursor) ? undefined : pickIdle(at.yawn - t - 1000);
      if (kind) play(kind, t);
      else sceneLater(t);
    },
    sceneEnd: (t) => {
      const yawned = scene === 'yawn';
      scene = null;
      if (yawned) return;
      at.glance = t + 600;
      blinkLater(t);
      sceneLater(t);
    },
    yawn: (t) => {
      endScene();
      play('yawn', t);
      at.drowsy = t + YAWN_TIME + 100;
    },
    drowsy: (t) => {
      feel('drowsy', t);
      at.glance = at.blink = NEVER;
      look((eye) => ({ x: EYES[eye].x, y: 200 }), 400);
      // The eyelids sink, are pulled up again, and sink further
      const lid: Move[] = [[0, 400, { sy: 0.45 }, 'ease-in-out'], [2600, 180, { sy: 0.3 }], [4600, 450, { sy: 0.6 }, 'ease-in-out'], [7800, 180, { sy: 0.4 }], [10_200, 500, { sy: 0.78 }, 'ease-in-out']];
      stage.play({ lid0: lid, lid1: lid });
      at.asleep = t + FALLS_ASLEEP;
    },
    asleep: (t) => {
      feel('asleep', t);
      const lid: Move[] = [[0, 600, { sy: 1 }, 'ease-in-out']];
      stage.play({ lid0: lid, lid1: lid, lash: [[350, 250, { o: 1 }]] });
      at.breath = t + 1500;
    },
    breath: (t) => {
      const cycle = t - since < DEEP_AFTER ? BREATH : DEEP_BREATH;
      stage.play(breath(cycle));
      at.breath = t + cycle;
    },
    awake: (t) => {
      feel('awake', t);
      attend(t);
    },
  };

  blinkLater(now);
  if (follows) {
    at.glance = now + BORED_AFTER;
    rest(now);
  }

  return {
    look,
    /** A sign of life, and where the cursor is if it moved */
    notice(t: number, to?: Point) {
      if (!follows) return;
      if (to) cursor = to;
      endScene();
      if (mood === 'drowsy' || mood === 'asleep') {
        // A little start: a hop, wide eyes, two blinks
        stage.rest(120);
        feel('waking', t);
        at.glance = at.blink = NEVER;
        eyes = [0, 1].map((eye) => turnEye(eye, { x: 64, y: 40 }));
        const wide = (eye: number): Move[] => [[0, 90, { ...eyes[eye], sx: 0.7, sy: 0.7 }], [560, 220, { sx: 1, sy: 1 }]];
        const second = blink(860);
        stage.play({ ...second, body: [[0, 420, [[0.3, { y: -11, sx: 0.96, sy: 1.05 }, 'ease-out'], [0.65, { y: 0, sx: 1.04, sy: 0.95 }, 'ease-in'], [1, { sx: 1, sy: 1 }, 'ease-out']]]], eye0: wide(0), eye1: wide(1) });
        stage.play(blink(560));
        at.awake = t + WAKING;
      } else if (mood === 'awake') attend(t);
      rest(t);
    },
    /** Everything that was to happen by now */
    advance(t: number) {
      for (const name of Object.keys(at) as (keyof typeof at)[]) {
        if (at[name] > t) continue;
        at[name] = NEVER;
        happens[name](t);
      }
    },
    /** When something happens next */
    next: () => Math.min(...Object.values(at)),
    /** What it is doing, for the tests */
    state: () => scene ?? mood,
  };
}

/** Puts a frog in this element, and keeps it alive when it `moves` */
export function animateFrog(host: HTMLElement, { moves, follows }: { moves: boolean; follows: boolean }) {
  const stage = createStage(host);
  const life = createLife(performance.now(), follows, stage);
  let timer = 0;
  const tick = () => {
    window.clearTimeout(timer);
    life.advance(performance.now());
    const next = life.next();
    if (next < NEVER) timer = window.setTimeout(tick, Math.max(0, next - performance.now()));
  };

  /** A point of the window, in the units of the frog's drawing */
  const inFrog = (x: number, y: number): Point | null => {
    const box = host.getBoundingClientRect();
    if (!box.width) return null;
    const scale = 128 / box.width;
    return { x: (x - box.left) * scale, y: (y - box.top) * scale };
  };

  // A fast mouse sends hundreds of these a second: they only leave a note
  let sign: { x: number; y: number } | true | null = null;
  let signed = 0;
  let noticed = -NEVER;
  let gap = followsEvery();
  let check = 0;
  const wait = (ms: number) => { check ||= window.setTimeout(notice, ms); };
  const notice = () => {
    check = 0;
    const now = performance.now();
    const left = Math.min(signed + STOPPED, noticed + gap) - now;
    if (left > 0) return wait(left);
    const to = sign && sign !== true ? inFrog(sign.x, sign.y) : undefined;
    sign = null;
    noticed = now;
    gap = followsEvery();
    if (to === null) return;
    life.notice(now, to);
    tick();
  };
  const onMove = (event: PointerEvent) => {
    sign = { x: event.clientX, y: event.clientY };
    signed = performance.now();
    wait(30);
  };
  const onSign = () => {
    sign ||= true;
    signed = performance.now();
    wait(30);
  };

  // Other colours, from the settings
  window.addEventListener(BIRTIE_CHANGED, stage.repaint);
  if (moves) {
    if (follows) {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerdown', onSign, { passive: true });
      window.addEventListener('keydown', onSign, { passive: true });
    }
    tick();
  }
  return {
    /** Looks at a point of the window */
    look(x: number, y: number) {
      const to = inFrog(x, y);
      if (to) life.look(() => to, moves ? GLANCE : 0);
    },
    stop() {
      window.clearTimeout(timer);
      window.clearTimeout(check);
      stage.stop();
      window.removeEventListener(BIRTIE_CHANGED, stage.repaint);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onSign);
      window.removeEventListener('keydown', onSign);
    },
  };
}
