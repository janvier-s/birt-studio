import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';
import { accentVariables, contrast, readable } from '../../web/src/lib/color.ts';
import { SETTINGS } from '../../web/src/lib/settings.ts';
import { SETTING_ROWS } from '../../web/src/lib/settings-rows.ts';

// The labels import other files without their extension, as the app does
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { getMessages } = await import('../../web/src/i18n.ts');

describe('Settings of the Apparence page', () => {
  test('each row has a setting that accepts its values, and texts in both languages', () => {
    for (const { name, control } of SETTING_ROWS) {
      const def = SETTINGS[name];
      const values = { switch: ['on', 'off'], choice: control.values, range: [control.min, control.max], font: [control.own, 'Fira Code'], color: ['', '#15803d'] }[control.type];
      for (const value of [...values, def.fallback()]) assert.equal(def.parse(def.format(value)), value, `${name} = ${value}`);
      for (const lang of ['fr', 'en']) {
        const text = getMessages(lang).settingRows[name];
        assert.ok(text?.title, `${name} ${lang}`);
        if (control.type === 'choice') assert.equal(text.options.length, control.values.length, `${name} ${lang}`);
      }
    }
  });

  test('a font name cannot carry CSS', () => {
    for (const bad of ['a"; }', "x', url(y)", 'a;b', '{']) assert.equal(SETTINGS.codeFont.parse(bad), undefined);
  });

  test('any accent colour gives readable links and buttons', () => {
    assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
    assert.equal(readable('#000000', '#ffffff', '#000000', 5), '#000000');
    for (const accent of ['#15803d', '#ffff00', '#000000', '#ffffff', '#c2410c', '#888888']) {
      assert.ok(contrast(accentVariables(accent, false)['--link'], '#ffffff') >= 5, accent);
      assert.ok(contrast(accentVariables(accent, true)['--link'], '#121212') >= 5, accent);
      for (const dark of [true, false]) {
        const v = accentVariables(accent, dark);
        assert.ok(contrast(v['--primary'], v['--primary-foreground']) >= 4.4, accent);
      }
    }
    assert.deepEqual(accentVariables('', true), {});
  });
});
