// "File changed" said at once, settings in a file, words to check, and the texts of the small additions
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { watchFile } from '../../server/file-watch.mjs';

// The app imports its files without their extension
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});

const stored = new Map();
globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => void stored.set(k, String(v)), removeItem: (k) => void stored.delete(k) };
const { SETTINGS, getSetting, resetSettings, setSetting } = await import('../../web/src/lib/settings.ts');
const { settingsFromText, settingsToText } = await import('../../web/src/lib/settings-file.ts');
const { hasXmlComments } = await import('../../web/src/lib/xml-comments.ts');
const { judgedWords, wordsIn } = await import('../../web/src/lib/code-hints.ts');
const { EXTRA_TEXTS } = await import('../../web/src/lib/extra-text.ts');
const { shortcutList } = await import('../../web/src/lib/shortcuts.ts');
const { getMessages } = await import('../../web/src/i18n.ts');

describe('A file changed by another program', () => {
  const setup = (start) => {
    const told = [];
    const it = { state: start, pages: 1, reads: 0, told };
    it.watch = watchFile({ everyMs: 1e6, listening: () => it.pages > 0, tell: (s) => told.push(s), read: async () => { it.reads++; if (!it.state) throw new Error('down'); return it.state; } });
    return it;
  };

  test('is told once for each new version, and again to a page that opens later', async () => {
    const it = setup({ path: '/a', changed: false, mark: '1' });
    await it.watch.look();
    it.state = { path: '/a', changed: true, mark: '2' };
    await it.watch.look();
    await it.watch.look();
    assert.deepEqual(it.told.map((s) => s.changed), [false, true]);
    it.state = { path: '/a', changed: true, mark: '3' };
    await it.watch.look();
    assert.equal(it.told.at(-1).mark, '3');
    it.watch.again();
    await wait(5);
    assert.equal(it.told.length, 4);
    it.watch.stop();
  });

  test('asks nothing without a page, and survives an engine that does not answer', async () => {
    const it = setup(null);
    await it.watch.look();
    assert.equal(it.reads, 1);
    it.pages = 0;
    await it.watch.look();
    assert.equal(it.reads, 1);
    assert.deepEqual(it.told, []);
    it.watch.stop();
  });
});

test('a comment typed in the XML is seen, not the same text in a script', () => {
  assert.equal(hasXmlComments('<a><!-- x --></a>'), true);
  assert.equal(hasXmlComments('<a><![CDATA[<!-- x -->]]></a>'), false);
  assert.equal(hasXmlComments('<a><![CDATA[x]]><!-- y --><![CDATA[z]]></a>'), true);
  assert.ok(EXTRA_TEXTS.fr.comments.file && EXTRA_TEXTS.en.comments.typed);
});

describe('Settings in a file', () => {
  test('come back the same, without the folders of this computer', () => {
    resetSettings();
    setSetting('zoom', '125');
    setSetting('codeFontSize', 17);
    setSetting('excelSheets', 'one');
    setSetting('folders', ['/Users/someone/private']);
    setSetting('notifyDone', 'on');
    const text = settingsToText();
    assert.ok(!text.includes('someone'));
    const portable = Object.keys(SETTINGS).filter((name) => !['folders', 'notifyDone'].includes(name));
    assert.deepEqual(Object.keys(JSON.parse(text).settings).sort(), portable.sort());
    resetSettings();
    assert.deepEqual(settingsFromText(text), { loaded: portable.length, skipped: 0 });
    assert.deepEqual([getSetting('zoom'), getSetting('codeFontSize'), getSetting('excelSheets')], ['125', 17, 'one']);
  });

  test('a value left at its default comes back too, also from an older file that did not name it', () => {
    resetSettings();
    const text = settingsToText();
    for (const file of [text, '{"kind":"birt-studio-settings","version":1,"settings":{}}']) {
      setSetting('zoom', '150');
      setSetting('folders', ['/Users/someone/private']);
      assert.ok(settingsFromText(file));
      assert.equal(getSetting('zoom'), '100');
      assert.deepEqual([...getSetting('folders')], ['/Users/someone/private'], 'the folders of this computer stay');
    }
    resetSettings();
  });

  test('a wrong file or a wrong value changes nothing', () => {
    resetSettings();
    for (const text of ['', '[]', 'null', '{"kind":"other","settings":{"zoom":"125"}}', '{"kind":"birt-studio-settings"}']) assert.equal(settingsFromText(text), null, text);
    const result = settingsFromText(JSON.stringify({ kind: 'birt-studio-settings', settings: { zoom: '9999', nothing: 'x', folders: '["/tmp"]', constructor: 'x', radius: 4, previewFormat: 'HTML' } }));
    assert.deepEqual(result, { loaded: 1, skipped: 5 });
    assert.equal(getSetting('zoom'), '100');
    assert.deepEqual([...getSetting('folders')], []);
    resetSettings();
  });

  test('the first values are those the app had before', () => {
    assert.deepEqual(['autoRenderDelay', 'dataPreviewRows', 'excelSheets', 'notifyDone'].map(getSetting), ['200', '25', 'pages', 'off']);
    assert.ok(SETTINGS.visualSpelling);
  });

  test('the spelling follows the language of the interface until it is chosen', () => {
    resetSettings();
    setSetting('lang', 'fr');
    assert.equal(getSetting('codeSpelling'), 'fr');
    setSetting('lang', 'en');
    assert.equal(getSetting('codeSpelling'), 'en');
    setSetting('codeSpelling', 'both');
    setSetting('lang', 'fr');
    assert.equal(getSetting('codeSpelling'), 'both');
    resetSettings();
  });
});

test('the words of a label are judged as those of the code', () => {
  const words = (text) => judgedWords(text).map((w) => w.word);
  assert.deepEqual(words("L'adresse de livraizon, orderDate TOTAL n° 12 abc_def"), ["L'adresse", 'livraizon']);
  const text = '<text-property name="text">Bonjour livraizon</text-property>';
  assert.deepEqual(wordsIn(text).map((w) => text.slice(w.start, w.end)), ['Bonjour', 'livraizon']);
});

test('both languages have every text, without a long dash, and Cut is in the list of shortcuts', () => {
  const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${at}${k}`, v]] : flat(v, `${at}${k}.`)));
  const [fr, en] = [flat(EXTRA_TEXTS.fr), flat(EXTRA_TEXTS.en)];
  assert.deepEqual(fr.map(([k]) => k), en.map(([k]) => k));
  for (const [k, v] of [...fr, ...en]) assert.ok(v && !v.includes('\u2014'), k);
  assert.ok(shortcutList(getMessages('fr')).some((s) => s.keys === 'Cmd+X'));
});
