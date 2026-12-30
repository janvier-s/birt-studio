// Starts BIRT Studio as an app, on any system: the Java service and this server, together.
// The window that starts it reads one line: {"url": "..."} or {"error": "..."}. When the window ends, even by a crash,
// the pipe of its messages closes: this program ends too, and Java after it.
//   node server/launch.mjs            what is next to it, made by scripts/package-runtime.mjs
import { createInterface } from 'node:readline';
import { maskText } from './redact.mjs';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitForDaemon } from './daemon-ready.mjs';
import { usualFolders } from './programs.mjs';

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

// Its mode is 0700: of the user only
const temp = mkdtempSync(path.join(os.tmpdir(), 'birt-studio-app-'));
let java;
/** What waits for BIRT waits for this */
let birt;
let ending = false;
function end(code) {
  if (ending) return;
  ending = true;
  const running = java?.pid && java.exitCode === null && java.signalCode === null;
  const gone = running && new Promise((resolve) => java.once('exit', resolve));
  java?.kill();
  // Java writes in the temporary folder until its last moment
  Promise.race([gone, new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => {
    if (running) java.kill('SIGKILL');
    clean();
    // The server cleans up on this signal, then stops this program
    if (process.listenerCount('SIGTERM')) process.emit('SIGTERM');
    setTimeout(() => process.exit(code), 500);
  });
}
process.on('exit', () => {
  java?.kill('SIGKILL');
  clean();
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    java?.kill('SIGKILL');
    clean();
  });
}
function clean() {
  try {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Windows keeps a file that Java has not let go of yet: its own cleaning takes it
  }
}
function fail(error) {
  say({ error });
  end(1);
}

/** Windows computers lose a third of the start to Java improving its code too soon. Later, long PDFs still profit from it */
const JAVA_LATER = ['-XX:Tier4InvocationThreshold=50000', '-XX:Tier4MinInvocationThreshold=6000', '-XX:Tier4CompileThreshold=150000', '-XX:Tier4BackEdgeThreshold=400000'];

/** Java, then BIRT in it. The promise ends when BIRT answers, or fails with the reason */
function startJava(port) {
  const bin = path.join(RUNTIME, 'java', 'bin', WINDOWS ? 'java.exe' : 'java');
  if (!existsSync(bin)) throw new Error(`Java is missing: ${bin}`);
  const data = path.join(temp, 'workspace_dtp');
  mkdirSync(data, { recursive: true });
  const classes = [path.join(RUNTIME, 'daemon'), path.join(ROOT, 'drivers', '*'), path.join(RUNTIME, 'birt', 'lib', '*')].join(path.delimiter);
  const child = spawn(bin, [
    ...(WINDOWS ? JAVA_LATER : []),
    '-Djava.awt.headless=true',
    `-Djava.io.tmpdir=${temp}`,
    `-Dderby.stream.error.file=${path.join(temp, 'derby.log')}`,
    `-Dorg.eclipse.datatools_workspacepath=${data}`,
    `-Dbirt.daemon.port=${port}`,
    `-Dbirt.drivers.dir=${path.join(ROOT, 'drivers')}`,
    '-Dbirt.end.with.parent=true',
    '-cp', classes, 'birtstudio.BirtDaemon',
  ], { cwd: temp, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  java = child;
  let last = '';
  // A single credential can cross stream chunks. Redact before logging or keeping the startup error.
  for (const input of [child.stdout, child.stderr]) {
    createInterface({ input, crlfDelay: Infinity }).on('line', (line) => {
      const text = maskText(line) + '\n';
      last = (last + text).slice(-1500);
      process.stderr.write(text);
    });
  }
  const stopped = new Promise((_, reject) => {
    child.on('error', (err) => reject(new Error(`Java: ${err.message}`)));
    child.on('exit', (code) => reject(new Error(`Java stopped (${code}). ${last.trim()}`)));
  });
  stopped.catch((err) => {
    if (ending) return;
    console.error(`[birt-studio] ${err.message}`);
    if (java === child) birt = stopped;
  });
  const ready = Promise.race([answers(`http://127.0.0.1:${port}/api/health`), stopped]);
  // The page may not have asked anything yet
  ready.catch(() => {});
  return ready;
}

async function answers(url, good = (res) => res.ok) {
  const until = Date.now() + START_MS;
  while (Date.now() < until && !ending) {
    if (await fetch(url).then(good, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  if (!ending) throw new Error(`No answer from ${url}`);
}

process.stdin.on('end', () => end(0)).on('error', () => end(0)).resume();
try {
  const [port, javaPort] = await choosePorts();
  // The messages of the server go to the journal of the window, not among the lines it reads
  console.log = console.info = console.error;
  // An app opened with a double-click is not told where the programs of the user are: some agents look for theirs there
  const known = (process.env.PATH ?? '').split(path.delimiter);
  process.env.PATH = [...known, ...usualFolders().filter((folder) => !known.includes(folder) && existsSync(folder))].filter(Boolean).join(path.delimiter);
  Object.assign(process.env, { BIRT_BRIDGE_PORT: String(port), BIRT_DAEMON_PORT: String(javaPort), BIRT_DAEMON_URL: `http://127.0.0.1:${javaPort}`, BIRT_STUDIO_APP: '1' });
  birt = startJava(javaPort);
  waitForDaemon((retry) => {
    // "Réessayer" in the page, after Java stopped
    if (retry && !ending && (!java.pid || java.exitCode !== null || java.signalCode !== null)) birt = startJava(javaPort);
    return birt;
  });
  await import('./index.mjs');
  // The page shows now, and says that BIRT is starting
  await answers(`http://127.0.0.1:${port}/`, () => true);
  const { createLink } = await import('./studio-home.mjs');
  if (!ending) say({ url: createLink(port) });
  // For the journal: where the time of a slow start goes
  console.error(`[birt-studio] Page after ${Math.round(performance.now())} ms`);
  birt.then(() => console.error(`[birt-studio] BIRT after ${Math.round(performance.now())} ms`), () => {});
} catch (err) {
  fail(err.message);
}
