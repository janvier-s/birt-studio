import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { accentVariables, contrast } = await import('../../web/src/lib/color.ts');
const { THEMES, themeVariables } = await import('../../web/src/lib/themes.ts');
const { BIRT_COLORS, lookVariables } = await import('../../web/src/lib/app-colors.ts');

const SURFACES = ['--background', '--raised', '--desk', '--fill', '--selected'];
const TEXTS = ['--foreground', '--muted-foreground', '--link', '--success', '--warning', '--destructive'];

describe('High contrast', () => {
  for (const mode of ['light', 'dark']) {
    for (const id of Object.keys(THEMES[mode])) {
      test(`${id} (${mode}): texts read at 7:1, borders and buttons are seen`, () => {
        const v = themeVariables(id, mode, true);
        for (const surface of SURFACES) {
          for (const text of TEXTS) assert.ok(contrast(v[text], v[surface]) >= 7, `${text} on ${surface}: ${contrast(v[text], v[surface]).toFixed(2)}`);
          for (const border of ['--border', '--border-soft']) assert.ok(contrast(v[border], v[surface]) >= 3, `${border} on ${surface}: ${contrast(v[border], v[surface]).toFixed(2)}`);
        }
        assert.ok(contrast(v['--destructive-foreground'], v['--destructive']) >= 7, 'text of the red button');
        const a = lookVariables(id, mode, '', {}, true);
        for (const surface of SURFACES) {
          for (const accent of ['--link', '--ring']) assert.ok(contrast(a[accent], v[surface]) >= 7, `${accent} on ${surface}: ${contrast(a[accent], v[surface]).toFixed(2)}`);
          assert.ok(contrast(a['--primary'], v[surface]) >= 3, `edge of a button on ${surface}: ${contrast(a['--primary'], v[surface]).toFixed(2)}`);
        }
        assert.ok(contrast(a['--primary'], a['--primary-foreground']) >= 7, 'text of a filled button');
      });
    }
    test(`the BIRT Studio theme (${mode}) has its accent in high contrast too`, () => {
      const a = lookVariables('birt', mode, '', {}, true);
      for (const name of ['background', 'raised', 'desk', 'fill', 'selected']) {
        const surface = BIRT_COLORS[mode][name];
        assert.ok(contrast(a['--link'], surface) >= 7, `--link on ${name}`);
        assert.ok(contrast(a['--ring'], surface) >= 7, `--ring on ${name}`);
        assert.ok(contrast(a['--primary'], surface) >= 3, `--primary on ${name}`);
      }
      assert.ok(contrast(a['--primary'], a['--primary-foreground']) >= 7);
      assert.deepEqual(lookVariables('birt', mode, '', {}), {}, 'normal contrast changes nothing');
    });
  }

  test('any accent colour gives high-contrast links, rings and buttons', () => {
    for (const accent of ['#15803d', '#ffff00', '#000000', '#ffffff', '#c2410c', '#888888', '#195be3']) {
      for (const dark of [true, false]) {
        const background = dark ? '#0d0d0d' : '#ffffff';
        const a = accentVariables(accent, dark, background, true);
        assert.ok(contrast(a['--link'], background) >= 7, `link ${accent}`);
        assert.ok(contrast(a['--ring'], background) >= 7, `ring ${accent}`);
        assert.ok(contrast(a['--primary'], a['--primary-foreground']) >= 7, `button text ${accent}`);
        assert.ok(contrast(a['--primary'], background) >= 3, `button edge ${accent}`);
      }
    }
    assert.equal(accentVariables('#15803d', false)['--primary'], '#15803d', 'normal contrast keeps the accent');
  });

  test('the page carries the signals, also before React starts', () => {
    const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');
    assert.match(html, /<meta name="darkreader-lock"/);
    assert.match(html, /<meta name="color-scheme" content="light dark"/);
    const css = readFileSync(new URL('../../web/src/index.css', import.meta.url), 'utf8');
    assert.match(css, /--ml-ignore: true/);
    assert.match(css, /@media \(prefers-contrast: more\)/);
    assert.match(css, /@media \(forced-colors: active\)/);
    assert.match(css, /\.more-contrast :focus-visible/);
    assert.match(css, /outline-width: 3px/);
    const early = readFileSync(new URL('../../web/public/start-look.js', import.meta.url), 'utf8');
    assert.match(early, /birt-studio-contrast/);
    assert.match(early, /more-contrast/);
  });
});
