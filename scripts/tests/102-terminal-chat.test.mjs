import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keysOf, typeable } from '../../web/src/lib/terminal-command.ts';

test('only a one-line shell command can be typed', () => {
  assert.equal(typeable('bash', ' ls -la \n', false), 'ls -la');
  for (const lang of ['sh', 'zsh', 'shell']) assert.equal(typeable(lang, 'ls', false), 'ls');
  for (const bad of ['', 'cd x\nls', 'ls\rrm x', 'ls \\', 'ls\u001b[A', 'ls \u202Ex', 'a\tb']) assert.equal(typeable('bash', bad, false), null);
  assert.equal(typeable('sql', 'SELECT 1', false), null);
  assert.equal(typeable('bash', 'ls', true), null);
});

test('Enter is only sent for a sign-in or an installation', () => {
  assert.equal(keysOf({ command: 'ls', enter: false }), 'ls');
  assert.equal(keysOf({ command: 'claude auth login', enter: true }), 'claude auth login\r');
});
