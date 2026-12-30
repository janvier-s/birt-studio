// server/launch.mjs: the program behind the desktop app. It starts Java and the server together, says one line of JSON,
// and must leave nothing running, however it ends. It opens no browser: the window that starts it does.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import { ROOT_DIR } from './_harness.mjs';

const USUAL_PORT = 41713; // The one launch.mjs asks for first
const ENGINE = process.env.BIRT_ENGINE || '/Users/Janvier/Work/50-59-tools/54-eclipse/.tools/birt-runtime-4.26.0/ReportEngine';
const PLUGINS = '/Applications/Eclipse Java.app/Contents/Eclipse/plugins';
const CLIS = ['CLAUDE', 'CODEX', 'ANTIGRAVITY', 'MISTRAL', 'COPILOT', 'OPENCODE', 'KILOCODE', 'FREEBUFF'];

const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-launch-')));
const runtime = path.join(dir, 'runtime');
const apps = new Set();

/** The folder that scripts/package-runtime.mjs makes, out of links to what this computer already has */
before(() => {
  let build = process.env.BIRT_DAEMON_BUILD || path.join(ROOT_DIR, 'daemon', 'build');
  if (!existsSync(path.join(build, 'birtstudio'))) {
    build = path.join(dir, 'daemon-build');
    execFileSync('bash', [path.join(ROOT_DIR, 'scripts', 'build-daemon.sh')], { env: { ...process.env, BIRT_DAEMON_BUILD: build }, stdio: 'pipe' });
  }
  const jre = process.env.BIRT_JAVA ? path.dirname(path.dirname(process.env.BIRT_JAVA)) : readdirSync(PLUGINS).filter((name) => name.includes('justj')).map((name) => path.join(PLUGINS, name, 'jre')).find((home) => existsSync(path.join(home, 'bin', 'java')));
  assert.ok(jre, 'The Java of Eclipse is needed');
  mkdirSync(path.join(runtime, 'birt'), { recursive: true });
  symlinkSync(jre, path.join(runtime, 'java'));
  symlinkSync(build, path.join(runtime, 'daemon'));
  symlinkSync(path.join(ENGINE, 'lib'), path.join(runtime, 'birt', 'lib'));
});

afterEach(async () => {
  for (const app of apps) await app.destroy();
});
after(() => rmSync(dir, { recursive: true, force: true }));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function until(what, check, ms = 30_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const found = await check();
    if (found) return found;
    await sleep(50);
  }
  throw new Error(`Not in time: ${what}`);
}

/** Every program started by this one, and by those */
function descendants(root) {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,comm='], { encoding: 'utf8' }).trim().split('\n').map((line) => {
    const [, pid, ppid, comm] = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    return { pid: Number(pid), ppid: Number(ppid), comm };
  });
  const found = [];
  for (let parents = [root]; parents.length;) {
    const children = rows.filter((row) => parents.includes(row.ppid));
    found.push(...children);
    parents = children.map((row) => row.pid);
  }
  return found;
}

function launch(env = {}) {
  const own = mkdtempSync(path.join(dir, 'app-'));
  const temp = path.join(own, 'tmp');
  mkdirSync(temp);
  const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'launch.mjs')], {
    cwd: own,
    detached: true, // A group of its own, so that a failed test can stop all of it
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PATH: '/usr/bin:/bin',
      TMPDIR: temp,
      BIRT_RUNTIME: runtime,
      BIRT_STUDIO_HOME: path.join(own, 'home'),
      BIRT_WORKSPACE_DIR: own,
      BIRT_WEB_DIST: own,
      BIRT_AGENT_FOLDERS: '',
      ...Object.fromEntries(CLIS.map((name) => [`BIRT_CLI_${name}`, '/usr/bin/false'])),
      ...env,
    },
  });
  let out = '';
  let log = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  child.stdin.on('error', () => {});
  const ended = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));
  const app = {
    child,
    temp,
    log: () => log,
    lines: () => out.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)),
    /** The first line, which the window waits for */
    said: () => until(`the first line. ${log}`, () => out.includes('\n') && JSON.parse(out.slice(0, out.indexOf('\n')))),
    async ended() {
      let timer;
      const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`Still running. ${log}`)), 10_000)));
      return Promise.race([ended, late]).finally(() => clearTimeout(timer));
    },
    java: () => until('Java', () => descendants(child.pid).find((row) => /(^|\/)java$/.test(row.comm))),
    async destroy() {
      apps.delete(app);
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        // All of it has ended
      }
      await ended;
    },
  };
  apps.add(app);
  return app;
}

/** Ready as the window sees it: a link, then a health check that goes through the server to Java */
async function ready(app) {
  const { url, error } = await app.said();
  assert.equal(error, undefined);
  const { origin, port, pathname, searchParams } = new URL(url);
  assert.equal(pathname, '/api/session');
  assert.match(searchParams.get('k'), /^[0-9a-f]{64}$/);
  const health = await until('BIRT', async () => {
    const res = await fetch(`${origin}/api/health`).catch(() => null);
    return res?.ok && res.json();
  });
  assert.equal(health.ok, true);
  return { origin, port: Number(port), java: await app.java() };
}

/**
 * A clean end: 0, or the signal itself. server/index.mjs cleans up, then sends the signal again without its own handler,
 * so the system says "ended by SIGTERM" (143 in a shell). A crash is another code, a forced stop is SIGKILL.
 */
function assertCleanEnd({ code, signal }, asked) {
  assert.ok(code === 0 || signal === asked, `ended with code ${code}, signal ${signal}`);
}

async function assertNothingLeft(programs) {
  assert.ok(programs.some((row) => /(^|\/)java$/.test(row.comm)), 'Java was running');
  await until(`the end of ${programs.map((row) => row.comm).join(', ')}`, () => programs.every((row) => !alive(row.pid)), 5000);
}

const workspaces = (app) => readdirSync(app.temp).filter((name) => name.startsWith('birt-studio-app-'));

test('starts Java and the server on two free ports, then SIGTERM ends both', async () => {
  const app = launch();
  const { origin, port, java } = await ready(app);

  const javaPort = Number(/-Dbirt\.daemon\.port=(\d+)/.exec(execFileSync('ps', ['-ww', '-o', 'command=', '-p', String(java.pid)], { encoding: 'utf8' }))[1]);
  assert.notEqual(javaPort, port);
  for (const usual of [4170, 4171]) assert.ok(port !== usual && javaPort !== usual, 'not the ports of the browser version');
  assert.equal((await fetch(`http://127.0.0.1:${javaPort}/api/health`)).status, 200);
  assert.equal(app.lines().length, 1, 'one line only: the journal goes elsewhere');

  const programs = descendants(app.child.pid);
  assert.equal(workspaces(app).length, 1);
  app.child.kill('SIGTERM');
  assertCleanEnd(await app.ended(), 'SIGTERM');
  await assertNothingLeft(programs);
  assert.deepEqual(workspaces(app), []);
  await assert.rejects(fetch(`${origin}/api/health`));
  await assert.rejects(fetch(`http://127.0.0.1:${javaPort}/api/health`));
});

test('another port when the usual one is taken, and the program on it keeps it', async () => {
  const taken = createServer((socket) => socket.destroy());
  // Taken by us, or already by the app of the user: both are the case to test
  await new Promise((resolve, reject) => {
    taken.once('listening', resolve).once('error', (err) => (err.code === 'EADDRINUSE' ? resolve() : reject(err)));
    taken.listen(USUAL_PORT, '127.0.0.1');
  });
  const ours = taken.listening;
  try {
    const app = launch();
    const { port } = await ready(app);
    assert.notEqual(port, USUAL_PORT);
    assert.equal(taken.listening, ours);
    const programs = descendants(app.child.pid);
    app.child.kill('SIGTERM');
    assertCleanEnd(await app.ended(), 'SIGTERM');
    await assertNothingLeft(programs);
  } finally {
    if (ours) await new Promise((resolve) => taken.close(resolve));
  }
});

test('SIGINT ends both', async () => {
  const app = launch();
  await ready(app);
  const programs = descendants(app.child.pid);
  assert.equal(workspaces(app).length, 1);
  app.child.kill('SIGINT');
  assertCleanEnd(await app.ended(), 'SIGINT');
  await assertNothingLeft(programs);
  assert.deepEqual(workspaces(app), []);
});

test('the window that goes away closes the pipe: everything ends, its temporary folder too', async () => {
  const app = launch();
  await ready(app);
  const programs = descendants(app.child.pid);
  app.child.stdin.end();
  assertCleanEnd(await app.ended(), 'SIGTERM');
  await assertNothingLeft(programs);
  assert.deepEqual(workspaces(app), []);
});

test('launch.mjs killed at once: Java ends by itself', async () => {
  const app = launch();
  const { java } = await ready(app);
  app.child.kill('SIGKILL');
  assert.equal((await app.ended()).signal, 'SIGKILL');
  await until('the end of Java', () => !alive(java.pid), 5000);
});

test('without Java: one line with the reason, and 1', async () => {
  const app = launch({ BIRT_RUNTIME: path.join(dir, 'nothing') });
  assert.match((await app.said()).error, /Java is missing/);
  assert.deepEqual(await app.ended(), { code: 1, signal: null });
  assert.deepEqual(descendants(app.child.pid), []);
});
