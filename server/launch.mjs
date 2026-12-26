// Starts BIRT Studio as an app, on any system: the Java service, then this server.
// The window that starts it reads one line: {"url": "..."} or {"error": "..."}. When the window ends, even by a crash,
// the pipe of its messages closes: this program ends too, and Java after it.
//   node server/launch.mjs            what is next to it, made by scripts/package-runtime.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUNTIME = process.env.BIRT_RUNTIME || path.join(ROOT, 'runtime');
const WINDOWS = process.platform === 'win32';
const START_MS = 90_000;
const say = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

/** The browser keeps the layout and the chats of an address, port included: the same one each time, unless it is taken */
const USUAL_PORT = 41713;
const hold = (port) => new Promise((resolve) => {
  const server = createServer().once('error', () => resolve(null)).listen(port, '127.0.0.1', () => resolve(server));
});
async function choosePorts() {
  // Both held at once, so that they differ
  const held = [(await hold(USUAL_PORT)) ?? (await hold(0)), await hold(0)];
  return Promise.all(held.map((server) => new Promise((resolve) => {
    const { port } = server.address();
    server.close(() => resolve(port));
  })));
}

const temp = mkdtempSync(path.join(os.tmpdir(), 'birt-studio-app-'));
let java;
let ending = false;
function end(code) {
  if (ending) return;
  ending = true;
  java?.kill();
  // The server cleans up on this signal
  if (process.listenerCount('SIGTERM')) process.emit('SIGTERM');
  setTimeout(() => process.exit(code), 500);
}
process.on('exit', () => {
  java?.kill();
  try {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Windows keeps a file that Java has not let go of yet: its own cleaning takes it
  }
});
function fail(error) {
  say({ error });
  end(1);
}

function startJava(port) {
  const bin = path.join(RUNTIME, 'java', 'bin', WINDOWS ? 'java.exe' : 'java');
  if (!existsSync(bin)) throw new Error(`Java is missing: ${bin}`);
  const data = path.join(temp, 'workspace_dtp');
  mkdirSync(data);
  const classes = [path.join(RUNTIME, 'daemon'), path.join(ROOT, 'drivers', '*'), path.join(RUNTIME, 'birt', 'lib', '*')].join(path.delimiter);
  java = spawn(bin, [
    '-Djava.awt.headless=true',
    `-Djava.io.tmpdir=${temp}`,
    `-Dderby.stream.error.file=${path.join(temp, 'derby.log')}`,
    `-Dorg.eclipse.datatools_workspacepath=${data}`,
    `-Dbirt.daemon.port=${port}`,
    `-Dbirt.drivers.dir=${path.join(ROOT, 'drivers')}`,
    '-Dbirt.end.with.parent=true',
    '-cp', classes, 'birtstudio.BirtDaemon',
  ], { cwd: temp, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let last = '';
  for (const out of [java.stdout, java.stderr]) out.setEncoding('utf8').on('data', (text) => { last = (last + text).slice(-1500); process.stderr.write(text); });
  java.on('error', (err) => fail(`Java: ${err.message}`));
  java.on('exit', (code) => { if (!ending) fail(`Java stopped (${code}). ${last.trim()}`); });
}

async function answers(url) {
  const until = Date.now() + START_MS;
  while (Date.now() < until && !ending) {
    if (await fetch(url).then((res) => res.ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (!ending) throw new Error(`No answer from ${url}`);
}

process.stdin.on('end', () => end(0)).on('error', () => end(0)).resume();
try {
  const [port, javaPort] = await choosePorts();
  // The messages of the server go to the journal of the window, not among the lines it reads
  console.log = console.info = console.error;
  Object.assign(process.env, { BIRT_BRIDGE_PORT: String(port), BIRT_DAEMON_PORT: String(javaPort), BIRT_DAEMON_URL: `http://127.0.0.1:${javaPort}`, BIRT_STUDIO_APP: '1' });
  startJava(javaPort);
  await answers(`http://127.0.0.1:${javaPort}/api/health`);
  await import('./index.mjs');
  await answers(`http://127.0.0.1:${port}/api/health`);
  const { createLink } = await import('./studio-home.mjs');
  if (!ending) say({ url: createLink(port) });
} catch (err) {
  fail(err.message);
}
