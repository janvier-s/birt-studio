#!/usr/bin/env node
import http from 'node:http';
import { realpathSync, existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { maskText } from './redact.mjs';
import { questionTime } from './ai-plan.mjs';
import { readNotes, saveNotes } from './annotations.mjs';
import { createTurnChanges } from './turn-changes.mjs';
import { MAX_BODY_BYTES, readBody } from './read-body.mjs';
import { createGate } from './ai-gate.mjs';
import { createFontLibrary } from './font-library.mjs';
import { createTemplates } from './templates.mjs';
import { connectionRoutes, createConnections } from './connections.mjs';
import { folderRoutes } from './folders.mjs';
import { isInside, workspaceFileRoutes } from './report-files.mjs';
import { templateRoutes } from './template-routes.mjs';
import { createTerminal } from './terminal.mjs';
import { createVoice, handleVoice } from './voice.mjs';
import { TOOLS, connectTools, runTool } from './mcp-stdio.mjs';
import { HOME, hashOf, newSecret, pageSessions, readAiSettings, readDaemonKey, readReportFolders, removeOldLinks, useLink, writeExternalKey, readTerminalOn } from './studio-home.mjs';
import { PROVIDERS, discoverCliModels, lookForAgents } from './cli-models.mjs';
import { createVersions } from './versions.mjs';
import { versionRoutes, watchDaemon } from './versions-routes.mjs';
import { watchFile } from './file-watch.mjs';
import { daemonReady } from './daemon-ready.mjs';

import { chatRoutes, shellQuote } from './routes-chat.mjs';
import { handleSettings } from './routes-settings.mjs';
import { proxyDaemon } from './routes-proxy.mjs';
import { recordFeature } from './feature-usage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MCP_SCRIPT = path.join(__dirname, 'mcp-stdio.mjs');
const DIST_DIR = process.env.BIRT_WEB_DIST || path.join(ROOT, 'web', 'dist');
// Repository edited by the Developer mode
const APP_ROOT = process.env.BIRT_APP_ROOT || ROOT;

const PORT = Number(process.env.BIRT_BRIDGE_PORT || 4171);
const DAEMON_URL = process.env.BIRT_DAEMON_URL || 'http://127.0.0.1:4170';
const DAEMON_PORT = new URL(DAEMON_URL).port;

// The daemon answers the bridge only. Its key is read at each request: the daemon may have restarted
const daemonHeaders = () => ({ 'X-Birt-Key': readDaemonKey(DAEMON_PORT) });
const versions = createVersions({ changed: (what) => broadcast('versions', what) });
const daemonFetch = watchDaemon(
  async (url, opts = {}, get = fetch) => {
    const health = url.startsWith('/api/health');
    const ask = async () => {
      await daemonReady(health);
      return get(`${DAEMON_URL}${url}`, { ...opts, headers: { ...daemonHeaders(), ...opts.headers } });
    };
    if (!health) return ask();
    // Java may have stopped an instant ago, before launch.mjs knows: the second time starts it again
    return ask().catch(() => new Promise((resolve) => setTimeout(resolve, 500)).then(ask));
  },
  versions,
  (report, err) => {
    console.warn(`[birt-bridge] Version not saved: ${maskText(err.message)}`);
    broadcast('versions', { report, problem: err.code || 'FAILED' });
  },
);
async function daemonJson(url) {
  const res = await daemonFetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

let selectedElementId = null;
const sseClients = new Set();

lookForAgents();

// Warm up live model discovery on startup
discoverCliModels();

// ---- AI permissions ----

// The app has no source of its own to change: no developer mode in it
const IN_APP = process.env.BIRT_STUDIO_APP === '1';
const ownSettings = (settings) => (IN_APP ? { ...settings, appMode: false, packaged: true } : settings);
let aiSettings = ownSettings(readAiSettings());
const externalKey = newSecret();

connectTools({
  headers: daemonHeaders,
  notify: (reason) => broadcast('report-updated', { reason }),
  selected: () => selectedElementId,
  withConnection: async (url, body) => connections.withConnection(url, body, await openReport(), 'ai'),
});
const gate = createGate({
  tools: TOOLS,
  run: runTool,
  report: () => daemonJson('/api/report'),
  element: (id) => daemonJson(`/api/element/${id}`),
  selected: () => selectedElementId,
  workspace: async () => (await daemonJson('/api/health')).defaultDir,
  settings: () => aiSettings,
  mayWrite: (report) => connections.aiMayWrite(report),
});
const turnChanges = createTurnChanges({
  alone: gate.alone,
  report: () => daemonJson('/api/report'),
  apply: async (report, xml, baseRevision) => {
    const answer = await daemonFetch('/api/xml', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report, xml, baseRevision }) });
    const snapshot = await answer.json();
    if (!answer.ok) throw new Error(snapshot.error || `HTTP ${answer.status}`);
    return snapshot;
  },
});
const fontLibrary = createFontLibrary({
  home: HOME,
  refresh: () => daemonFetch('/api/fonts/refresh', { method: 'POST' }).then((res) => res.ok, () => false),
});
const voice = createVoice(path.join(HOME, 'voice'));
// Agents started outside BIRT Studio: their questions are shown in the page
gate.open({ mode: 'external', emit: (type, data) => broadcast(type, data), waitMs: questionTime('external'), key: externalKey });

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
// The app itself and the Vite dev server
const APP_PORTS = new Set([String(PORT), '4171', '4172']);

// A page can point its own domain at this computer (DNS rebinding): the Host header still names that domain
const isLocalHost = (host) => LOCAL_HOST.test(host || '');

/**
 * Reports can run code and the AI routes start programs, so no other website may reach the API.
 * Programs (curl, MCP) send neither Origin nor Sec-Fetch-Site and are accepted.
 */
function isOwnPage({ origin, 'sec-fetch-site': site }) {
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (origin === undefined) return true;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  // "same-origin" is the browser's word that the page and the address match, whatever port Vite took
  return ['http:', 'https:'].includes(url.protocol) && url.origin === origin && isLocalHost(url.host) && (site === 'same-origin' || APP_PORTS.has(url.port));
}

function broadcast(event, payload) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

/** Eclipse, git or an agent wrote the open report: the pages say so at once */
const fileWatch = watchFile({
  listening: () => sseClients.size > 0,
  read: async () => {
    const answer = await daemonFetch('/api/file-state');
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    return answer.json();
  },
  tell: (state) => broadcast('file-changed', state),
});

function sendJson(res, status, obj) {
  if (typeof obj?.error === 'string') obj = { ...obj, error: maskText(obj.error) };
  const buf = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
  });
  res.end(buf);
}

async function readJson(req, max = MAX_BODY_BYTES) {
  const raw = (await readBody(req, max)).toString('utf8');
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    // SyntaxError can quote private values from the body.
    throw new Error('Invalid JSON');
  }
}
const handleTemplates = templateRoutes({ templates: createTemplates({ home: HOME }), daemonJson, readJson, sendJson });
const handleFolders = folderRoutes({ sendJson });
const connections = createConnections(path.join(HOME, 'connections.json'));
const openReport = async () => (await daemonJson('/api/health')).openPath;
/** Those the user chose in the settings. Read again at each request: another window may have changed them */
const reportFoldersNow = () => readReportFolders().folders;
const handleWorkspaceFiles = workspaceFileRoutes({ sendJson, readJson, state: () => daemonJson('/api/health'), saved: reportFoldersNow });
const handleConnections = connectionRoutes({
  connections, openReport, readJson, sendJson,
  test: async (login) => (await daemonFetch('/api/data/connection-test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(login) })).json(),
});
const handleVersions = versionRoutes({ versions, savedFolders: reportFoldersNow, daemonJson, readJson, sendJson, changed: (report) => broadcast('versions', { report }), placing: (report) => broadcast('git-placing', { report }) });

async function reportFolder() {
  try {
    const res = await daemonFetch('/api/report');
    return res.ok ? path.dirname((await res.json()).path) : null;
  } catch {
    return null;
  }
}
const terminal = createTerminal({ isOn: readTerminalOn, folder: reportFolder });
process.on('exit', () => terminal.stop(true));

const settings = () => aiSettings;
function updateSettings(next) {
  aiSettings = ownSettings(next);
  gate.levelChanged();
}
const { handleChatRoute, describeContext, shutdown } = chatRoutes({
  APP_ROOT, PORT, MCP_SCRIPT, settings, selected: () => selectedElementId, daemonFetch,
  gate, broadcast, turnChanges, readJson, readBody, sendJson,
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    fileWatch.stop();
    terminal.stop(true);
    shutdown();
    process.kill(process.pid, signal);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

// ---- Who is calling ----

const COOKIE = `birt_studio_${PORT}`; // Cookies are shared by all the ports of an address
const pages = pageSessions(PORT);
const cookieOf = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
const LINK_COMMAND = `node ${shellQuote(path.join(__dirname, 'open-link.mjs'))} ${PORT}`;
const SIGN_IN_TEXT = `Ce navigateur n'est pas relié à BIRT Studio (this browser is not connected). Terminal : ${LINK_COMMAND}`;

function sendSignInPage(req, res) {
  if (req.headers['sec-fetch-site'] === 'cross-site') {
    // The browser keeps the cookie back when the user comes from another site: asked again by this page, it sends it
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('<!doctype html><meta http-equiv="refresh" content="0;url=/">');
  }
  const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>BIRT Studio</title>
<body style="font:16px/1.5 system-ui;max-width:40rem;margin:15vh auto;padding:0 1rem">
<h1 style="font-size:1.4rem">Ce navigateur n'est pas encore relié à BIRT Studio</h1>
<p>Dans un terminal, lancez cette commande. BIRT Studio s'ouvre dans votre navigateur, qui reste ensuite relié.</p>
<pre style="background:#8882;padding:.8rem;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere">${LINK_COMMAND}</pre>
<p>Avec <code>--print</code>, elle affiche le lien : pour un autre navigateur, collez-le dans sa barre d'adresse. Un lien sert une fois, pendant 5 minutes.</p>
<p lang="en" style="color:#777">This browser is not connected to BIRT Studio yet. Run the command above, or add <code>--print</code> to get a link for another browser.</p></body></html>`;
  res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

async function handleAiTool(req, res, pathname) {
  // The agent left, or gave up on this call: its question goes away
  const gone = new AbortController();
  res.on('close', () => { if (!res.writableFinished) gone.abort(); });
  try {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' });
    const key = req.headers['x-birt-ai-key'];
    const { name, arguments: args } = await readJson(req);
    if (pathname === '/api/ai/tools') return sendJson(res, 200, { ok: true, tools: gate.allowedTools(gate.turnOf(key)) });
    return sendJson(res, 200, { ok: true, result: await gate.call(key, name, args, gone.signal) });
  } catch (err) {
    if (!res.destroyed) sendJson(res, err.status || 400, { ok: false, error: err.message });
  }
}

/**
 * What the pages of the app may load: its own files. The PDF and its print frame are `blob:` addresses. Pictures of the web
 * stay possible for the visual, which shows them only for a report the user trusts; the HTML preview has its own policy,
 * without them (web/src/lib/preview-html.ts).
 */
const PAGE_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: http: https:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

async function handleRequest(req, res) {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  const guarded = req.method === 'OPTIONS' || pathname.startsWith('/api/');
  if (!isLocalHost(req.headers.host) || (guarded && !isOwnPage(req.headers))) {
    return sendJson(res, 403, { ok: false, error: 'Origin not allowed' });
  }
  // Keeps other sites from embedding answers, also in browsers without Sec-Fetch-Site
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // No other site may show the app in a frame and trick the user into clicking in it
  // An answer opened as a page runs nothing: an SVG picture of a report can hold a script. The app runs its own files only
  const answer = pathname.startsWith('/api/') && pathname !== '/api/session';
  res.setHeader('Content-Security-Policy', `${answer ? "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:" : PAGE_POLICY}; frame-ancestors 'self'`);
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const agentRoute = pathname === '/api/ai/tools' || pathname === '/api/ai/tool';
  if (pathname.startsWith('/api/') && 'x-birt-ai-key' in req.headers && !agentRoute) {
    return sendJson(res, 401, { ok: false, code: 'SIGN_IN', error: SIGN_IN_TEXT });
  }

  // The browser gets its cookie here, once, from a link made by the start command (open-link.mjs)
  if (req.method === 'GET' && pathname === '/api/session') {
    removeOldLinks(PORT);
    if (!useLink(PORT, url.searchParams.get('k'))) return sendSignInPage(req, res);
    const { cookie, key } = pages.add();
    // After the "#": the browser keeps it for the page and sends it nowhere
    const home = `/#key=${key}`;
    // The window of the app comes from its own start page, which is another site: a "Strict" cookie would not follow a
    // redirection. This page is of this site, and so is the step it makes.
    const inApp = process.env.BIRT_STUDIO_APP === '1';
    res.writeHead(inApp ? 200 : 303, {
      ...(inApp ? { 'Content-Type': 'text/html; charset=utf-8' } : { Location: home }),
      'Set-Cookie': `${COOKIE}=${cookie}; Path=/; HttpOnly; SameSite=Strict; Max-Age=7776000`,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    });
    return res.end(inApp ? `<!doctype html><meta name="color-scheme" content="light dark"><meta http-equiv="refresh" content="0;url=${home}">` : undefined);
  }

  // The only routes for an agent. Its key opens nothing else
  if (agentRoute) return handleAiTool(req, res, pathname);

  // The page sends its key too. Only what the browser loads by itself goes without: pictures, and the list of events
  const plain = req.method === 'GET' && (/^\/api\/image\/\d+$/.test(pathname) || pathname === '/api/events' || pathname.startsWith('/api/fonts/file/') || pathname.startsWith('/api/templates/picture/'));
  const signedIn = pathname.startsWith('/api/') && !plain ? pages.owns(cookieOf(req), req.headers['x-birt-page']) : pages.has(cookieOf(req));
  if (pathname === '/api/health' && !signedIn) return sendJson(res, 200, { ok: (await daemonReady().then(() => fetch(`${DAEMON_URL}/api/health`))).ok });
  if (pathname.startsWith('/api/') && !signedIn) {
    return sendJson(res, 401, { ok: false, code: 'SIGN_IN', error: SIGN_IN_TEXT });
  }
  if (!pathname.startsWith('/api/') && !signedIn && !path.extname(pathname)) return sendSignInPage(req, res);

  if (await handleSettings(req, res, url, {
    terminal, describeContext, settings, updateSettings, APP_ROOT, fontLibrary, sendJson, readJson,
  }) !== false) return;
  if (await handleVersions(req, res, url)) return;
  if (req.method === 'GET' && pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
    fileWatch.again();
    res.once('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/notify') {
    const payload = await readJson(req);
    broadcast('report-updated', payload);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/selection') {
    if (req.method === 'GET') {
      return sendJson(res, 200, { selectedElementId });
    }
    if (req.method === 'POST') {
      const body = await readJson(req);
      selectedElementId = body.selectedElementId ?? null;
      return sendJson(res, 200, { ok: true, selectedElementId });
    }
  }

  if (await handleFolders(req, res, url)) return;
  if (pathname.startsWith('/api/workspace/')) {
    if (req.method === 'POST' && pathname === '/api/workspace/search') {
      try { recordFeature('tool.search'); } catch { /* local usage only */ }
    }
    return handleWorkspaceFiles(req, res, url);
  }
  if (await handleConnections(req, res, pathname)) {
    if (req.method === 'POST' && pathname === '/api/connections' && res.statusCode < 400) {
      try { recordFeature('data.connection_save'); } catch { /* local usage only */ }
    }
    return;
  }
  if (await handleTemplates(req, res, pathname)) {
    if (req.method === 'POST' && pathname === '/api/templates/create' && res.statusCode < 400) {
      try { recordFeature('report.new_template'); } catch { /* local usage only */ }
    }
    return;
  }
  if (pathname === '/api/annotations') {
    const report = url.searchParams.get('report') || '';
    if (!path.isAbsolute(report) || report.includes('\0')) return sendJson(res, 400, { ok: false, error: 'Report missing' });
    const current = () => {
      const notes = readNotes(report);
      return { notes, revision: hashOf(JSON.stringify(notes)) };
    };
    if (req.method === 'GET') return sendJson(res, 200, current());
    if (req.method !== 'PUT') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    try {
      const { notes, revision } = await readJson(req);
      // Keep the check and write synchronous so another tab cannot slip between them.
      if (revision !== undefined && revision !== current().revision) {
        return sendJson(res, 409, { code: 'NOTES_CHANGED', error: 'Notes changed in another window. Try again.' });
      }
      const saved = saveNotes(report, notes);
      try { recordFeature('ai.annotation'); } catch { /* local usage only */ }
      return sendJson(res, 200, { notes: saved });
    } catch (err) {
      return sendJson(res, err.status || 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/voice' || pathname.startsWith('/api/voice/')) {
    if (req.method === 'POST' && pathname === '/api/voice/text') {
      try { recordFeature('ai.voice'); } catch { /* local usage only */ }
    }
    return await handleVoice(voice, { req, res, url, readBody, sendJson });
  }

  if ((pathname.startsWith('/api/chat') || pathname === '/api/open-pdf') && await handleChatRoute(req, res, url) !== false) return;
  if (pathname.startsWith('/api/')) return proxyDaemon(req, res, url, {
    daemonFetch, DAEMON_URL, openReport, connections, gate, broadcast,
    clearSelection: () => { selectedElementId = null; }, readBody, sendJson,
  });

  // Serve built static frontend in production
  if (existsSync(DIST_DIR)) {
    let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!statSync(filePath, { throwIfNoEntry: false })?.isFile()) filePath = path.join(DIST_DIR, 'index.html');
    const ext = path.extname(filePath);
    filePath = realpathSync(filePath);
    if (!isInside(realpathSync(DIST_DIR), filePath)) return sendJson(res, 404, { ok: false, error: 'Not found' });
    const data = readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    return res.end(data);
  }

  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('BIRT Studio bridge running. Start Vite dev server or build web/.');
}

const server = http.createServer((req, res) => {
  // An unhandled error would stop the whole bridge
  handleRequest(req, res).catch((err) => {
    if (res.headersSent) return res.destroy();
    sendJson(res, err.status || 400, { ok: false, ...(err.status && { code: err.code }), error: err.message });
  });
});

server.listen(PORT, '127.0.0.1', () => {
  writeExternalKey(PORT, externalKey);
  setTimeout(() => void versions.sweep().catch(() => {}), 60_000).unref();
  const found = PROVIDERS.filter((p) => p.bin).map((p) => p.id).join(', ');
  console.log(`[birt-bridge] Listening on http://127.0.0.1:${PORT} -> daemon ${maskText(DAEMON_URL)}`);
  console.log(`[birt-bridge] Available CLIs (${PROVIDERS.filter((p) => p.bin).length}/${PROVIDERS.length}): ${found || 'none'}`);
  console.log(`[birt-bridge] MCP stdio server: node ${MCP_SCRIPT}`);
});
