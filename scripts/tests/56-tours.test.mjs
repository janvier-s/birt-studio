import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { ROOT_DIR } from './_harness.mjs';
import { createTemplates } from '../../server/templates.mjs';
import { TOUR_TEXT } from '../../web/src/lib/tour-text.ts';
import { cardPlace, finishTour, nextTour, pauseTour, rememberTour, PRACTICE_IDS, stepAfter, topicProgress, TOUR_IDS, TOUR_TOPICS, TOURS, toursSeen } from '../../web/src/lib/tours.ts';

test('each step has its words in both languages, and nothing more', () => {
  for (const lang of ['fr', 'en']) {
    assert.deepEqual(Object.keys(TOUR_TEXT[lang].list), [...TOUR_IDS]);
    for (const id of TOUR_IDS) {
      const { title, about, steps } = TOUR_TEXT[lang].list[id];
      assert.ok(title && about);
      assert.deepEqual(Object.keys(steps), TOURS[id].steps.map((s) => s.id), `${id} in ${lang}`);
      for (const [head, text] of Object.values(steps)) assert.ok(head && text.length < 190, text);
    }
  }
});

test('each tour is in one topic, and the topics have a name in both languages', () => {
  assert.deepEqual(TOUR_TOPICS.flatMap((topic) => [...topic.tours]).sort(), [...TOUR_IDS].sort());
  assert.deepEqual(topicProgress(['pdf', 'start', 'ai', 'aiBulk']), { basics: 2, data: 0, ai: 2, expert: 0 });
  for (const lang of ['fr', 'en']) {
    const { topics, list } = TOUR_TEXT[lang];
    assert.deepEqual(Object.keys(topics), TOUR_TOPICS.map((topic) => topic.id));
    for (const { title } of Object.values(list)) assert.ok(!Object.values(topics).includes(title), title);
  }
});

test('the badge is on each tour with an exercise, and only there', () => {
  const guide = readFileSync(path.join(ROOT_DIR, 'web/src/components/TourGuide.tsx'), 'utf8');
  const exercises = [...guide.matchAll(/^  (\w+): \{ Practice: /gm)].map((m) => m[1]);
  assert.deepEqual(exercises.sort(), [...PRACTICE_IDS].sort());
  assert.deepEqual([TOUR_TEXT.fr.exercise, TOUR_TEXT.en.exercise], ['Exercice', 'Practice']);
});

test('a tour only knows the page: no request, no report, no AI', () => {
  for (const file of ['lib/tours.ts', 'components/TourGuide.tsx']) {
    const source = readFileSync(path.join(ROOT_DIR, 'web/src', file), 'utf8');
    assert.doesNotMatch(source, /from '[^']*\/api'|fetch\(|onSetProperty|\bsend\(/, file);
  }
});

test('the AI can offer every tour, and only those', () => {
  const offered = readFileSync(path.join(ROOT_DIR, 'server/ai-plan.mjs'), 'utf8').matchAll(/\[\[tour:(\w+)\]\]/g);
  assert.deepEqual([...new Set([...offered].map((m) => m[1]))].sort(), [...TOUR_IDS].sort());
});

test('no tour text uses an em dash, and each tour has a takeaway', () => {
  for (const lang of ['fr', 'en']) {
    assert.doesNotMatch(JSON.stringify(TOUR_TEXT[lang]), /\u2014/);
    for (const id of TOUR_IDS) assert.ok(TOUR_TEXT[lang].tips[id], `${id} in ${lang}`);
  }
});

test('one finished tour is counted in the singular in French', () => {
  assert.equal(TOUR_TEXT.fr.topicCountOne, '{n} tuto terminé sur {total}');
  assert.equal(TOUR_TEXT.fr.topicCount, '{n} tutos terminés sur {total}');
});

test('missing steps are jumped over, in both directions', () => {
  const missing = new Set([1, 2, 5]);
  assert.equal(stepAfter(0, 1, 6, missing), 3);
  assert.equal(stepAfter(3, -1, 6, missing), 0);
  assert.equal(stepAfter(4, 1, 6, missing), null);
  assert.equal(stepAfter(0, -1, 6, missing), null);
});

test('the card stays in the window, and beside its target when there is room', () => {
  const card = { width: 368, height: 170 };
  const view = { width: 1400, height: 900 };
  const boxes = { button: { left: 1300, top: 8, width: 60, height: 30 }, sidebar: { left: 0, top: 48, width: 270, height: 850 }, panel: { left: 1000, top: 48, width: 400, height: 850 }, bottom: { left: 300, top: 630, width: 700, height: 260 }, all: { left: 0, top: 0, width: 1400, height: 900 } };
  for (const [name, box] of Object.entries(boxes)) {
    for (const window of [view, { width: 420, height: 600 }]) {
      // As the page gives it: the part of the target inside the window
      const x = Math.min(box.left, window.width - 40);
      const y = Math.min(box.top, window.height - 40);
      const { left, top } = cardPlace({ left: x, top: y, width: Math.min(box.width, window.width - x), height: Math.min(box.height, window.height - y) }, card, window);
      assert.ok(left >= 12 && left + card.width <= window.width, `${name}: ${left}`);
      assert.ok(top >= 12 && top + card.height <= window.height, `${name}: ${top}`);
    }
    if (name === 'all') continue;
    const { left, top } = cardPlace(box, card, view);
    const apart = left >= box.left + box.width || left + card.width <= box.left || top >= box.top + box.height || top + card.height <= box.top;
    assert.ok(apart, `${name} is not covered`);
  }
});

describe('What was seen', () => {
  beforeEach(() => {
    const kept = new Map();
    globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  });
  test('the tour is offered once, and a finished one is remembered', () => {
    assert.deepEqual(toursSeen(), { offered: false, done: [] });
    rememberTour();
    assert.deepEqual(toursSeen(), { offered: true, done: [] });
    rememberTour('pdf');
    rememberTour('pdf');
    assert.deepEqual(toursSeen(), { offered: true, done: ['pdf'] });
  });
  test('progress counts each tour once and suggests only unfinished tours', () => {
    assert.equal(finishTour('data').next, 'start');
    assert.deepEqual(finishTour('data').done, ['data']);
    assert.equal(finishTour('start').next, 'layout');
    for (const id of TOUR_IDS) finishTour(id);
    assert.deepEqual(finishTour('ai'), { id: 'ai', done: TOUR_IDS, next: undefined, topic: undefined });
    assert.deepEqual(toursSeen().done, TOUR_IDS);
  });
  test('a topic is celebrated once, by the tour that completes it', () => {
    for (const id of ['start', 'layout', 'data', 'pdf', 'properties']) assert.equal(finishTour(id).topic, undefined, id);
    assert.equal(finishTour('versions').topic, 'basics');
    assert.equal(finishTour('versions').topic, undefined);
    assert.equal(finishTour('ai').next, 'tables');
  });
  test('the next tour is the one left in the middle, else the first one not done', () => {
    assert.deepEqual(nextTour([]), { tour: 'start', step: 0, resume: false });
    assert.deepEqual(nextTour(['start', 'data']), { tour: 'layout', step: 0, resume: false });
    pauseTour({ tour: 'tables', step: 2 });
    assert.deepEqual(nextTour(['start']), { tour: 'tables', step: 2, resume: true });
    assert.deepEqual(nextTour(['start'], null), { tour: 'layout', step: 0, resume: false });
    assert.equal(nextTour(TOUR_IDS, null), null);
  });
  test('damaged or blocked storage does not matter', () => {
    localStorage.setItem('birt-studio-tours', '{"done":["other",3]');
    assert.deepEqual(toursSeen(), { offered: false, done: [] });
    localStorage.setItem('birt-studio-tours', '{"done":["other","ai"]}');
    assert.deepEqual(toursSeen(), { offered: false, done: ['ai'] });
    globalThis.localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    assert.equal(rememberTour('ai').offered, true);
  });
});

test('the demo report is created inside the app home folder and stays valid', () => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'birt-tour-demo-'));
  try {
    const templates = createTemplates({ home });
    const first = templates.demo();
    assert.equal(first.path, path.join(home, 'demo', 'facture-demo.rptdesign'));
    assert.ok(existsSync(first.path));
    assert.match(readFileSync(first.path, 'utf8'), /<report /);
    const second = templates.demo();
    assert.equal(second.path, first.path);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
