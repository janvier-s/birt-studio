// What the page answers when the desktop window wants to close. The window itself: desktop/src-tauri/src/closing.rs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerClosing, holdTyped, typedElsewhere } from '../../web/src/lib/app-close.ts';

const settled = () => new Promise((resolve) => setImmediate(resolve));
function page() {
  const scope = {};
  const asked = [];
  const stop = answerClosing(() => new Promise((yes, no) => asked.push({ yes, no })), scope);
  return { scope, asked, stop };
}

test('the window waits for the answer, then closes or stays', async () => {
  for (const [said, then] of [[true, 'close'], [false, 'stay']]) {
    const { scope, asked } = page();
    assert.equal(scope.birtMayClose(true), 'wait');
    assert.equal(scope.birtMayClose(false), 'wait');
    asked[0].yes(said);
    await settled();
    assert.equal(scope.birtMayClose(false), then);
  }
});

test('one question at a time, and a new one each time the window closes again', async () => {
  const { scope, asked } = page();
  scope.birtMayClose(true);
  scope.birtMayClose(true);
  assert.equal(asked.length, 1);
  asked[0].yes(false);
  await settled();
  assert.equal(scope.birtMayClose(true), 'wait');
  assert.equal(asked.length, 2);
});

test('an error is not a yes, and only looking does not ask', async () => {
  const { scope, asked } = page();
  assert.equal(scope.birtMayClose(false), 'stay');
  assert.equal(asked.length, 0);
  scope.birtMayClose(true);
  asked[0].no(new Error('engine down'));
  await settled();
  assert.equal(scope.birtMayClose(false), 'stay');
});

test('a page that goes away takes only its own question with it', () => {
  const { scope, stop } = page();
  const later = answerClosing(async () => true, scope);
  stop();
  assert.equal(typeof scope.birtMayClose, 'function');
  later();
  assert.equal(scope.birtMayClose, undefined);
});

test('each open editor counts until it is closed', () => {
  const [one, two] = [holdTyped(), holdTyped()];
  one();
  one();
  assert.equal(typedElsewhere(), true);
  two();
  assert.equal(typedElsewhere(), false);
});
