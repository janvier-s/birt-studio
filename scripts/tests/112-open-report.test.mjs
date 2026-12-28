import test from 'node:test';
import assert from 'node:assert/strict';
import { holdReport } from '../../web/src/lib/open-report.ts';

const report = (path) => ({ path, xml: `<${path}/>` });
/** What a form does when a name is used elsewhere: it waits for a yes or a no */
const asking = (held, visit) => {
  const answers = [];
  const ask = { run: async () => { answers.push('yes'); }, dropped: () => answers.push('no') };
  return { ask, answers, shown: held.change(visit, { renameAsk: ask }) };
};
const opened = () => {
  const held = holdReport(() => {});
  held.open(report('A'), 1);
  return held;
};

test('a form that waits gets its answer when the report is switched, opened again or closed', () => {
  for (const leave of [(held) => held.open(report('B'), 1), (held) => held.open(report('A'), 1), (held) => held.close()]) {
    const held = opened();
    const { answers } = asking(held, 1);
    assert.deepEqual(answers, []);
    leave(held);
    assert.deepEqual(answers, ['no']);
    assert.equal(held.doc?.renameAsk ?? null, null);
  }
});

test('or when it is cancelled, or replaced by another question, but not when the report changes', () => {
  const held = opened();
  const first = asking(held, 1);
  held.change(1, { snapshot: report('A'), selectedId: 2 });
  assert.deepEqual(first.answers, []);
  const second = asking(held, 1);
  assert.deepEqual([first.answers, second.answers], [['no'], []]);
  held.change(1, { renameAsk: null });
  assert.deepEqual(second.answers, ['no']);
});

test('the yes comes first when the user agrees', async () => {
  const held = opened();
  const { answers } = asking(held, 1);
  // As App.tsx does
  void held.doc.renameAsk.run();
  held.change(1, { renameAsk: null });
  assert.equal(answers[0], 'yes');
});

test('what is about a report that is gone changes nothing', () => {
  const held = opened();
  held.open(report('B'), 5);
  const before = held.doc;
  assert.equal(asking(held, 1).shown, false);
  assert.equal(held.change(1, { snapshot: report('A') }), false);
  assert.equal(held.doc, before);
  held.close();
  assert.equal(held.change(2, { selectedId: 3 }), false);
  assert.equal(held.change(undefined, { selectedId: 3 }), false);
  assert.equal(held.doc, null);
});
