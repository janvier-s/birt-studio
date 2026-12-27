import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
// First: it gives the tests a settings folder of their own
import { CLASSIC_MODELS_REPORT, startTestStack } from './_harness.mjs';
import { createTerminal, saysWhenReady, shellEnvironment } from '../../server/terminal.mjs';

const { readAiSettings, readTerminalOn, saveAiSettings, saveTerminalOn } = await import('../../server/studio-home.mjs');

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const gone = async (pid) => {
  for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
  return !alive(pid);
};

describe('Terminal', () => {
  let stack;
  let dir;
  let origin;
  const post = (action, body = {}, headers = {}, base = '/api/terminal/') =>
    fetch(`${stack.bridgeUrl}${base}${action}`, { method: 'POST', headers: { ...stack.bridgeAuth(), 'Content-Type': 'application/json', Origin: origin, ...headers }, body: JSON.stringify(body) });
  const turn = (on, headers) => post('terminal', { on }, headers, '/api/settings/');

  /** Reads what the shells of one page print until `wanted`. Null when the shell attached last has ended or moved */
  async function reader(key) {
    const res = await post('stream');
    assert.equal(res.status, 200);
    const stream = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    let rest = '';
    let pending = null;
    const last = {};
    const first = (await stream.read()).value;
    const page = JSON.parse(first).page;
    const attach = (one) => post('attach', { key: one, page });
    assert.equal((await attach(key)).status, 200);
    return {
      last,
      page,
      attach,
      async until(wanted) {
        const limit = sleep(8000, 'late', { ref: false });
        for (;;) {
          const found = wanted.exec(text);
          if (found) return found;
          if ('exit' in last || 'moved' in last) return null;
          pending ??= stream.read();
          const got = await Promise.race([pending, limit]);
          assert.notEqual(got, 'late', `${wanted} not in ${JSON.stringify(text.slice(-400))}`);
          pending = null;
          const { done, value } = got;
          if (done) return null;
          const lines = (rest + value).split('\n');
          rest = lines.pop();
          for (const line of lines) {
            const message = JSON.parse(line);
            if ('data' in message) text += `${message.data}`.replaceAll('echo-id', message.id);
            else Object.assign(last, message);
          }
        }
      },
    };
  }
  const PID = /pid=(\d+)/;
  async function shell(id = 'one') {
    const { key } = await (await post('open', { id, cols: 90, rows: 20 })).json();
    return { key, out: await reader(key) };
  }

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-term-')));
    copyFileSync(CLASSIC_MODELS_REPORT, path.join(dir, 'copy.rptdesign'));
    stack = await startTestStack({ daemonPort: 4264, bridgePort: 4265, bridgeEnv: { SHELL: '/bin/sh' } });
    origin = new URL(stack.bridgeUrl).origin;
    await stack.daemonFetch('/api/open', { method: 'POST', json: { path: path.join(dir, 'copy.rptdesign') } });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('off by default: no route answers', async () => {
    assert.equal((await (await fetch(`${stack.bridgeUrl}/api/settings/terminal`, { headers: stack.bridgeAuth() })).json()).on, false);
    for (const action of ['open', 'list', 'stream', 'attach', 'detach', 'input', 'resize', 'close']) assert.equal((await post(action)).status, 404, action);
  });

  test('another site, no origin or no session can neither turn it on nor use it', async () => {
    for (const headers of [{ Origin: 'https://evil.example' }, { Origin: 'null' }]) assert.equal((await turn(true, headers)).status, 403);
    const bare = { method: 'POST', headers: { ...stack.bridgeAuth(), 'Content-Type': 'application/json' }, body: '{"on":true}' };
    assert.equal((await fetch(`${stack.bridgeUrl}/api/settings/terminal`, bare)).status, 403);
    assert.equal((await turn(true, { Cookie: '' })).status, 401);
    assert.equal((await turn(true, { 'x-birt-ai-key': 'x' })).status, 401);
    assert.equal((await turn(true)).status, 200);
    assert.equal((await fetch(`${stack.bridgeUrl}/api/terminal/open`, bare)).status, 403);
    assert.equal((await post('open', {}, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await post('open', {}, { Cookie: '' })).status, 401);
    assert.equal((await post('open', {}, { 'x-birt-ai-key': 'x' })).status, 401);
  });

  test('a real shell: folder of the report, size, colours, and no variable of BIRT Studio', async () => {
    const { key, out } = await shell();
    await post('input', { key, data: 'echo "dir=$(pwd -P) size=$(stty size) term=$TERM birt=[$(env | grep -c ^BIRT_)] pid=$$"\r' });
    const [, folder, size, term, birt] = await out.until(/dir=(\/\S+) size=(\d+ \d+) term=(\S+) birt=\[(\d+)\] pid=\d+/);
    assert.deepEqual([folder, size, term, birt], [dir, '20 90', 'xterm-256color', '0']);
    await post('resize', { key, cols: 70, rows: 11 });
    await post('input', { key, data: 'echo "now=$(stty size)"\r' });
    assert.equal((await out.until(/now=(\d+ \d+)/))[1], '11 70');
    // An interactive program gets each letter, and Ctrl+C
    await post('input', { key, data: 'cat\r' });
    await post('input', { key, data: 'é€\r' });
    assert.ok(await out.until(/é€\r\né€/));
    await post('input', { key, data: '\x03' });
  });

  test('a wrong key is refused', async () => {
    const { key } = await (await post('open', { id: 'one' })).json();
    for (const bad of [undefined, '', 'x', `${key.slice(0, -1)}${key.endsWith('0') ? '1' : '0'}`]) {
      for (const action of ['attach', 'detach', 'input', 'resize', 'close']) assert.equal((await post(action, { key: bad, data: 'x' })).status, 403);
    }
  });

  test('a page that comes back finds the same shell and its text; closed, the next one is new', async () => {
    const first = await shell();
    await post('input', { key: first.key, data: 'echo pid=$$\r' });
    const [, pid] = await first.out.until(PID);
    const again = await shell();
    assert.equal(again.key, first.key);
    assert.equal((await again.out.until(PID))[1], pid);
    assert.equal(await first.out.until(/never/), null);
    assert.equal(first.out.last.moved, true);
    assert.equal((await post('close', { key: again.key })).status, 200);
    assert.ok(await gone(Number(pid)));
    assert.equal(await again.out.until(/never/), null);
    assert.equal(again.out.last.exit, null);
    assert.notEqual((await shell()).key, first.key);
  });

  test('several shells side by side, each with its own key, eight at most', async () => {
    const list = async () => (await (await post('list')).json()).ids;
    const one = await shell('one');
    const two = await shell('two');
    assert.notEqual(one.key, two.key);
    await post('input', { key: one.key, data: 'A=first; echo "is=$A."\r' });
    await post('input', { key: two.key, data: 'echo "is=$A."\r' });
    assert.ok(await one.out.until(/is=first\./));
    assert.ok(await two.out.until(/is=\./));
    // Two requests at once for a new name: one shell
    const keys = await Promise.all([1, 2].map(async () => (await (await post('open', { id: 'three' })).json()).key));
    assert.equal(keys[0], keys[1]);
    for (const id of ['', '../x', 'a'.repeat(41), 5]) assert.equal((await post('open', { id })).status, 400);
    for (const id of ['d', 'e', 'f', 'g', 'h']) assert.equal((await post('open', { id })).status, 200);
    assert.equal((await post('open', { id: 'ninth' })).status, 409);
    assert.deepEqual(await list(), ['one', 'two', 'three', 'd', 'e', 'f', 'g', 'h']);
    // One that ends by itself makes room
    await post('input', { key: two.key, data: 'exit 3\r' });
    assert.equal(await two.out.until(/never/), null);
    assert.equal(two.out.last.exit, 3);
    assert.equal((await list()).length, 7);
  });

  test('all the terminals of a page share one connection: a browser only allows six', async () => {
    const [a, b] = await Promise.all(['one', 'three'].map(async (id) => (await (await post('open', { id })).json()).key));
    const out = await reader(a);
    assert.equal((await out.attach(b)).status, 200);
    await post('input', { key: a, data: 'echo "from=echo""-id"\r' });
    await post('input', { key: b, data: 'echo "from=echo""-id"\r' });
    // The reader puts the id of the message in place of "echo-id"
    await out.until(/from=one[^]*from=three|from=three[^]*from=one/);
    // One that is closed says so, and the other goes on
    await post('close', { key: b });
    await post('input', { key: a, data: 'echo still=$((40+2))\r' });
    assert.equal(await out.until(/never/), null);
    assert.deepEqual([out.last.id, out.last.exit], ['three', null]);
    delete out.last.exit;
    assert.ok(await out.until(/still=42/));
  });

  test('a shell only goes to a page that is open', async () => {
    const { key } = await (await post('open', { id: 'one' })).json();
    for (const page of [undefined, '', 'x']) assert.equal((await post('attach', { key, page })).status, 403);
  });

  test('turned off, the shell ends; a stopped server leaves none behind', async () => {
    const pidOf = async () => {
      const { key, out } = await shell();
      await post('input', { key, data: 'echo pid=$$\r' });
      return Number((await out.until(PID))[1]);
    };
    const first = await pidOf();
    assert.equal((await turn(false)).status, 200);
    assert.ok(await gone(first));
    assert.equal((await post('open')).status, 404);
    await turn(true);
    const second = await pidOf();
    await stack.stop();
    stack = null;
    assert.ok(await gone(second));
  });

  test('the AI settings and the terminal keep each other', () => {
    const file = path.join(dir, 'settings.json');
    assert.equal(readTerminalOn(file), false);
    saveAiSettings({ reportLevel: 'read' }, file);
    saveTerminalOn(true, file);
    assert.equal(readAiSettings(file).reportLevel, 'read');
    saveAiSettings({ reportLevel: 'ask' }, file);
    assert.equal(readTerminalOn(file), true);
    saveTerminalOn('yes', file);
    assert.equal(readTerminalOn(file), false);
  });

  test('zsh and fish say when they wait for a command; the old bash of the Mac does not', () => {
    for (const shell of ['/bin/zsh', '/opt/homebrew/bin/fish']) assert.equal(saysWhenReady(shell), true, shell);
    for (const shell of ['/bin/bash', '/bin/sh', '/opt/not-zsh/nu']) assert.equal(saysWhenReady(shell), false, shell);
  });

  test('turned off, then on: a page that has ended takes no shell', async () => {
    const written = [];
    const page = { writeHead() {}, on() {}, write: (line) => written.push(JSON.parse(line)), end() { page.ended = true; } };
    // It leaves at once: the server never has to force a process out
    const spawn = () => {
      let exit;
      return { onData() {}, onExit: (done) => { exit = done; }, kill: () => exit({ exitCode: 0 }), resume() {} };
    };
    const terminal = createTerminal({ isOn: () => true, folder: async () => null, load: () => ({ spawn }) });
    const ask = (action, body = {}) => terminal.handle(action, { origin: 'x', body, res: page });
    await ask('stream');
    terminal.stop();
    const { key } = await ask('open', { id: 'a' });
    await assert.rejects(ask('attach', { key, page: written[0].page }), { status: 403 });
    terminal.stop();
  });

  test('without its package, the app says so and goes on', async () => {
    const terminal = createTerminal({ isOn: () => true, folder: async () => null, load: () => null });
    await assert.rejects(terminal.handle('open', { origin: 'x', body: { id: 'a' } }), { status: 501 });
    assert.deepEqual(Object.keys(shellEnvironment({ BIRT_X: '1', A: '2' })).includes('BIRT_X'), false);
  });
});
