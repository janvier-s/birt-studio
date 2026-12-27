import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { COMMANDS, matchCommands, parseCommand } from '../../web/src/lib/slash-commands.ts';
import { shouldAutoApply } from '../../web/src/lib/auto-apply.ts';

describe('Chat commands', () => {
  const ids = (list) => list.map((c) => c.id);

  test('a known command is recognised in both languages, anything else is a normal message', () => {
    assert.deepEqual(parseCommand('/nouveau'), { id: 'new', rest: '' });
    for (const text of ['/idées', '/idees', '/ideas']) assert.deepEqual(parseCommand(text), { id: 'ideas', rest: '' });
    assert.equal(parseCommand('/ideas', 'app'), null);
    assert.deepEqual(parseCommand('  /CLEAR \n'), { id: 'clear', rest: '' });
    assert.deepEqual(parseCommand('/vérifier'), { id: 'check', rest: '' });
    assert.deepEqual(parseCommand('/total par client\net par mois'), { id: 'total', rest: 'par client\net par mois' });
    for (const text of ['clear', '/clearx', '/clear the table', 'type /clear', '/', '/unknown']) {
      assert.equal(parseCommand(text), null, text);
    }
  });

  test('the list filters while the name is typed', () => {
    assert.deepEqual(ids(matchCommands('/', 'fr')), ids(COMMANDS));
    assert.deepEqual(ids(matchCommands('/re', 'fr')), ['rename']);
    assert.deepEqual(ids(matchCommands('/é', 'fr')), ['explain', 'clear']);
    assert.deepEqual(ids(matchCommands('/cl', 'en')), ['clear']);
    for (const text of ['', 'a /cl', '/x', '/clear ', '/clear\n']) assert.deepEqual(matchCommands(text, 'fr'), [], text);
  });

  test('Help mode offers no change, Developer mode nothing about the report', () => {
    assert.equal(parseCommand('/renommer', 'help'), null);
    assert.equal(parseCommand('/expliquer', 'help').id, 'explain');
    assert.ok(matchCommands('/', 'fr', 'app').every((c) => c.group === 'chat'));
  });

  test('names are unique in each language', () => {
    for (const lang of ['fr', 'en']) assert.equal(new Set(COMMANDS.map((c) => c[lang])).size, COMMANDS.length);
  });
});

describe('Auto-apply of typed XML', () => {
  const ready = { enabled: true, dirty: true, wellFormed: true, applying: false, text: '<a/>', failed: null };

  test('applies well formed typed text', () => assert.equal(shouldAutoApply(ready), true));

  test('waits or gives up otherwise', () => {
    for (const change of [{ enabled: false }, { dirty: false }, { wellFormed: false }, { applying: true }, { failed: '<a/>' }]) {
      assert.equal(shouldAutoApply({ ...ready, ...change }), false, JSON.stringify(change));
    }
  });
});
