import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';
import { STATUS_BAR_HOLD_MS, statusBarHasNews, statusBarShown, statusBarStays } from '../../web/src/lib/status-bar.ts';
import { SETTINGS } from '../../web/src/lib/settings.ts';
import { SETTING_ROWS } from '../../web/src/lib/settings-rows.ts';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { getMessages } = await import('../../web/src/i18n.ts');

describe('Status bar setting', () => {
  test('shown by default, and accepts shown, auto or hidden', () => {
    const def = SETTINGS.statusBar;
    assert.equal(def.fallback(), 'shown');
    for (const value of ['shown', 'auto', 'hidden']) assert.equal(def.parse(def.format(value)), value);
    assert.equal(def.parse('sometimes'), undefined);
  });

  test('lives in the App tab, with texts and options in both languages', () => {
    const row = SETTING_ROWS.find((r) => r.name === 'statusBar');
    assert.deepEqual(row, { name: 'statusBar', tab: 'app', group: 'display', control: { type: 'choice', values: ['shown', 'auto', 'hidden'] } });
    for (const lang of ['en', 'fr']) {
      const text = getMessages(lang).settingRows.statusBar;
      assert.ok(text.title, lang);
      assert.ok(text.hint, lang);
      assert.equal(text.options.length, 3, lang);
    }
  });
});

describe('When the status bar shows', () => {
  const none = { message: '', busy: false, failed: false, rendered: false };

  test('it has news for a message, a render in progress, a finished render or a failure', () => {
    assert.equal(statusBarHasNews(none), false);
    assert.equal(statusBarHasNews({ ...none, message: '   ' }), false);
    for (const change of [{ message: 'Saved' }, { busy: true }, { failed: true }, { rendered: true }]) {
      assert.equal(statusBarHasNews({ ...none, ...change }), true, JSON.stringify(change));
    }
  });

  test('a render in progress or failed stays; the rest is held for a moment', () => {
    assert.equal(statusBarStays({ busy: false, failed: false }), false);
    assert.equal(statusBarStays({ busy: true, failed: false }), true);
    assert.equal(statusBarStays({ busy: false, failed: true }), true);
    assert.ok(STATUS_BAR_HOLD_MS > 0);
  });

  test('shown is always there, hidden never, auto follows the wake state', () => {
    assert.deepEqual([true, false].map((awake) => statusBarShown('shown', awake)), [true, true]);
    assert.deepEqual([true, false].map((awake) => statusBarShown('hidden', awake)), [false, false]);
    assert.deepEqual([true, false].map((awake) => statusBarShown('auto', awake)), [true, false]);
  });
});
