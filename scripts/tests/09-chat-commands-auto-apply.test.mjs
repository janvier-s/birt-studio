import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { CHAT_COMMANDS, matchCommands, parseCommand } from '../../web/src/lib/slash-commands.ts';
import { shouldAutoApply } from '../../web/src/lib/auto-apply.ts';

describe('Chat commands', () => {
  test('a known command is recognised, anything else is a normal message', () => {
    assert.equal(parseCommand('/clear'), 'clear');
    assert.equal(parseCommand('  /CLEAR \n'), 'clear');
    for (const text of ['clear', '/clearx', '/clear the table', 'type /clear', '/', '/unknown']) {
      assert.equal(parseCommand(text), null, text);
    }
  });

  test('the list filters while the name is typed', () => {
    assert.deepEqual(matchCommands('/'), [...CHAT_COMMANDS]);
    assert.deepEqual(matchCommands('/cl'), ['clear']);
    for (const text of ['', 'a /cl', '/x', '/clear ', '/clear\n']) assert.deepEqual(matchCommands(text), [], text);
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
