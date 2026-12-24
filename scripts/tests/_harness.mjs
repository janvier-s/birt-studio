import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..', '..');

export const CLASSIC_MODELS_REPORT =
  '/Users/Janvier/Work/50-59-tools/54-eclipse/BIRT Sample Reports/Website Templates/ClassicModelsTopSellingProducts.rptdesign';

export const AXELOR_INVOICE_REPORT =
  '/Users/Janvier/Work/80-89-reference/81-third-party-repos/81.03-axelor-open-suite/modules/axelor-open-suite/axelor-account/src/main/resources/reports/Invoice.rptdesign';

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

async function resolveFreePort(preferredPort, exclude = new Set()) {
  let candidate = preferredPort;
  for (let i = 0; i < 40; i++) {
    if (!exclude.has(candidate) && (await isPortAvailable(candidate))) {
      return candidate;
    }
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

function makeFetcher(baseUrl) {
  return function scopedFetch(reqPath, opts = {}) {
    const url = reqPath.startsWith('http://') || reqPath.startsWith('https://')
      ? reqPath
      : `${baseUrl}${reqPath.startsWith('/') ? reqPath : `/${reqPath}`}`;
    const { json, headers, body, ...rest } = opts;
    const mergedHeaders = { ...(headers || {}) };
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

export async function startTestStack(options = {}) {
  const requestedDaemonPort = options.daemonPort ?? 4179;
  const requestedBridgePort = options.bridgePort ?? 4178;
  const timeoutMs = options.timeoutMs ?? 15000;

  const used = new Set();
  const daemonPort = await resolveFreePort(requestedDaemonPort, used);
  used.add(daemonPort);
  const bridgePort = await resolveFreePort(requestedBridgePort, used);

  const daemonUrl = `http://127.0.0.1:${daemonPort}`;
  const bridgeUrl = `http://127.0.0.1:${bridgePort}`;
  const tmpDir = path.join(os.tmpdir(), `birt-studio-test-${daemonPort}-${process.pid}`);

  const daemonLogs = [];
  const bridgeLogs = [];
  const appendLog = (buf, chunk) => {
    buf.push(chunk.toString('utf8'));
    if (buf.length > 40) buf.shift();
  };

  const daemonChild = spawn('bash', [path.join(ROOT_DIR, 'scripts', 'start-daemon.sh')], {
    cwd: ROOT_DIR,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      BIRT_DAEMON_PORT: String(daemonPort),
      BIRT_TMPDIR: tmpDir,
    },
  });
  daemonChild.stdout.on('data', (c) => appendLog(daemonLogs, c));
  daemonChild.stderr.on('data', (c) => appendLog(daemonLogs, c));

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

    try {
      rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors
    }
  }

  const daemonFetch = makeFetcher(daemonUrl);
  const bridgeFetch = makeFetcher(bridgeUrl);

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

  return {
    daemonUrl,
    bridgeUrl,
    daemonFetch,
    bridgeFetch,
    stop,
  };
}
