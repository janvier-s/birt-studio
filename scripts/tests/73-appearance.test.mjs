import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { beforeEach, describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) };

const { APP_ZOOMS, getSetting, resetSome, setSetting } = await import('../../web/src/lib/settings.ts');
const { BIRT_COLORS, COLOR_NAMES, lookVariables, parseColors } = await import('../../web/src/lib/app-colors.ts');
const { PAINT, paintBirtie } = await import('../../web/src/lib/birtie-colors.ts');
const { DARK_THEMES, LIGHT_THEMES, TERMINAL_THEMES, THEMES, themeNames } = await import('../../web/src/lib/themes.ts');
const { contrast } = await import('../../web/src/lib/color.ts');
const { getMessages } = await import('../../web/src/i18n.ts');

beforeEach(() => store.clear());

describe('Appearance: what a new user gets', () => {
  test('the BIRT Studio theme, the font of the system, normal size and zoom', () => {
    assert.equal(getSetting('themeLight'), 'charcoal');
    assert.equal(getSetting('themeDark'), 'charcoal');
    assert.equal(getSetting('appFont'), 'system');
    assert.equal(getSetting('appFontSize'), 14);
    assert.equal(getSetting('zoom'), '100');
    assert.deepEqual(getSetting('colorsLight'), {});
  });

  test('a choice saved before stays, also the former default', () => {
    store.set('birt-studio-theme-light', 'birt');
    store.set('birt-studio-theme-dark', 'nord');
    store.set('birt-studio-app-font', 'Geist');
    assert.deepEqual([getSetting('themeLight'), getSetting('themeDark'), getSetting('appFont')], ['birt', 'nord', 'Geist']);
  });

  test('a damaged size or zoom gives the normal one', () => {
    for (const bad of ['0', '99', 'big', '-1']) {
      store.set('birt-studio-app-font-size', bad);
      store.set('birt-studio-zoom', bad);
      assert.deepEqual([getSetting('appFontSize'), getSetting('zoom')], [14, '100'], bad);
    }
    for (const zoom of APP_ZOOMS) { setSetting('zoom', zoom); assert.equal(getSetting('zoom'), zoom); }
  });
});

describe('Themes of Oleafly', () => {
  test('all of them are there, for both modes', () => {
    for (const id of ['github', 'neutral', 'charcoal', 'ink', 'quiet-gray', 'atom-one-light', 'islands-light', 'paper', 'one']) assert.ok(THEMES.light[id], id);
    for (const id of ['github', 'neutral', 'charcoal', 'ink', 'quiet-gray', 'one-dark-pro', 'one-dark-pro-darker', 'one-dark-pro-flat', 'islands-dark', 'jetbrains-dark', 'darcula', 'linear', 'dracula', 'nord', 'tokyo-night', 'rose-pine', 'catppuccin', 'one']) assert.ok(THEMES.dark[id], id);
  });

  test('the default theme comes first, and each name goes with its theme', () => {
    for (const [mode, ids] of [['light', LIGHT_THEMES], ['dark', DARK_THEMES]]) {
      assert.deepEqual(ids.slice(0, 3), ['charcoal', 'github', 'birt']);
      assert.equal(new Set(ids).size, ids.length);
      ids.forEach((id, i) => assert.equal(themeNames(mode)[i], THEMES[mode][id]?.name ?? 'Charcoal'));
      assert.equal(new Set(themeNames(mode)).size, ids.length, 'no name twice');
    }
    const names = getMessages('en').settingRows.terminalTheme.options;
    assert.equal(names[TERMINAL_THEMES.indexOf('dracula-dark')], 'Dracula (dark)');
    assert.equal(names[TERMINAL_THEMES.indexOf('paper-light')], 'Paper (light)');
  });
});

describe('Colours replaced by the user', () => {
  const parseOwnColors = (raw) => parseColors(raw, COLOR_NAMES);
  test('only known names and #rrggbb go into the page', () => {
    assert.deepEqual(parseOwnColors('{"background":"#ABCDEF","border":"red","--x":"#000000","link":"url(x)"}'), { background: '#abcdef' });
    for (const bad of ['', '{', '[]', 'null', '3']) assert.equal(parseOwnColors(bad), undefined, bad);
  });

  test('they win over the theme and the accent, in their own mode', () => {
    setSetting('colorsLight', { background: '#fff0f5', primary: '#ffee00' });
    const vars = lookVariables('github', 'light', '#15803d', getSetting('colorsLight'));
    assert.equal(vars['--background'], '#fff0f5');
    assert.equal(vars['--primary'], '#ffee00');
    assert.ok(contrast(vars['--primary-foreground'], '#ffee00') >= 4.5, 'the text of the button follows');
    assert.deepEqual(getSetting('colorsDark'), {});
    assert.equal(lookVariables('github', 'dark', '', getSetting('colorsDark'))['--background'], THEMES.dark.github.bg);
    resetSome(['colorsLight']);
    assert.equal(lookVariables('github', 'light', '', getSetting('colorsLight'))['--background'], '#ffffff');
  });

  test('they also work on the theme of BIRT Studio, whose colours are those of index.css', () => {
    assert.deepEqual(lookVariables('birt', 'light', '', { link: '#123456' }), { '--link': '#123456' });
    const css = readFileSync(new URL('../../web/src/index.css', import.meta.url), 'utf8');
    const block = (start) => Object.fromEntries([...css.slice(css.indexOf(start)).split('\n}')[0].matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
    const light = block('\n:root {');
    const dark = { ...light, ...block('\n.dark {') };
    for (const name of COLOR_NAMES) assert.deepEqual([BIRT_COLORS.light[name], BIRT_COLORS.dark[name]], [light[name], dark[name]], name);
  });

  test('each colour has a name in both languages', () => {
    for (const lang of ['fr', 'en']) for (const name of COLOR_NAMES) assert.ok(getMessages(lang).lookColors.names[name], `${lang} ${name}`);
  });
});

describe('Birtie', () => {
  test('is the approved one until the user changes it', () => {
    assert.deepEqual(getSetting('birtieColors'), {});
    assert.deepEqual(paintBirtie({}), {});
    const splash = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');
    for (const name of ['dark', 'skin', 'light', 'feet', 'ink']) assert.ok(splash.includes(`var(--birtie-${name}, ${PAINT[name]})`), `${name} is the same on the splash`);
  });

  test('a new skin changes its shades, and a reset brings the usual ones back', () => {
    let told = 0;
    globalThis.window = { dispatchEvent: () => told++, addEventListener() {}, removeEventListener() {} };
    const usual = { ...PAINT };
    setSetting('birtieColors', { skin: '#16a34a', shell: '#000000' });
    assert.deepEqual(getSetting('birtieColors'), { skin: '#16a34a' });
    const vars = paintBirtie(getSetting('birtieColors'));
    assert.equal(vars['--birtie-skin'], '#16a34a');
    for (const name of ['dark', 'light', 'feet', 'throatIn']) assert.notEqual(PAINT[name], usual[name], name);
    assert.equal(PAINT.ink, usual.ink);
    paintBirtie(getSetting('birtieColors'));
    assert.equal(told, 1, 'drawn again only for a change');
    resetSome(['birtieColors']);
    paintBirtie(getSetting('birtieColors'));
    assert.deepEqual(PAINT, usual);
    delete globalThis.window;
  });

  test('no colour of the frog is written in its drawing', () => {
    const drawing = readFileSync(new URL('../../web/src/lib/mascot-draw.ts', import.meta.url), 'utf8');
    for (const name of ['dark', 'skin', 'feet', 'ink', 'tongue']) assert.ok(!drawing.includes(PAINT[name]), name);
  });
});

test('the sizes counted from the window follow the zoom', () => {
  // `vh` and `vw` ignore it: use var(--vh) and var(--vw)
  for (const file of ['App', 'components/TopBar', 'components/OpenReportDialog', 'components/SaveAsDialog', 'components/VisualBuilder', 'components/visual/SidebarShell', 'components/visual/TableToolbar', 'components/visual/CanvasNode', 'components/visual/OutlineTree', 'components/ExpressionDialog', 'components/QuotaMeter', 'components/TourGuide', 'components/ui/popover']) {
    const text = readFileSync(new URL(`../../web/src/${file}.tsx`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /\d(vh|vw)\b|h-screen|w-screen/, file);
  }
});
