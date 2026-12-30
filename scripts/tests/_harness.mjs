import { spawn } from 'node:child_process';
import fs, { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Before the import below reads it: the tests never touch the settings and the keys of the user
process.env.BIRT_STUDIO_HOME ||= mkdtempSync(path.join(os.tmpdir(), 'birt-studio-home-'));
const HOME = process.env.BIRT_STUDIO_HOME;
process.once('exit', () => HOME.startsWith(os.tmpdir()) && rmSync(HOME, { recursive: true, force: true }));
const { createLink, readDaemonKey } = await import('../../server/studio-home.mjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..', '..');

const CLASSIC_MODELS_SAMPLE = process.env.BIRT_TEST_SAMPLE ||
  path.join(ROOT_DIR, 'scripts/tests/fixtures/sample-report.rptdesign');

/** A copy of the sample: a test that saves never changes the fixture. */
export const CLASSIC_MODELS_REPORT = copyOfSample(CLASSIC_MODELS_SAMPLE);

function copyOfSample(sample) {
  if (!fs.existsSync(sample)) return sample;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'birt-sample-'));
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  const copy = path.join(dir, path.basename(sample));
  fs.copyFileSync(sample, copy);
  return copy;
}

export const AXELOR_INVOICE_REPORT =
  process.env.BIRT_TEST_AXELOR_INVOICE || '/Users/Janvier/Work/80-89-reference/81-third-party-repos/81.03-axelor-open-suite/modules/axelor-open-suite/axelor-account/src/main/resources/reports/Invoice.rptdesign';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => {
      srv.close(() => resolve(true));
    });
    srv.listen(port, '127.0.0.1');
  });
}

/** Held until `release`, or the end of the process: only one test file at a time gets this port. */
function holdPort(port) {
  return new Promise((resolve) => {
    const lock = net.createServer();
    lock.unref();
    lock.once('error', () => resolve(null));
    lock.listen(port + 20000, '127.0.0.1', () => resolve(() => lock.close()));
  });
}

/** The daemon and the bridge take seconds to listen: until then, the port looks free to the other test files. */
export async function reservePort(preferredPort) {
  let candidate = preferredPort;
  for (let i = 0; i < 40; i++) {
    const release = await holdPort(candidate);
    if (release && (await isPortAvailable(candidate))) return { port: candidate, release };
    release?.();
    candidate += 2;
  }
  throw new Error(`Could not find a free port starting near ${preferredPort}`);
}

function killProcessGroup(child, signal) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // Already exited
    }
  }
}

function waitForExit(child, timeoutMs) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.removeListener('exit', onExit);
      resolve();
    }, timeoutMs);
    const onExit = () => {
      clearTimeout(timer);
      resolve();
    };
    child.once('exit', onExit);
  });
}

function makeFetcher(baseUrl, auth = () => ({})) {
  return function scopedFetch(reqPath, opts = {}) {
    const url = reqPath.startsWith('http://') || reqPath.startsWith('https://')
      ? reqPath
      : `${baseUrl}${reqPath.startsWith('/') ? reqPath : `/${reqPath}`}`;
    const { json, headers, body, ...rest } = opts;
    const mergedHeaders = { ...auth(), ...(headers || {}) };
    let finalBody = body;
    if (json !== undefined) {
      mergedHeaders['Content-Type'] = mergedHeaders['Content-Type'] || 'application/json';
      finalBody = JSON.stringify(json);
    }
    return fetch(url, {
      ...rest,
      headers: Object.keys(mergedHeaders).length ? mergedHeaders : undefined,
      body: finalBody,
    });
  };
}

export function walkNodes(nodes, visitor) {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const stop = visitor(node);
    if (stop === true) return true;
    if (Array.isArray(node.slots)) {
      for (const slot of node.slots) {
        if (walkNodes(slot.children, visitor) === true) return true;
      }
    }
  }
  return false;
}

export function findNode(nodes, predicate) {
  let found = null;
  walkNodes(nodes, (n) => {
    if (predicate(n)) {
      found = n;
      return true;
    }
    return false;
  });
  return found;
}

export function findAllNodes(nodes, predicate) {
  const results = [];
  walkNodes(nodes, (n) => {
    if (predicate(n)) results.push(n);
    return false;
  });
  return results;
}

export function findSlot(node, slotName) {
  if (!node || !Array.isArray(node.slots)) return null;
  const target = String(slotName).toLowerCase();
  return node.slots.find((s) => String(s.name || '').toLowerCase() === target) || null;
}

/**
 * Stand-ins for the Claude and OpenCode programs, for a computer that has neither: call before startTestStack.
 * They only say a version, so OpenCode lists no model.
 */
export function useStandInAgents() {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'birt-agents-'));
  for (const name of ['claude', 'opencode']) {
    const file = path.join(folder, name);
    writeFileSync(file, '#!/bin/sh\n[ "$1" = --version ] && echo 1.0.0\nexit 0\n', { mode: 0o755 });
    process.env[`BIRT_CLI_${name.toUpperCase()}`] = file;
  }
}

export async function startTestStack(options = {}) {
  const requestedDaemonPort = options.daemonPort ?? 4179;
  const requestedBridgePort = options.bridgePort ?? 4178;
  const timeoutMs = options.timeoutMs ?? 60000;

  const { port: daemonPort, release: releaseDaemonPort } = await reservePort(requestedDaemonPort);
  const { port: bridgePort, release: releaseBridgePort } = await reservePort(requestedBridgePort);

  const daemonUrl = `http://127.0.0.1:${daemonPort}`;
  const bridgeUrl = `http://127.0.0.1:${bridgePort}`;
  const tmpDir = path.join(os.tmpdir(), `birt-studio-test-${daemonPort}-${process.pid}`);

  const daemonLogs = [];
  const bridgeLogs = [];
  const appendLog = (buf, chunk) => {
    buf.push(chunk.toString('utf8'));
    if (buf.length > 40) buf.shift();
  };

  const startDaemon = () => {
    const child = spawn('bash', [path.join(ROOT_DIR, 'scripts', 'start-daemon.sh')], {
      cwd: ROOT_DIR,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        BIRT_DAEMON_PORT: String(daemonPort),
        BIRT_TMPDIR: tmpDir,
      },
    });
    child.stdout.on('data', (c) => appendLog(daemonLogs, c));
    child.stderr.on('data', (c) => appendLog(daemonLogs, c));
    return child;
  };
  let daemonChild = startDaemon();

  const bridgeChild = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'index.mjs')], {
    cwd: ROOT_DIR,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(bridgePort),
      BIRT_BRIDGE_PORT: String(bridgePort),
      BIRT_DAEMON_URL: daemonUrl,
      ...(options.bridgeEnv || {}),
    },
  });
  bridgeChild.stdout.on('data', (c) => appendLog(bridgeLogs, c));
  bridgeChild.stderr.on('data', (c) => appendLog(bridgeLogs, c));

  let stopped = false;
  const cleanupOnProcessExit = () => {
    killProcessGroup(bridgeChild, 'SIGKILL');
    killProcessGroup(daemonChild, 'SIGKILL');
  };
  process.once('exit', cleanupOnProcessExit);

  async function stop() {
    if (stopped) return;
    stopped = true;
    process.removeListener('exit', cleanupOnProcessExit);

    killProcessGroup(bridgeChild, 'SIGTERM');
    killProcessGroup(daemonChild, 'SIGTERM');

    await Promise.all([
      waitForExit(bridgeChild, 3000),
      waitForExit(daemonChild, 3000),
    ]);

    killProcessGroup(bridgeChild, 'SIGKILL');
    killProcessGroup(daemonChild, 'SIGKILL');

    await Promise.all([
      waitForExit(bridgeChild, 1000),
      waitForExit(daemonChild, 1000),
    ]);

    releaseDaemonPort();
    releaseBridgePort();

    try {
      rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors
    }
  }

  // What the bridge and the page of the user hold
  let cookie = '';
  let pageKey = '';
  const daemonAuth = () => ({ 'X-Birt-Key': readDaemonKey(daemonPort) });
  const bridgeAuth = () => ({ Cookie: cookie, 'X-Birt-Page': pageKey });
  const daemonFetch = makeFetcher(daemonUrl, daemonAuth);
  const bridgeFetch = makeFetcher(bridgeUrl, bridgeAuth);

  const deadline = Date.now() + timeoutMs;
  let lastError = 'Not yet polled';
  let ready = false;

  while (Date.now() < deadline) {
    if (daemonChild.exitCode !== null) {
      lastError = `Daemon exited early with code ${daemonChild.exitCode}`;
      break;
    }
    if (bridgeChild.exitCode !== null) {
      lastError = `Bridge exited early with code ${bridgeChild.exitCode}`;
      break;
    }
    try {
      const [dRes, bRes] = await Promise.all([
        daemonFetch('/api/health'),
        bridgeFetch('/api/health'),
      ]);
      if (dRes.ok && bRes.ok) {
        const dJson = await dRes.json();
        const bJson = await bRes.json();
        if (dJson.ok === true && bJson.ok === true) {
          ready = true;
          break;
        }
      }
      lastError = `Health statuses: daemon=${dRes.status}, bridge=${bRes.status}`;
    } catch (err) {
      lastError = err.message;
    }
    await sleep(200);
  }

  if (!ready) {
    await stop();
    throw new Error(
      `Test stack failed to become healthy within ${timeoutMs}ms (${lastError}).\n` +
        `--- Daemon logs ---\n${daemonLogs.join('')}\n` +
        `--- Bridge logs ---\n${bridgeLogs.join('')}`,
    );
  }

  const signIn = await fetch(createLink(bridgePort), { redirect: 'manual' });
  cookie = signIn.headers.get('set-cookie').split(';')[0];
  pageKey = signIn.headers.get('location').split('#key=')[1];
  if (options.externalLevel) {
    const res = await bridgeFetch('/api/settings/ai', { method: 'POST', json: { externalLevel: options.externalLevel } });
    if (!res.ok) throw new Error(`Permission not set: ${res.status}`);
  }

  /** The engine alone: the bridge and the pages stay. It starts with no report open */
  async function restartDaemon() {
    killProcessGroup(daemonChild, 'SIGKILL');
    await waitForExit(daemonChild, 3000);
    daemonChild = startDaemon();
    const end = Date.now() + timeoutMs;
    while (!(await daemonFetch('/api/health').then((res) => res.ok, () => false))) {
      if (Date.now() > end) throw new Error(`The engine did not start again.\n${daemonLogs.join('')}`);
      await sleep(200);
    }
  }

  /** Answers every question BIRT Studio asks about an outside agent. Returns the questions, and how to stop. */
  async function answerQuestions(decision) {
    const asked = [];
    const abort = new AbortController();
    const res = await bridgeFetch('/api/events', { signal: abort.signal });
    (async () => {
      let text = '';
      for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
        text += chunk;
        const parts = text.split('\n\n');
        text = parts.pop();
        for (const part of parts) {
          if (!part.startsWith('event: approval\n')) continue;
          const question = JSON.parse(part.slice(part.indexOf('data: ') + 6));
          asked.push(question);
          await bridgeFetch('/api/chat/approve', { method: 'POST', json: { id: question.id, decision } });
        }
      }
    })().catch(() => {});
    return { asked, stop: () => abort.abort() };
  }

  return {
    answerQuestions,
    restartDaemon,
    daemonAuth,
    bridgeAuth,
    daemonUrl,
    bridgeUrl,
    daemonFetch,
    bridgeFetch,
    stop,
  };
}
