import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { atPrompt, keysOf, typeable } from '../../web/src/lib/terminal-command.ts';
import { TERMINAL_EXAMPLES } from '../../web/src/lib/terminal-examples.ts';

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

test('the shell waits for a command once its line editor is on, not at its first output', () => {
  assert.equal(atPrompt('Last login: today\r\n'), false);
  assert.equal(atPrompt('me@mac % \x1b[?2004h'), true);
  assert.equal(atPrompt('\x1b[?2004l\r\n'), false);
});

test('each example can be typed as it is, and changes nothing', () => {
  assert.deepEqual(TERMINAL_EXAMPLES, [
    { id: 'list', command: 'find . -name "*.rptdesign"' },
    { id: 'search', command: 'grep -rl "sale_order" --include="*.rptdesign" .' },
    { id: 'status', command: 'git status --short' },
    { id: 'history', command: 'git --no-pager log --oneline -20' },
  ]);
  for (const { command } of TERMINAL_EXAMPLES) assert.equal(typeable('bash', command, false), command);
});

describe('Text of the terminal, before it reaches the chat', () => {
  let stack;
  before(async () => { stack = await startTestStack({ daemonPort: 4791, bridgePort: 4790 }); });
  after(() => stack?.stop());
  const mask = (text) => fetch(`${stack.bridgeUrl}/api/chat/mask`, {
    method: 'POST', headers: { ...stack.bridgeAuth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
  });

  test('its passwords are masked, the rest stays', async () => {
    const { text } = await (await mask('db.password=hunter2\nhost=a')).json();
    assert.doesNotMatch(text, /hunter2/);
    assert.match(text, /host=a/);
  });
  test('a password on the cut line of a long selection is masked too', async () => {
    const { text } = await (await mask(`${'x'.repeat(5990)}\npassword=hunter2hunter2`)).json();
    assert.doesNotMatch(text, /hunter/);
  });
  test('what is not text is refused', async () => {
    assert.equal((await mask(5)).status, 400);
  });
});
