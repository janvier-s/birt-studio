import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, describe, test } from 'node:test';
import { chordOf, keysText } from '../../web/src/lib/keys.ts';
import { getSetting, resetSettings, setSetting } from '../../web/src/lib/settings.ts';
import { actionFor, DEFAULT_KEYS, defaultKeys, giveKeys, isFreedInCode, keyProblem, keysOf, SHORTCUT_IDS, shortcutList } from '../../web/src/lib/shortcuts.ts';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { getMessages } = await import('../../web/src/i18n.ts');

const none = {};
/** `mods`: m Cmd key, c Ctrl, a Alt, s Shift */
const press = (key, code = '', mods = '') => ({ key, code, metaKey: mods.includes('m'), ctrlKey: mods.includes('c'), altKey: mods.includes('a'), shiftKey: mods.includes('s') });
const S = (mods) => press('s', 'KeyS', mods);

describe('Pressed keys', () => {
  test('Cmd on a Mac is Ctrl elsewhere', () => {
    assert.equal(chordOf(S('m'), true), 'Cmd+S');
    assert.equal(chordOf(S('c'), false), 'Cmd+S');
    assert.equal(chordOf(S('c'), true), 'Ctrl+S');
    assert.equal(chordOf(S('m'), false), 'Meta+S');
  });
  test('letters, digits and signs of every keyboard', () => {
    assert.equal(chordOf(press('ƒ', 'KeyF', 'ma'), true), 'Cmd+Alt+F');
    // AZERTY: the letter written on the key, not its place
    assert.equal(chordOf(press('z', 'KeyW', 'm'), true), 'Cmd+Z');
    assert.equal(chordOf(press('&', 'Digit1', 'm'), true), 'Cmd+1');
    assert.equal(chordOf(press('/', 'Period', 'cs'), false), 'Cmd+/');
    assert.equal(chordOf(press('я', 'KeyZ', 'c'), false), 'Cmd+Z');
    assert.equal(chordOf(press('+', 'Equal', 'cs'), false), 'Cmd+Plus');
    assert.equal(chordOf(press('Backspace', 'Backspace'), true), 'Delete');
  });
  test('a modifier alone, AltGr and composed text are no shortcut', () => {
    assert.equal(chordOf(press('Meta', 'MetaLeft', 'm'), true), null);
    assert.equal(chordOf({ ...press('@', 'Digit0', 'ca'), getModifierState: (k) => k === 'AltGraph' }, false), null);
    assert.equal(chordOf({ ...S('m'), isComposing: true }, true), null);
  });
  test('shown as the computer writes them', () => {
    assert.equal(keysText('Cmd+Plus', true), '⌘+');
    assert.equal(keysText('Cmd+Plus', false), 'Ctrl++');
  });
});

describe('Changed shortcuts', () => {
  afterEach(() => resetSettings());

  test('the app starts without a conflict, and each default can be given back', () => {
    for (const id of SHORTCUT_IDS) assert.equal(keyProblem(id, defaultKeys(id), none, true), null, id);
  });
  test('the new keys work and the old ones do not', () => {
    const changed = giveKeys('save', 'Cmd+Shift+E', [], none);
    assert.equal(actionFor(press('E', 'KeyE', 'ms'), 'visual', changed, true), 'save');
    assert.equal(actionFor(S('m'), 'visual', changed, true), null);
    assert.equal(actionFor(press('E', 'KeyE', 'cs'), 'visual', changed, false), 'save');
  });
  test('a place comes before everywhere', () => {
    const enter = press('Enter', 'Enter', 'm');
    assert.equal(actionFor(enter, 'code', none, true), 'codeApply');
    assert.equal(actionFor(enter, 'visual', none, true), 'render');
    assert.equal(actionFor(enter, 'code', giveKeys('codeApply', 'F8', [], none), true), 'render');
  });
  test('Cmd+Y redoes while redo keeps its keys', () => {
    const y = press('y', 'KeyY', 'c');
    assert.equal(actionFor(y, 'visual', none, false), 'redo');
    assert.equal(actionFor(y, 'visual', { redo: 'F8' }, false), null);
    assert.equal(actionFor(y, 'visual', { bold: 'Cmd+Y' }, false), 'bold');
  });
  test('a conflict names the other action, only where both can be used', () => {
    assert.deepEqual(keyProblem('duplicate', 'Cmd+S', none, true), { kind: 'used', by: ['save'] });
    assert.deepEqual(keyProblem('save', 'Cmd+F', none, true), { kind: 'used', by: ['codeFind', 'searchPdf'] });
    assert.deepEqual(keyProblem('codeFind', 'Cmd+K', none, true), { kind: 'used', by: ['codeUnfoldAll'] });
    assert.equal(keyProblem('duplicate', 'Cmd+F', none, true), null);
    // Its first keys, taken since by another action
    assert.deepEqual(keyProblem('copy', 'Cmd+C', { copy: 'F8', cut: 'Cmd+C' }, true), { kind: 'used', by: ['cut'] });
  });
  test('taking keys leaves the other action without any', () => {
    const changed = giveKeys('duplicate', 'Cmd+B', ['bold'], none);
    assert.deepEqual(changed, { duplicate: 'Cmd+B', bold: '' });
    assert.equal(actionFor(press('b', 'KeyB', 'm'), 'visual', changed, true), 'duplicate');
    assert.equal(keysOf('bold', changed), '');
    assert.deepEqual(giveKeys('bold', 'Cmd+B', ['duplicate'], changed), { duplicate: '' });
  });
  test('keys that would write, or belong to the computer, are refused', () => {
    const kind = (id, keys, mac = true) => keyProblem(id, keys, none, mac)?.kind;
    for (const keys of ['D', 'Shift+D', 'Alt+D', 'Enter', 'Escape', 'Cmd+Tab', 'Meta+S']) assert.equal(kind('duplicate', keys), 'plain', keys);
    assert.equal(kind('save', 'Delete'), 'plain');
    assert.equal(kind('duplicate', 'Cmd+W'), 'system');
    assert.equal(kind('duplicate', 'Cmd+H'), 'system');
    assert.equal(kind('duplicate', 'Cmd+H', false), undefined);
    assert.equal(kind('codeFind', 'Cmd+C'), 'text');
    assert.equal(kind('codeFind', 'F9'), undefined);
  });
  test('the code editor forgets the keys that were moved', () => {
    const l = press('l', 'KeyL', 'm');
    assert.equal(isFreedInCode(l, none, true), false);
    assert.equal(isFreedInCode(l, { sendToAi: 'F9' }, true), true);
    assert.equal(isFreedInCode(l, { sendToAi: 'F9', codeFind: 'Cmd+L' }, true), false);
  });
  test('kept, listed, and set back', () => {
    // As after a restart: only the stored text is left
    const stored = new Map();
    globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)), removeItem: (k) => stored.delete(k) };
    try {
      setSetting('shortcuts', giveKeys('duplicate', 'Cmd+J', [], none));
      assert.equal(stored.get('birt-studio-shortcuts'), '{"duplicate":"Cmd+J"}');
      assert.equal(keysOf('duplicate'), 'Cmd+J');
      assert.equal(shortcutList(getMessages('fr')).find((r) => r.id === 'duplicate').keys, 'Cmd+J');
      setSetting('shortcuts', {});
      assert.equal(keysOf('duplicate'), 'Cmd+D');
      for (const damaged of ['nonsense', '[]', '{"duplicate":5}', '{"duplicate":"<b> x"}']) {
        stored.set('birt-studio-shortcuts', damaged);
        assert.equal(keysOf('duplicate'), 'Cmd+D', damaged);
      }
      assert.ok(getSetting('shortcuts'));
    } finally {
      delete globalThis.localStorage;
    }
  });
  test('every action has a name in both languages', () => {
    for (const lang of ['fr', 'en']) for (const row of shortcutList(getMessages(lang))) assert.ok(row.label, `${lang} ${row.id}`);
    assert.equal(shortcutList(getMessages('fr')).length, Object.keys(DEFAULT_KEYS).length + 3);
  });
});
