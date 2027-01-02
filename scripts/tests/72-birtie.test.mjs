import test from 'node:test';
import assert from 'node:assert/strict';
import { EYES, NAMES, restOf } from '../../web/src/lib/mascot-draw.ts';
import { breath, pickIdle, sceneOf } from '../../web/src/lib/mascot-idle.ts';
import { createLife, turnEye } from '../../web/src/lib/mascot-life.ts';
import { framesOf } from '../../web/src/lib/mascot-stage.ts';

// Birtie lives at random: here, the same life each time
let seed = Number(process.env.BIRTIE_SEED ?? 1);
Math.random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const idles = ['firefly', 'raindrop', 'puff', 'stretch', 'bubble', 'butterfly', 'blep'];

/** How long at least one of these [from, to] lasts */
function covered(spans) {
  let total = 0;
  let end = -Infinity;
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (to > end) total += to - Math.max(from, end);
    end = Math.max(end, to);
  }
  return total;
}
const spansOf = (moves, now = 0) => Object.values(moves).flat().filter(([, ms]) => ms).map(([start, ms]) => [now + start, now + start + ms]);

/** A frog with a stage that only writes down what moves, and until when it stays this way */
function frog(follows = true) {
  const shown = Object.fromEntries(NAMES.map((name) => [name, restOf(name)]));
  let now = 0;
  let spans = [];
  let waiting = [];
  const settle = () => {
    for (const [at, name, move] of waiting.filter(([at]) => at <= now).sort((a, b) => a[0] - b[0])) shown[name] = framesOf(shown[name], move).at(-1)[1];
    waiting = waiting.filter(([at]) => at > now);
  };
  const life = createLife(0, follows, {
    play(moves) {
      spans.push(...spansOf(moves, now));
      for (const [name, list] of Object.entries(moves)) for (const move of list) waiting.push([now + move[0], name, move]);
      settle();
    },
    rest(ms) {
      spans = spans.filter(([from]) => from <= now).map(([from, to]) => [from, Math.min(to, now)]);
      spans.push([now, now + ms]);
      waiting = [];
      for (const name of NAMES) if (!name.startsWith('eye')) shown[name] = restOf(name);
    },
  });
  const seen = new Set();
  return {
    life, shown, seen,
    until(end) {
      while (life.next() < end) {
        now = Math.max(now, life.next());
        settle();
        life.advance(now);
        seen.add(life.state());
      }
      now = end;
      settle();
    },
    notice(to) { life.notice(now, to); },
    /** The part of this time when something moves */
    moving: (from, to) => covered(spans.map(([a, b]) => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b > a)) / (to - from),
  };
}

test('Birtie plays every scene before repeating and saves the yawn for bedtime', () => {
  assert.equal(pickIdle(100), undefined);
  const first = idles.map(() => pickIdle(8000));
  assert.deepEqual(new Set(first), new Set(idles));
  assert.notEqual(pickIdle(8000), first.at(-1));
});

test('every scene leaves the frog as it was, on both sides', () => {
  for (const kind of [...idles, 'yawn']) for (const mirrored of [false, true]) {
    const { duration, moves } = sceneOf(kind, turnEye, mirrored);
    for (const [name, list] of Object.entries(moves)) {
      let look = restOf(name);
      let end = 0;
      for (const move of list) {
        assert.ok(move[0] >= end, `${kind}: the moves of ${name} do not overlap`);
        end = move[0] + move[1];
        const frames = framesOf(look, move);
        assert.ok(frames.every(([at], i) => at <= 1 && (!i || at > frames[i - 1][0])), `${kind}: ${name} goes forward`);
        if (restOf(name).o === 0 && !look.o) assert.ok(!move[1] || frames[0][1].o === 0, `${kind}: ${name} does not appear at once`);
        look = frames.at(-1)[1];
      }
      assert.ok(end <= duration, `${kind}: ${name} ends in time`);
      if (name.startsWith('eye')) continue;
      if (restOf(name).o === 0) assert.equal(look.o, 0, `${kind}: ${name} is gone`);
      else assert.deepEqual(look, restOf(name), `${kind}: ${name} is back`);
    }
  }
});

test('the butterfly lands on the big eye from both sides, and both eyes turn to it', () => {
  for (const mirrored of [false, true]) {
    const { moves } = sceneOf('butterfly', turnEye, mirrored);
    const at = (name, ms) => moves[name].filter(([start]) => start <= ms).reduce((look, move) => framesOf(look, move).at(-1)[1], restOf(name));
    const [big] = EYES;
    assert.ok(Math.abs(at('butterfly', 2000).x - big.x) < 3 && Math.abs(at('wings', 2000).x - big.x) < 3, 'on the big eye');
    assert.ok(at('eye0', 2000).y < -3, 'the big eye looks up');
    assert.ok(at('eye1', 2000).x < -6, 'the small eye looks at the big one');
    assert.ok(at('lid0', 2000).sy > 0 && !moves.lid1.some(([start]) => start < 3000), 'only the eyelid under it gives way');
  }
});

test('it falls asleep, and any sign of life wakes it up', () => {
  const birtie = frog();
  birtie.until(58_500);
  for (const mood of ['awake', 'yawn', 'drowsy']) assert.ok(birtie.seen.has(mood), mood);
  birtie.until(63_000);
  assert.equal(birtie.life.state(), 'asleep');
  assert.equal(birtie.shown.lid0.sy, 1, 'its eyes are closed');
  birtie.notice({ x: 300, y: 40 });
  assert.equal(birtie.life.state(), 'waking');
  birtie.until(65_000);
  assert.equal(birtie.life.state(), 'awake');
  assert.equal(birtie.shown.lid0.sy, 0);
  assert.deepEqual([birtie.shown.body, birtie.shown.eye0.sx], [restOf('body'), 1]);
  assert.ok(birtie.shown.eye0.x > 0, 'it looks at the cursor, on the right');
});

test('in its sleep, letters leave on the exhale, drift softly up, grow and fade before the next breath', () => {
  const cycle = 5000;
  const { body, z0, z1, z2 } = breath(cycle);
  assert.equal(body.length, 1, 'one smooth move for the whole breath');
  assert.equal(body[0][1], cycle);
  const bodyFrames = framesOf(restOf('body'), body[0]);
  const peak = bodyFrames.reduce((best, frame) => (frame[1].sy > best[1].sy ? frame : best));
  const lastBody = bodyFrames.at(-1)[1];
  assert.deepEqual(lastBody, restOf('body'), 'returns to rest');
  const bornMs = (list) => {
    const ms = list[1][1];
    const frames = framesOf(framesOf(restOf('z0'), list[0]).at(-1)[1], list[1]);
    return frames.find(([, look]) => look.o > 0)[0] * ms;
  };
  const starts = [z0, z1, z2].map(bornMs);
  assert.ok(starts[0] >= peak[0] * cycle && starts[0] < starts[1] && starts[1] < starts[2], 'one after the other on the exhale');
  for (const list of [z0, z1, z2]) {
    const ms = list[1][1];
    assert.ok(ms < cycle, 'fades out before the next breath');
    const looks = framesOf(framesOf(restOf('z0'), list[0]).at(-1)[1], list[1]).map(([, look]) => look);
    assert.equal(looks.at(-1).o, 0);
    assert.ok(looks.every(({ y, sx }, i) => !i || (y <= looks[i - 1].y && sx >= looks[i - 1].sx)), 'up, and larger');
    const xs = looks.map(({ x }) => x);
    assert.ok(Math.max(...xs) - Math.min(...xs) <= 8, 'gentle horizontal drift');
  }
});

test('the eyes follow the cursor, and cross when it comes between them', () => {
  const birtie = frog();
  birtie.notice({ x: -200, y: 40 });
  assert.ok(birtie.shown.eye0.x < -8 && birtie.shown.eye1.x < -6);
  birtie.notice({ x: 66, y: 34 });
  birtie.until(5000);
  const pupil = (eye) => EYES[eye].pupil.x + birtie.shown[`eye${eye}`].x - EYES[eye].x;
  assert.ok(pupil(0) > 5 && pupil(1) < -4, 'each one looks at the other');
});

test('a scene ends at once when the cursor moves', () => {
  const birtie = frog();
  while (!idles.includes(birtie.life.state())) birtie.until(birtie.life.next() + 1);
  birtie.notice({ x: 300, y: 40 });
  assert.equal(birtie.life.state(), 'awake');
  for (const name of NAMES) if (!name.startsWith('eye')) assert.deepEqual(birtie.shown[name], restOf(name), name);
});

// Each picture on the screen costs the same, however small the change: what counts is how long something moves
test('it moves for a small part of the time while awake, and breathes smoothly while asleep', () => {
  for (const kind of [...idles, 'yawn']) assert.ok(covered(spansOf(sceneOf(kind, turnEye).moves)) <= 3300, kind);
  let awake = 0;
  for (let i = 0; i < 20; i++) {
    const birtie = frog();
    birtie.until(300_000);
    awake += birtie.moving(0, 41_000) / 20;
  }
  assert.ok(awake < 0.16, `awake: ${awake}`);

  // The cursor goes round the frog, and is noticed every second
  const birtie = frog();
  for (let t = 1000; t < 30_000; t += 1000) {
    birtie.until(t);
    birtie.notice({ x: 64 + 150 * Math.cos(t / 640), y: 50 + 120 * Math.sin(t / 640) });
  }
  assert.ok(birtie.moving(1000, 30_000) < 0.2, `behind the cursor: ${birtie.moving(1000, 30_000)}`);

  const guide = frog(false);
  guide.until(60_000);
  assert.ok(guide.moving(0, 60_000) < 0.06, 'a guide only blinks');
});
