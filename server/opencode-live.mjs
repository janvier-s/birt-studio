// Runs OpenCode for the chat and prints its answer while it is written.
// `opencode run` alone prints each text once it is finished. So: a private server of OpenCode in this folder, with a
// password of its own, `run` as its client, and the events of the server for the words. If the server does not start,
// `run` works alone as before.
// Usage: node opencode-live.mjs <opencode> run --standalone ...
import { randomBytes } from 'node:crypto';
import { startProgram } from './programs.mjs';

const [bin, ...runArgs] = process.argv.slice(2);
const START_MS = 10000;
const password = randomBytes(24).toString('hex');
const env = { ...process.env, OPENCODE_PASSWORD: password };
const children = [];

function start(args, options) {
  const child = startProgram(bin, args, options);
  children.push(child);
  child.on('error', () => {});
  return child;
}
const ended = (child) => child.exitCode !== null || child.signalCode !== null;

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    for (const child of children) child.kill('SIGTERM');
    const since = Date.now();
    const timer = setInterval(() => {
      const late = Date.now() - since > 2500;
      if (late) for (const child of children) child.kill('SIGKILL');
      if (late || children.every(ended)) {
        clearInterval(timer);
        process.exit(143);
      }
    }, 50);
  });
}

/** The address of a new server, or null */
function serve() {
  // It ends by itself when this program does: its standard input closes
  const child = start(['serve', '--stdio'], { env, stdio: ['pipe', 'pipe', 'ignore'] });
  child.stdin.on('error', () => {});
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), START_MS);
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      out += chunk;
      const url = /"url"\s*:\s*"(http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d+)\/?"/.exec(out)?.[1];
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
    });
    child.on('error', () => resolve(null));
    child.on('close', () => {
      clearTimeout(timer);
      resolve(null);
    });
  }).then((url) => ({ child, url }));
}

let spoken = '';
function say(text) {
  spoken += text;
  process.stdout.write(text);
}

async function follow(events) {
  let rest = '';
  let part = null;
  for await (const chunk of events.body.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const event = JSON.parse(line.slice(5));
      if (event.type !== 'session.text.delta') continue;
      const { sessionID, assistantMessageID, ordinal, delta } = event.data ?? event.properties ?? {};
      const here = `${sessionID} ${assistantMessageID} ${ordinal}`;
      if (part !== null && part !== here) say('\n\n');
      part = here;
      say(delta ?? '');
    }
  }
}

const exitOf = (child) => new Promise((resolve) => {
  child.on('error', (err) => {
    process.stderr.write(err.message);
    resolve(1);
  });
  child.on('close', (code) => resolve(code ?? 1));
});

// A long question comes this way: a command has a maximum length
let question = '';
for await (const chunk of process.stdin.setEncoding('utf8')) question += chunk;
const ask = (args, options, output) => {
  const child = start(args, { ...options, stdio: [question ? 'pipe' : 'ignore', ...output] });
  child.stdin?.on('error', () => {}).end(question);
  return child;
};

const server = await serve();
const headers = { Authorization: `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}` };
const events = server.url && (await fetch(`${server.url}/api/event`, { headers }).catch(() => null));
let code;
if (stopping) {
  code = 143;
} else if (events?.ok) {
  const reading = follow(events).catch(() => {});
  const run = ask(['run', '--server', server.url, ...runArgs.slice(1).filter((arg) => arg !== '--standalone')], { env }, ['pipe', 'inherit']);
  let whole = '';
  run.stdout.setEncoding('utf8').on('data', (text) => { whole += text; });
  code = await exitOf(run);
  // The last words can still be on their way
  await Promise.race([reading, new Promise((resolve) => setTimeout(resolve, 250))]);
  if (!spoken.trim()) say(whole);
} else {
  server.child.kill('SIGTERM');
  code = await exitOf(ask(runArgs, { env: process.env }, ['inherit', 'inherit']));
}
if (!stopping) {
  server.child.kill('SIGTERM');
  // Not before everything is written
  process.stdout.write('', () => process.exit(code));
}
