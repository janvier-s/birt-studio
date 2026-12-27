import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as tick } from 'node:timers/promises';
import { afterMouseUp } from '../../web/src/lib/mouse-selection.ts';

test('selection is read once after the mouseup handlers finish', async () => {
  const target = new EventTarget();
  let reads = 0;
  afterMouseUp(() => reads++, target);
  target.dispatchEvent(new Event('mouseup'));
  target.dispatchEvent(new Event('mouseup'));
  assert.equal(reads, 0);
  await tick(0);
  assert.equal(reads, 1);
});

for (const released of [false, true]) {
  test(`unmount cancels the selection read ${released ? 'after' : 'before'} mouseup`, async () => {
    const target = new EventTarget();
    const cancel = afterMouseUp(() => assert.fail('read after unmount'), target);
    if (released) target.dispatchEvent(new Event('mouseup'));
    cancel();
    target.dispatchEvent(new Event('mouseup'));
    await tick(0);
  });
}
