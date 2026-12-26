#!/usr/bin/env node
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {
  APP_AGENTS,
  LONG_PROMPT,
  OPENCODE_SETUP_HINT,
  agentEnvironment,
  buildCommand,
  buildPrompt,
  promptParts,
  READ_ONLY_TOOLS,
  classifyCliError,
  describeOpenCodeSources,
  explainCliError,
  openCodeSource,
  pickOpenCodeDefaultModel,
  PICTURE_AGENTS,
  questionTime,
} from './ai-plan.mjs';
import { pictureNote, readNotes, readPictures, saveNotes } from './annotations.mjs';
import { readFindings, readPages, reviewPrompt } from './pdf-review.mjs';
import { answerReader } from './ai-live.mjs';
import { createTurnChanges } from './turn-changes.mjs';
import { FileRefusal, MAX_BODY, createAttachments } from './attachments.mjs';
import { WEB_AGENTS, createWebChats, markReader, reportMark, structureOnly, webReader } from './ai-web.mjs';
import { patientFetch } from './patient-fetch.mjs';
import { createGate } from './ai-gate.mjs';
import { hideSecrets } from './ai-permissions.mjs';
import { checkLock } from './ai-locks.mjs';
import { PRIVATE_FREE, createSetup } from './ai-setup.mjs';
import { createFontLibrary } from './font-library.mjs';
import { createTemplates } from './templates.mjs';
import { connectionRoutes, createConnections } from './connections.mjs';
import { folderRoutes } from './folders.mjs';
import { templateRoutes } from './template-routes.mjs';
import { createTerminal, loadPty } from './terminal.mjs';
import { createVoice, handleVoice } from './voice.mjs';
import { claudeModels, hasQuota, quotaOf } from './ai-quota.mjs';
import { TOOLS, connectTools, runTool } from './mcp-stdio.mjs';
import {
  HOME,
  newSecret, pageSessions, readAiSettings, readDaemonKey, removeOldLinks, saveAiSettings, useLink, writeExternalKey, readInstructions, readTerminalOn, readUsage, saveTerminalOn, recordUsage, saveInstructions } from './studio-home.mjs';
import { sortOpenCodeModels } from './model-ranking.mjs';
import { createVersions } from './versions.mjs';
import { versionRoutes, watchDaemon } from './versions-routes.mjs';
import { watchFile } from './file-watch.mjs';
import { daemonReady } from './daemon-ready.mjs';
import { findProgram, openFile, runProgram, startProgram, stopProgram } from './programs.mjs';
import { diffSnapshots, disposeSnapshot, rollbackSnapshot, takeSnapshot } from './app-snapshot.mjs';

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
    console.warn(`[birt-bridge] Version not saved: ${err.message}`);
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

const WINDOWS = process.platform === 'win32';
const EFFORT_ORDER = ['none', 'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

const PROVIDERS = [
  {
    id: 'claude',
    label: 'Claude Code',
    own: process.env.BIRT_CLI_CLAUDE,
    names: ['claude'],
    models: [
      { id: 'sonnet', label: 'Claude Sonnet' },
      { id: 'opus', label: 'Claude Opus' },
      { id: 'haiku', label: 'Claude Haiku' },
    ],
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  },
  {
    id: 'codex',
    label: 'OpenAI Codex',
    own: process.env.BIRT_CLI_CODEX,
    names: ['codex'],
    models: [
      { id: 'gpt-5.4', label: 'GPT-5.4' },
      { id: 'gpt-5.3-codex', label: 'GPT-5.3 Codex' },
      { id: 'gpt-5', label: 'GPT-5' },
      { id: 'o3', label: 'o3' },
      { id: 'o4-mini', label: 'o4-mini' },
    ],
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    own: process.env.BIRT_CLI_ANTIGRAVITY,
    names: ['agy', 'antigravity'],
    models: [
      {
        id: 'gemini-4-neon',
        label: 'Gemini Neon',
        efforts: ['low', 'medium', 'high', 'xhigh'],
        variants: {
          low: 'gemini-4-neon-low',
          medium: 'gemini-4-neon-medium',
          high: 'gemini-4-neon-high',
          xhigh: 'gemini-4-neon-xhigh',
        },
      },
      {
        id: 'gemini-4-carbon',
        label: 'Gemini Carbon',
        efforts: ['low', 'medium', 'high'],
        variants: {
          low: 'gemini-4-carbon-low',
          medium: 'gemini-4-carbon-medium',
          high: 'gemini-4-carbon-high',
        },
      },
      {
        id: 'gemini-helium',
        label: 'Gemini Helium',
        efforts: ['low', 'medium', 'high', 'xhigh'],
        variants: {
          low: 'gemini-helium-low',
          medium: 'gemini-helium-medium',
          high: 'gemini-helium-high',
          xhigh: 'gemini-helium-xhigh',
        },
      },
    ],
    efforts: ['low', 'medium', 'high', 'xhigh'],
  },
  {
    id: 'mistral',
    label: 'Mistral Vibe',
    own: process.env.BIRT_CLI_MISTRAL,
    names: ['vibe', 'mistral'],
    models: [
      { id: 'devstral-2', label: 'Devstral 2' },
      { id: 'devstral-small', label: 'Devstral Small' },
      { id: 'mistral-large', label: 'Mistral Large' },
    ],
    efforts: ['off', 'low', 'medium', 'high', 'xhigh', 'max'],
  },
  {
    id: 'copilot',
    label: 'GitHub Copilot',
    own: process.env.BIRT_CLI_COPILOT,
    names: ['copilot'],
    models: [
      { id: 'auto', label: 'Auto' },
      { id: 'claude-sonnet-4.5', label: 'Claude Sonnet 4.5' },
      { id: 'claude-opus-4.6', label: 'Claude Opus 4.6' },
      { id: 'gpt-5', label: 'GPT-5' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    ],
    efforts: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    own: process.env.BIRT_CLI_OPENCODE,
    names: ['opencode'],
    // Filled only from `opencode models`: never list a model the CLI does not serve
    models: [],
    efforts: ['low', 'medium', 'high', 'max'],
  },
  {
    id: 'kilocode',
    label: 'Kilo Code',
    own: process.env.BIRT_CLI_KILOCODE,
    names: ['kilocode', 'kilo'],
    models: [],
    efforts: ['minimal', 'low', 'medium', 'high', 'max'],
  },
  {
    id: 'freebuff',
    label: 'Freebuff',
    own: process.env.BIRT_CLI_FREEBUFF,
    names: ['freebuff'],
    // Freebuff only has a full-screen terminal UI: it cannot answer a piped prompt
    terminalOnly: true,
    models: [],
    efforts: [],
  },
];

/** Again after an installation: the ones of the user first, then the OpenCode that BIRT Studio installed */
function lookForAgents() {
  for (const p of PROVIDERS) p.bin = p.own || findProgram(p.names) || (p.id === 'opencode' ? setup.program() : null);
}
const setup = createSetup({ folder: path.join(HOME, 'tools'), ready: () => discoverCliModels(true) });
lookForAgents();

// The official command of each agent, for someone who has its subscription. None asks for administrator rights
const INSTALL = {
  claude: WINDOWS ? 'powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex; & $HOME\\.local\\bin\\claude.exe auth login"' : 'curl -fsSL https://claude.ai/install.sh | bash && "$HOME/.local/bin/claude" auth login',
  copilot: WINDOWS ? 'winget install GitHub.Copilot' : undefined,
};

// The only sign-in commands /api/chat/open-terminal may launch
const LOGIN_ARGS = {
  claude: ['auth', 'login'],
  codex: ['login'],
  antigravity: ['login'],
  mistral: ['--setup'],
  copilot: ['login'],
  opencode: ['auth', 'login'],
  kilocode: ['auth', 'login'],
  freebuff: ['login'],
};

function stripAnsiCodes(s) {
  return s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '\n');
}

function execModelsAsync(bin, args, timeout = 8000) {
  return new Promise((resolve) => {
    runProgram(bin, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) return resolve('');
      resolve(stripAnsiCodes(stdout));
    });
  });
}

function parseAntigravityModels(raw) {
  const byBase = new Map();
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.includes('Fetching available models')) continue;
    const match = line.match(/^([A-Za-z0-9._-]+)\s+(.+)$/);
    if (!match) continue;
    const fullId = match[1].trim();
    const fullLabel = match[2].trim();
    const effortMatch = fullId.match(/^(.*)-(none|off|minimal|low|medium|high|xhigh|max)$/i);
    if (effortMatch) {
      const baseId = effortMatch[1];
      const effortVal = effortMatch[2].toLowerCase();
      const baseLabel = fullLabel.replace(/\s*\((None|Off|Minimal|Low|Medium|High|XHigh|Max)\)\s*$/i, '').trim() || baseId;
      let entry = byBase.get(baseId);
      if (!entry) {
        entry = { id: baseId, label: baseLabel, efforts: [], variants: {} };
        byBase.set(baseId, entry);
      }
      if (!entry.efforts.includes(effortVal)) entry.efforts.push(effortVal);
      entry.variants[effortVal] = fullId;
    } else {
      if (!byBase.has(fullId)) {
        byBase.set(fullId, { id: fullId, label: fullLabel, efforts: [] });
      }
    }
  }
  const result = [];
  for (const entry of byBase.values()) {
    if (entry.efforts.length > 0) {
      entry.efforts.sort((a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b));
    }
    result.push(entry);
  }
  return result;
}

function parseSlashModels(raw, isKilo = false) {
  const byBase = new Map();
  for (const rawLine of raw.split('\n')) {
    const token = rawLine.trim().split(/\s+/)[0]?.trim();
    if (!token || !token.includes('/') || token.startsWith('http')) continue;

    // Split optional `#effort` or trailing `-low/-medium/-high/-xhigh/-max/-minimal` effort variant
    let baseToken = token;
    let effortVal = null;
    const hashIdx = token.indexOf('#');
    if (hashIdx > 0) {
      baseToken = token.slice(0, hashIdx);
      effortVal = token.slice(hashIdx + 1).toLowerCase();
    } else {
      // OpenCode always writes the effort after `#`: a trailing `-high` belongs to the model name
      const m = isKilo && token.match(/^(.*)-(none|off|minimal|low|medium|high|xhigh)$/i);
      if (m) {
        baseToken = m[1];
        effortVal = m[2].toLowerCase();
      }
    }

    const parts = baseToken.split('/');
    let group = parts[0];
    let label = parts.slice(1).join('/');
    if (isKilo && parts.length >= 3 && parts[0] === 'kilo') {
      group = parts[1].replace(/^~/, '');
      label = parts.slice(2).join('/');
    } else if (!isKilo) {
      group = parts[0].toLowerCase();
    }

    let entry = byBase.get(baseToken);
    if (!entry) {
      entry = { id: baseToken, label, group };
      byBase.set(baseToken, entry);
    }
    if (effortVal) {
      if (!entry.efforts) entry.efforts = [];
      if (!entry.efforts.includes(effortVal)) entry.efforts.push(effortVal);
      if (!entry.variants) entry.variants = {};
      entry.variants[effortVal] = token;
    }
  }

  const list = Array.from(byBase.values());
  for (const entry of list) {
    if (entry.efforts?.length) {
      entry.efforts.sort((a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b));
    }
  }

  return list;
}

// Display names and accepted effort levels, which `opencode models` does not print.
// Optional: without them the raw model IDs are shown.
async function addOpenCodeDetails(bin, models) {
  for (let attempt = 0; attempt < 2; attempt++) {
    let catalog = [];
    try {
      catalog = JSON.parse(await execModelsAsync(bin, ['api', 'get', '/api/model'])).data || [];
    } catch {
      return models;
    }
    // The OpenCode background service answers with an empty list while it warms up
    if (catalog.length === 0) {
      await new Promise((r) => setTimeout(r, 700));
      continue;
    }
    const byId = new Map(catalog.map((c) => [`${c.providerID}/${c.id}`, c]));
    return models.map((m) => {
      const details = byId.get(m.id);
      if (!details) return m;
      const prices = Array.isArray(details.cost) ? details.cost : [];
      return {
        ...m,
        ...(m.group === 'opencode' && prices.length > 0
          ? { free: prices.every((c) => !c.input && !c.output) }
          : {}),
        label: details.name || m.label,
        // What the model reads, when OpenCode says it
        ...(Array.isArray(details.capabilities?.input) ? { pictures: details.capabilities.input.includes('image') } : {}),
        ...(Array.isArray(details.variants) ? { efforts: details.variants.map((v) => v.id) } : {}),
      };
    });
  }
  return models;
}

let discoveryPromise = null;
function discoverCliModels(force = false) {
  if (discoveryPromise && !force) return discoveryPromise;
  if (force) lookForAgents();
  const tasks = [];

  const claude = PROVIDERS.find((p) => p.id === 'claude');
  if (claude?.bin) {
    tasks.push(
      claudeModels(claude.bin, agentEnvironment('claude', process.env)).then((models) => {
        if (models) claude.models = models;
      }),
    );
  }

  const agy = PROVIDERS.find((p) => p.id === 'antigravity');
  if (agy?.bin) {
    tasks.push(
      execModelsAsync(agy.bin, ['models']).then((out) => {
        const parsed = parseAntigravityModels(out);
        if (parsed.length > 0) agy.models = parsed;
      }),
    );
  }

  const oc = PROVIDERS.find((p) => p.id === 'opencode');
  if (oc?.bin) {
    tasks.push(
      // The one that BIRT Studio installed starts no background service: it would go on running after the app
      execModelsAsync(oc.bin, oc.bin === setup.program() ? ['models', '--standalone'] : ['models']).then(async (serviceOut) => {
        // Fall back to a private server when OpenCode's background service does not answer
        const out = serviceOut || (await execModelsAsync(oc.bin, ['models', '--standalone']));
        const listed = parseSlashModels(out, false).map((m) =>
          // Good enough when the price catalog is unavailable
          m.group === 'opencode' && /-free$|\/big-pickle$/.test(m.id) ? { ...m, free: true } : m,
        );
        oc.models = sortOpenCodeModels(listed.length > 0 && oc.bin !== setup.program() ? await addOpenCodeDetails(oc.bin, listed) : listed);
        oc.defaultModel = pickOpenCodeDefaultModel(oc.models);
        oc.sources = describeOpenCodeSources(oc.models);
        oc.setupHint = oc.models.length === 0 ? OPENCODE_SETUP_HINT : undefined;
      }),
    );
  }

  const kilo = PROVIDERS.find((p) => p.id === 'kilocode');
  if (kilo?.bin) {
    tasks.push(
      execModelsAsync(kilo.bin, ['models']).then((out) => {
        const parsed = parseSlashModels(out, true);
        if (parsed.length > 0) kilo.models = parsed;
      }),
    );
  }

  discoveryPromise = Promise.all(tasks);
  return discoveryPromise;
}

// Warm up live model discovery on startup
discoverCliModels();

function getProvider(id) {
  return PROVIDERS.find((p) => p.id === id) || null;
}

/** A private folder for one answer: its key is in `session.json`, never on a command line or in the environment. */
function prepareAgentWorkspace(key) {
  const agentDir = mkdtempSync(path.join(os.tmpdir(), 'birt-studio-agent-')); // Readable by the user only
  const sessionPath = path.join(agentDir, 'session.json');
  const mcpEntry = { command: process.execPath, args: [MCP_SCRIPT, '--session', sessionPath], env: {} };
  // Standard MCP JSON (Claude, Copilot)
  const mcpJsonPath = path.join(agentDir, 'mcp.json');
  const write = (name, text) => {
    mkdirSync(path.dirname(path.join(agentDir, name)), { recursive: true });
    writeFileSync(path.join(agentDir, name), text, { mode: 0o600 });
  };
  if (key) write('session.json', JSON.stringify({ bridge: `http://127.0.0.1:${PORT}`, key }));
  write('mcp.json', JSON.stringify({ mcpServers: { 'birt-studio': { ...mcpEntry, timeout: 600000 } } }, null, 2));
  return { agentDir, mcpJsonPath, mcpEntry, write };
}

// Windows keeps a folder for an instant after the program that used it has ended
const removeWorkspace = (dir) => dir && rmSync(dir, { recursive: true, force: true, maxRetries: 5 });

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
  apply: async (report, xml) => {
    const answer = await daemonFetch('/api/xml', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report, xml }) });
    const snapshot = await answer.json();
    if (!answer.ok) throw new Error(snapshot.error || `HTTP ${answer.status}`);
    return snapshot;
  },
});
/** What is kept in the folder of BIRT Studio: names and sizes, never the content. The keys of `run` are not shown. */
function storedFiles() {
  const sizeOf = (file) => statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  return Object.entries({ settings: 'settings.json', annotations: 'annotations', usage: 'usage.json', trusted: 'trusted-reports.json', connections: 'connections.json', web: 'web-chats.json', attachments: 'attachments', tools: 'tools', voice: 'voice', versions: 'versions', fonts: 'fonts', templates: 'templates' }).map(([name, entry]) => {
    const at = path.join(HOME, entry);
    const files = statSync(at, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(at, { recursive: true }).map((f) => path.join(at, f)).filter((f) => statSync(f, { throwIfNoEntry: false })?.isFile()) : existsSync(at) ? [at] : [];
    return { name, count: files.length, bytes: files.reduce((sum, f) => sum + sizeOf(f), 0) };
  });
}

const fontLibrary = createFontLibrary({
  home: HOME,
  refresh: () => daemonFetch('/api/fonts/refresh', { method: 'POST' }).then((res) => res.ok, () => false),
});
const attachments = createAttachments(path.join(HOME, 'attachments'));
const voice = createVoice(path.join(HOME, 'voice'));
const webChats = createWebChats(path.join(HOME, 'web-chats.json'));
// Agents started outside BIRT Studio: their questions are shown in the page
const externalTurn = gate.open({ mode: 'external', emit: (type, data) => broadcast(type, data), waitMs: questionTime('external'), key: externalKey });

const APP_OFF = {
  fr: 'Le mode Développeur est désactivé. Activez-le dans les permissions de l\'IA.',
  en: 'Developer mode is off. Turn it on in the AI permissions.',
};
const lockText = async (prov, lang) => {
  const problem = await checkLock(prov.id, prov.bin);
  return problem && `${prov.label} : ${problem[lang]}`;
};

const shellQuote = (s) => {
  if (WINDOWS) return /^[\w@+=:,.\\/-]+$/.test(s) ? s : `"${s}"`;
  return /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`;
};

// Opens a terminal on a fixed command: the sign-in of an agent, or its installation
async function handleOpenTerminal(req, res) {
  const { provider, action, dryRun } = await readJson(req);
  const prov = getProvider(provider);
  // Only the sign-in: in a terminal of its own, an agent would be out of BIRT Studio's control
  const args = action === 'login' ? LOGIN_ARGS[prov?.id] : undefined;
  const install = action === 'install' && INSTALL[prov?.id];
  if (!install && (!prov?.bin || !args)) return sendJson(res, 400, { ok: false, error: 'Unknown agent or action' });

  const { agentDir } = prepareAgentWorkspace();
  const script = path.join(agentDir, `${prov.id}-${action}.${WINDOWS ? 'cmd' : 'command'}`);
  const command = install || [prov.bin, ...args].map(shellQuote).join(' ');
  if (WINDOWS) {
    // In a script, a % is written twice
    const line = (text) => text.replaceAll('%', '%%');
    writeFileSync(script, ['@echo off', 'chcp 65001 >nul', `cd /d ${line(shellQuote(agentDir))}`, `call ${line(command)}`, 'pause', ''].join('\r\n'));
  } else {
    writeFileSync(script, `#!/bin/sh\ncd ${shellQuote(agentDir)}\n${command}\n`);
    chmodSync(script, 0o755);
  }
  const opened = !dryRun && (WINDOWS || process.platform === 'darwin') && (await openFile(script, null));
  return sendJson(res, 200, { ok: true, opened, command, script, cwd: agentDir });
}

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
  return isLocalHost(url.host) && (site === 'same-origin' || APP_PORTS.has(url.port));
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

async function readBody(req, max = Infinity) {
  if (Number(req.headers['content-length']) > max) {
    req.resume(); // Read to its end, so that the page gets the answer
    throw new FileRefusal('size', 413);
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) throw new FileRefusal('size', 413);
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

function sendJson(res, status, obj) {
  const buf = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
  });
  res.end(buf);
}

async function readJson(req) {
  const raw = (await readBody(req)).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}
const handleTemplates = templateRoutes({ templates: createTemplates({ home: HOME }), daemonJson, readJson, sendJson });
const handleFolders = folderRoutes({ sendJson });
const connections = createConnections(path.join(HOME, 'connections.json'));
const openReport = async () => (await daemonJson('/api/health')).openPath;
const handleConnections = connectionRoutes({
  connections, openReport, readJson, sendJson,
  test: async (login) => (await daemonFetch('/api/data/connection-test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(login) })).json(),
});
const handleVersions = versionRoutes({ versions, daemonJson, readJson, sendJson });

const OPENCODE_LIVE = fileURLToPath(new URL('./opencode-live.mjs', import.meta.url));
const stripAnsi = (s) => s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '');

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

/** `structure`: with the web on, without its place on the disk, its connections and the values of its parameters */
async function describeOpenReport(structure = false) {
  let context = '';
  try {
    const repRes = await daemonFetch('/api/report');
    if (!repRes.ok) return context;
    const rep = await repRes.json();
    context += `Open BIRT report: ${structure ? '(its name is hidden)' : rep.path} (units: ${rep.units || 'default'})\n`;
    if (selectedElementId == null) return context;
    const elRes = await daemonFetch(`/api/element/${selectedElementId}`);
    if (!elRes.ok) return context;
    // A selected connection holds its password
    const el = hideSecrets(await elRes.json());
    if (structure && structureOnly('birt_get_element', el).note) return context;
    const setProps = (el.properties || [])
      .filter((p) => p.isLocal)
      .map((p) => `${p.name}=${JSON.stringify(p.value)}`)
      .join(', ');
    context += 'The request is about the whole report, unless it names or points at an element. ';
    context += `Selected on screen, for words like "this" or "the selection": id=${el.id}, type=${el.type}, name=${el.name || '(unnamed)'}. Local properties: ${setProps || 'none'}.\n`;
  } catch {
    // Daemon may not have a report open
  }
  return context;
}

const terminalOnlyMessage = (prov, lang) =>
  lang === 'fr'
    ? `${prov.label} ne fonctionne que dans un terminal et ne peut pas répondre dans ce panneau.`
    : `${prov.label} only works in a terminal and cannot answer in this panel.`;

/** Everything the prompt is made of */
const promptRequest = async (mode, lang, { message, history, others, afterWeb, eclipseTerms }, { web = null, careful = false, globe = false, files = '' } = {}) => ({
  mode,
  lang,
  eclipseTerms: eclipseTerms !== false,
  message,
  history: Array.isArray(history) ? history : [],
  others: (Array.isArray(others) ? others : []).filter((o) => Array.isArray(o?.messages)).slice(0, 5).map((o) => ({
    title: String(o.title ?? '').replace(/\s+/g, ' ').slice(0, 80),
    mode: o.mode,
    messages: o.messages.slice(-4).map((m) => ({ role: m?.role === 'user' ? 'user' : 'assistant', content: String(m?.content ?? '').slice(0, 1500) })),
  })),
  context: mode === 'app' || web?.share === 'question' ? '' : await describeOpenReport(web?.share === 'structure'),
  root: APP_ROOT,
  terminal: readTerminalOn(),
  // They can name customers: only with the report itself
  wishes: web && web.share !== 'all' ? '' : readInstructions(),
  web, careful, globe, files, afterWeb: careful && !web && afterWeb === true,
});

/** For the settings: the same parts as in a message, and the tools */
async function describeContext(mode, lang, eclipseTerms) {
  const parts = promptParts(await promptRequest(mode, lang, { message: '', eclipseTerms })).filter((part) => !['request', 'files', 'history', 'others'].includes(part.id));
  const read = mode === 'help' || aiSettings.reportLevel === 'read';
  const tools = mode === 'app' ? [] : TOOLS.filter((tool) => !read || READ_ONLY_TOOLS.includes(tool.name));
  return { parts, tools: tools.map(({ name, description }) => ({ name, description })), toolsSize: tools.length && JSON.stringify(tools).length };
}

// Resolves a chat request into everything needed to spawn the CLI
/** `emit`: a real answer, with a key for the tools. Without it, only the command is built. `review`: the pages to
 * proofread instead of a question, without any tool. */
async function planChat(body, { rawPrompt, emit, review } = {}) {
  const prov = getProvider(body.provider || 'claude');
  if (!prov?.bin) throw new Error(`CLI provider not installed: ${body.provider}`);
  const mode = ['report', 'help', 'app'].includes(body.mode) ? body.mode : 'report';
  const lang = body.lang === 'fr' ? 'fr' : 'en';
  if (prov.terminalOnly) throw new Error(terminalOnlyMessage(prov, lang));
  if (emit) {
    const problem = await lockText(prov, lang);
    if (problem) throw new Error(problem);
    if (mode === 'app' && !aiSettings.appMode) throw new Error(APP_OFF[lang]);
    if (mode === 'app' && !APP_AGENTS.includes(prov.id)) {
      throw new Error(lang === 'fr' ? `Le mode Développeur n'accepte pas ${prov.label}.` : `Developer mode does not accept ${prov.label}.`);
    }
  }
  const model = typeof body.model === 'string' ? body.model.trim() : '';
  const effort = typeof body.effort === 'string' ? body.effort.trim() : '';
  if (prov.id === 'opencode' && !model) {
    await discoverCliModels();
    if (!prov.defaultModel) {
      throw new Error(lang === 'fr' ? 'Choisissez un modèle OpenCode dans la liste.' : 'Pick an OpenCode model from the list.');
    }
  }

  // Refused here, before anything is prepared, when the web is asked for without an answer to the question
  const now = await reportMark(daemonFetch).catch(() => ({ mark: null, path: '' }));
  const online = rawPrompt || review ? { web: null, careful: false, body } : webChats.prepare(body, {
    agent: prov.id, mode, lang, ...now, toolNames: TOOLS.map((t) => t.name), readOnly: mode === 'help' || aiSettings.reportLevel === 'read' ? READ_ONLY_TOOLS : null,
  });
  const { web } = online;
  // Developer mode never gets a key for the report
  const permits = emit && mode !== 'app' ? gate.open({
    mode, emit, waitMs: questionTime(prov.id), careful: online.careful, only: review ? [] : web?.tools,
    clean: web?.share === 'structure' ? structureOnly : null,
    same: web && (async () => (await reportMark(daemonFetch)).mark === web.mark),
  }) : null;
  const { agentDir, mcpJsonPath, mcpEntry, write } = prepareAgentWorkspace(permits?.key);
  const release = () => {
    gate.end(permits);
    removeWorkspace(agentDir);
  };
  const cwd = mode === 'app' ? APP_ROOT : agentDir;
  try {
    // The files of the user. Not with the web: a file can hold data, or orders that would send it away. Nor to Developer
    // mode, which changes files without asking
    const seesPictures = PICTURE_AGENTS.includes(prov.id) && (prov.models || []).find((m) => m.id === (model || prov.defaultModel))?.pictures !== false;
    const joined = rawPrompt || review || web || mode === 'app' ? { text: '', pictures: [] } : attachments.forMessage({ ...online.body, seesPictures });
    const pictures = review ? (seesPictures ? review.flatMap((page) => page.picture ?? []) : [])
      : emit && !rawPrompt && PICTURE_AGENTS.includes(prov.id) ? readPictures(online.body.pictures) : [];
    const prompt =
      rawPrompt ||
      (review && reviewPrompt(review, { sees: seesPictures, lang })) ||
      buildPrompt(await promptRequest(mode, lang, { ...online.body, eclipseTerms: body.eclipseTerms, message: `${online.body.message}${pictureNote(pictures)}` }, {
        web, careful: online.careful, globe: WEB_AGENTS.includes(prov.id) && mode !== 'app', files: joined.text,
      }));
    pictures.forEach((picture, i) => {
      picture.path = path.join(agentDir, `annotation-${i + 1}.jpg`);
      writeFileSync(picture.path, Buffer.from(picture.data, 'base64'), { mode: 0o600 });
    });
    joined.pictures.forEach((picture, i) => {
      picture.path = path.join(agentDir, `file-${i + 1}.${picture.type === 'image/png' ? 'png' : 'jpg'}`);
      writeFileSync(picture.path, Buffer.from(picture.data, 'base64'), { mode: 0o600 });
    });
    pictures.push(...joined.pictures);
    const level = mode === 'help' ? 'read' : aiSettings.reportLevel;
    const live = Boolean(emit) && !rawPrompt;
    // These two read a question on their command only, and Windows has a limit there
    if (WINDOWS && ['antigravity', 'mistral'].includes(prov.id) && prompt.length > LONG_PROMPT) {
      throw new Error(lang === 'fr' ? `Cette question est trop longue pour ${prov.label} sous Windows. Choisissez un autre assistant.` : `This question is too long for ${prov.label} on Windows. Choose another agent.`);
    }
    const { args, stdin, files = {} } = buildCommand({
      live, prov, model, effort, mode, level, toolNames: TOOLS.map((t) => t.name), prompt, pictures, cwd, mcpEntry, mcpJsonPath, web,
    });
    for (const [name, text] of Object.entries(files)) write(name, text);
    return { live, prov, mode, lang, model, effort, cwd, prompt, args, stdin, files, permits, release, web };
  } catch (err) {
    release();
    throw err;
  }
}

function spawnPlan(plan) {
  // OpenCode only prints finished texts: a helper asks its server for the words as they come
  const helped = plan.live && plan.prov.id === 'opencode';
  const child = startProgram(helped ? process.execPath : plan.prov.bin, helped ? [OPENCODE_LIVE, plan.prov.bin, ...plan.args] : plan.args, {
    cwd: plan.cwd,
    env: agentEnvironment(plan.prov.id, process.env),
    stdio: [plan.stdin ? 'pipe' : 'ignore', 'pipe', 'pipe'],
  });
  if (plan.stdin) child.stdin.end(`${plan.stdin}\n`);
  return child;
}

const runningTurns = new Map(); // turnId -> { child, stopped }, from the request on: preparing can take seconds
// An agent that ignores the polite signal must not go on editing after "Stop"
const KILL_AFTER_MS = 4000;

function stopTurn(turn) {
  turn.stopped = true;
  // At once: its key is dead and its question is refused, even if the agent takes time to leave
  gate.end(turn.permits);
  if (!turn.child) return;
  stopProgram(turn.child);
  setTimeout(() => {
    if (turn.child.exitCode === null && turn.child.signalCode === null) stopProgram(turn.child, 'SIGKILL');
  }, KILL_AFTER_MS).unref();
}

const appTurns = new Map(); // turnId -> { before, after, card: Promise }
const MAX_APP_TURNS = 20;

function rememberAppTurn(turnId, turn) {
  appTurns.set(turnId, turn);
  while (appTurns.size > MAX_APP_TURNS) {
    const [oldId, old] = appTurns.entries().next().value;
    appTurns.delete(oldId);
    disposeSnapshot(old.before);
    disposeSnapshot(old.after);
  }
}

// Undoing a turn needs `appTurns`, gone with the bridge: its copies are then of no use. The copy of a turn that is
// still running stays, as the only trace of the files before it.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    terminal.stop(true);
    for (const { before, after } of appTurns.values()) {
      if (after) for (const snap of [before, after]) rmSync(snap.dir, { recursive: true, force: true });
    }
    process.kill(process.pid, signal);
  });
}

const PERMISSION_CODE = /^(server\/(ai-|index\.mjs|mcp-stdio|studio-home|open-link|terminal|opencode-live|node_modules)|daemon\/src\/|web\/src\/components\/(ApprovalCard|TrustDialog)|scripts\/)/;

async function finishAppTurn(turnId, turn) {
  turn.after = await takeSnapshot(APP_ROOT);
  const files = await diffSnapshots(turn.before, turn.after);
  const touches = (dir) => files.some((f) => f.path.startsWith(dir));
  return {
    turnId,
    files,
    areas: { web: touches('web/'), server: touches('server/'), daemon: touches('daemon/') },
    // The user must look at a change of the protections themselves
    permissions: files.some((f) => PERMISSION_CODE.test(f.path)),
  };
}

/** Stopped before the agent started: an answer without text */
function endStoppedTurn(res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end('event: done\ndata: {"code":null}\n\n');
}

async function handleChat(req, res) {
  const body = await readJson(req);
  if (typeof body.message !== 'string' || !body.message.trim()) {
    return sendJson(res, 400, { ok: false, error: 'Message is required' });
  }
  const turnId = typeof body.turnId === 'string' && body.turnId ? body.turnId : randomUUID();
  const asked = Date.now();

  let plan;
  let appTurn = null;
  let child;
  const turn = { child: null, stopped: false };
  runningTurns.set(turnId, turn);
  try {
    // Sent once the answer is open: no question can come before the agent runs
    plan = await planChat(body, { emit: (type, data) => emit(type, data) });
    turn.permits = plan.permits;
    if (plan.mode === 'app') appTurn = { before: await takeSnapshot(APP_ROOT), after: null, card: null };
    if (turn.stopped || res.destroyed) {
      runningTurns.delete(turnId);
      disposeSnapshot(appTurn?.before);
      plan.release();
      return res.destroyed ? undefined : endStoppedTurn(res);
    }
    child = spawnPlan(plan);
  } catch (err) {
    runningTurns.delete(turnId);
    disposeSnapshot(appTurn?.before);
    plan?.release();
    return sendJson(res, 400, { ok: false, error: err.message, ...(err instanceof FileRefusal && { code: err.code }), ...(err.ask && { webQuestion: true }) });
  }
  turn.child = child;
  let resolveCard;
  if (appTurn) {
    appTurn.card = new Promise((r) => { resolveCard = r; });
    rememberAppTurn(turnId, appTurn);
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  const emit = (type, data) => {
    if (!res.destroyed) res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const runMeta = [plan.mode !== 'report' ? plan.mode : '', plan.model, plan.effort].filter(Boolean).join(' · ');
  emit('status', { text: `${plan.prov.label}${runMeta ? ` (${runMeta})` : ''}...` });
  // Its first sign of life: it writes, or it asks for its tools
  let alive = false;
  const started = () => {
    if (alive) return;
    alive = true;
    emit('started', {});
  };
  if (plan.permits) plan.permits.onSeen = started;
  child.stdout.on('data', started);

  let stderrBuf = '';
  let finished = false;
  let answered = false;
  // Decoded as a stream: a chunk can end in the middle of an accented letter
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  const say = (text) => {
    const clean = stripAnsi(text);
    if (clean) emit('chunk', { text: clean });
    if (clean.trim()) answered = true;
  };
  // The AI asks for the globe, or for the report after a search, with a mark at the end of its answer
  const marks = WEB_AGENTS.includes(plan.prov.id) && plan.mode !== 'app' ? markReader(say, (mark) => {
    answered = true;
    if (mark === (plan.web ? 'next' : 'wanted') && (!plan.web || plan.web.share === 'question')) emit('web-mark', { mark });
  }) : { push: say, end() {} };
  const fail = (text) => { stderrBuf += text; };
  const usual = answerReader(plan.prov.id, marks.push, fail);
  const reader = plan.web ? webReader(plan.prov.id, usual, marks.push, fail, (seen) => emit('web', seen)) : usual;
  child.stdout.on('data', reader.push);
  child.stderr.on('data', (chunk) => {
    stderrBuf += stripAnsi(chunk);
  });
  child.on('error', (err) => {
    stderrBuf += err.message;
  });
  child.on('close', async (code, signal) => {
    finished = true;
    reader.end();
    marks.end();
    runningTurns.delete(turnId);
    plan.release();
    try {
      recordUsage(plan.prov.id, plan.permits?.applied.length ?? 0);
    } catch (err) {
      console.error(`Usage not counted: ${err.message}`);
    }
    if (plan.permits && plan.permits.applied.length + plan.permits.refused.length > 0) {
      emit('permissions', { applied: plan.permits.applied, refused: plan.permits.refused });
    }
    if (code !== 0 && !signal && !turn.stopped) {
      emit('error', { message: explainCliError(stderrBuf, code, plan.lang), kind: classifyCliError(stderrBuf) });
    } else if (code === 0 && !answered && !appTurn && !turn.stopped) {
      // Antigravity leaves like this after a refused tool, and advises on stderr to lift its limits: not shown
      emit('error', { message: plan.lang === 'fr'
        ? 'L\'agent s\'est arrêté sans répondre, peut-être après avoir essayé un outil interdit. Reformulez la demande.'
        : 'The agent stopped without an answer, maybe after trying a forbidden tool. Ask in another way.' });
    }
    if (appTurn) {
      let card;
      try {
        card = await finishAppTurn(turnId, appTurn);
      } catch (err) {
        card = { turnId, files: [], areas: {}, error: err.message };
      }
      resolveCard(card);
      emit('app-changes', card);
    }
    if (plan.permits) {
      // A change on its way when the agent left is finished first
      await gate.alone(() => {});
      try {
        const card = turnChanges.add(turnId, plan.permits.runs);
        if (card) emit('report-changes', card);
      } catch (err) {
        console.error(`Changes not described: ${err.message}`);
      }
    }
    // The time the user took to answer the questions is not work
    emit('done', { code, ms: Date.now() - asked - (plan.permits?.waited ?? 0) });
    res.end();
  });

  // A closed tab stops report/help turns. App turns go on: editing web/src can reload
  // the page itself, and killing the agent there would leave half-written code.
  res.on('close', () => {
    if (!finished && plan.mode !== 'app') stopTurn(turn);
  });
}

// Quick check by default; `live: true` sends one tiny prompt through the real CLI
async function handleChatTest(req, res) {
  const body = await readJson(req);
  const prov = getProvider(body.provider);
  if (!prov?.bin) {
    return sendJson(res, 400, {
      ok: false,
      error: `CLI provider not installed: ${body.provider}`,
      setupHint: { fr: 'Ce CLI n\'est pas installé sur cette machine.', en: 'This CLI is not installed on this machine.' },
    });
  }
  const started = Date.now();
  const fail = (error, setupHint, kind = 'other') =>
    sendJson(res, 200, {
      ok: false,
      kind,
      ms: Date.now() - started,
      error,
      // The other kinds of error already say what to do
      setupHint: setupHint || (kind === 'other' && {
        fr: `Ouvrez un terminal et vérifiez que "${path.basename(prov.bin)}" fonctionne et que vous êtes connecté.`,
        en: `Open a terminal and check that "${path.basename(prov.bin)}" runs and that you are signed in.`,
      }) || undefined,
    });

  if (prov.terminalOnly) return fail(terminalOnlyMessage(prov, body.lang), undefined, 'terminal');
  const problem = await lockText(prov, body.lang === 'fr' ? 'fr' : 'en');
  if (problem) return fail(problem, await checkLock(prov.id, prov.bin), 'hidden');

  await discoverCliModels(true);
  if (prov.setupHint) return fail('No OpenCode model available', prov.setupHint);
  if (!body.live) {
    const version = await execModelsAsync(prov.bin, ['--version']);
    if (!version.trim()) return fail(`${prov.label} did not answer`);
    return sendJson(res, 200, { ok: true, ms: Date.now() - started, version: version.trim().split('\n')[0] });
  }

  let child;
  let plan;
  try {
    plan = await planChat({ ...body, mode: 'help' }, { rawPrompt: 'Reply with exactly: OK', emit: () => {} });
    child = spawnPlan(plan);
  } catch (err) {
    plan?.release();
    return fail(err.message);
  }
  let out = '';
  let errOut = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { errOut += c; });
  const timer = setTimeout(() => stopProgram(child), 60000);
  child.on('error', (err) => { errOut += err.message; });
  child.on('close', (code, signal) => {
    clearTimeout(timer);
    plan.release();
    if (signal) return fail('No answer after 60 s');
    const reply = stripAnsi(out).trim();
    if (code !== 0 || !reply) {
      const text = stripAnsi(errOut);
      return fail(explainCliError(text, code, body.lang), undefined, classifyCliError(text));
    }
    return sendJson(res, 200, { ok: true, ms: Date.now() - started, reply: reply.slice(-200) });
  });
}

const REVIEW_TIMEOUT_MS = 8 * 60_000;

/** The AI reads the pages of the preview and answers with notes. The page keeps them: nothing is written here. */
async function handleReview(req, res) {
  const body = await readJson(req);
  const lang = body.lang === 'fr' ? 'fr' : 'en';
  const turnId = randomUUID();
  const turn = { child: null, stopped: false };
  runningTurns.set(turnId, turn);
  // "Stop" in the page, or a closed tab
  res.on('close', () => { if (!res.writableEnded) stopTurn(turn); });
  let plan;
  let pages;
  try {
    pages = readPages(body.pages);
    plan = await planChat({ provider: body.provider, model: body.model, effort: body.effort, lang, mode: 'help' }, { review: pages, emit: () => {} });
    turn.permits = plan.permits;
    if (!turn.stopped) turn.child = spawnPlan(plan);
  } catch (err) {
    runningTurns.delete(turnId);
    plan?.release();
    return sendJson(res, 400, { ok: false, error: err.message });
  }
  if (!turn.child) {
    runningTurns.delete(turnId);
    plan.release();
    return;
  }
  const { child } = turn;
  let answer = '';
  let errOut = '';
  let late = false;
  const reader = answerReader(plan.prov.id, (text) => { answer += text; }, (text) => { errOut += text; });
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', reader.push);
  child.stderr.on('data', (chunk) => { errOut += chunk; });
  child.on('error', (err) => { errOut += err.message; });
  const timer = setTimeout(() => {
    late = true;
    stopTurn(turn);
  }, REVIEW_TIMEOUT_MS);
  child.on('close', (code) => {
    clearTimeout(timer);
    reader.end();
    runningTurns.delete(turnId);
    plan.release();
    try {
      recordUsage(plan.prov.id, 0);
    } catch (err) {
      console.error(`Usage not counted: ${err.message}`);
    }
    if (res.destroyed) return;
    if (late) return sendJson(res, 502, { ok: false, error: lang === 'fr' ? `${plan.prov.label} n'a pas fini après 8 minutes. Réessayez avec moins de pages.` : `${plan.prov.label} did not finish after 8 minutes. Try again with fewer pages.` });
    if (code !== 0) return sendJson(res, 502, { ok: false, error: explainCliError(stripAnsi(errOut), code, lang) });
    const read = readFindings(stripAnsi(answer), pages);
    if (!read) return sendJson(res, 502, { ok: false, error: lang === 'fr' ? `La réponse de ${plan.prov.label} n'est pas une relecture. Réessayez, ou choisissez un autre assistant.` : `The answer of ${plan.prov.label} is not a review. Try again, or choose another agent.` });
    return sendJson(res, 200, { ok: true, ...read });
  });
}

// Where the browser cannot print, the PDF opens in the program of the system, which can
const PDF_DIR = path.join(os.tmpdir(), `birt-studio-print-${PORT}`);

async function handleOpenPdf(req, res, url) {
  const pdf = await readBody(req);
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') return sendJson(res, 400, { ok: false, error: 'Not a PDF' });
  const name = (url.searchParams.get('name') || '').replace(/[^\p{L}\p{N} ._-]/gu, '_').replace(/^[.\s-]+/, '').slice(0, 100) || 'report';
  mkdirSync(PDF_DIR, { recursive: true, mode: 0o700 });
  const file = path.join(PDF_DIR, `${name}.pdf`);
  writeFileSync(file, pdf, { mode: 0o600 });
  const opened = await openFile(file);
  return sendJson(res, 200, { ok: true, opened });
}

async function handleAppRollback(req, res) {
  const { turnId, files } = await readJson(req);
  const only = Array.isArray(files) ? files : null;
  const escapes = (f) =>
    typeof f !== 'string' || !path.resolve(APP_ROOT, f).startsWith(path.resolve(APP_ROOT) + path.sep);
  if (only?.some(escapes)) {
    return sendJson(res, 400, { ok: false, error: 'Path outside the repository' });
  }
  const turn = appTurns.get(turnId);
  if (!turn?.after) {
    return sendJson(res, 400, { ok: false, error: 'Unknown or unfinished AI turn' });
  }
  const result = await rollbackSnapshot(turn.before, turn.after, only);
  return sendJson(res, 200, { ok: true, ...result });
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

// Long, or without effect on the report: the AI does not wait for them
const NO_CHANGE = /^\/api\/(render|render\/stop|element\/\d+\/copy|expression\/check|data\/dataset\/\d+\/preview|data\/parameter-choices|data\/connection-test)$/;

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
  res.setHeader('Content-Security-Policy', `${answer ? "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:" : "script-src 'self' 'wasm-unsafe-eval'"}; frame-ancestors 'self'`);
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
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
  if (pathname === '/api/ai/tools' || pathname === '/api/ai/tool') return handleAiTool(req, res, pathname);

  // The page sends its key too. Only what the browser loads by itself goes without: pictures, and the list of events
  const plain = req.method === 'GET' && (/^\/api\/image\/\d+$/.test(pathname) || pathname === '/api/events' || pathname.startsWith('/api/fonts/file/') || pathname.startsWith('/api/templates/picture/'));
  const signedIn = pathname.startsWith('/api/') && !plain ? pages.owns(cookieOf(req), req.headers['x-birt-page']) : pages.has(cookieOf(req));
  if (pathname === '/api/health' && !signedIn) return sendJson(res, 200, { ok: (await daemonReady().then(() => fetch(`${DAEMON_URL}/api/health`))).ok });
  if (pathname.startsWith('/api/') && (!signedIn || req.headers['x-birt-ai-key'])) {
    return sendJson(res, 401, { ok: false, code: 'SIGN_IN', error: SIGN_IN_TEXT });
  }
  if (!pathname.startsWith('/api/') && !signedIn && !path.extname(pathname)) return sendSignInPage(req, res);

  if (pathname === '/api/settings/terminal') {
    if (req.method === 'POST') {
      if (!req.headers.origin) return sendJson(res, 403, { ok: false, error: 'Origin not allowed' });
      const { on } = await readJson(req);
      saveTerminalOn(on);
      if (!on) terminal.stop();
    }
    const on = readTerminalOn();
    return sendJson(res, 200, { ok: true, on, installed: !on || loadPty() !== null });
  }
  if (req.method === 'POST' && pathname.startsWith('/api/terminal/')) {
    try {
      const answer = await terminal.handle(pathname.slice('/api/terminal/'.length), { origin: req.headers.origin, body: await readJson(req), res });
      return answer && sendJson(res, 200, { ok: true, ...answer });
    } catch (err) {
      return sendJson(res, err.status || 500, { ok: false, error: err.message });
    }
  }

  if (req.method === 'GET' && pathname === '/api/settings/context') {
    const { searchParams } = new URL(req.url, 'http://localhost');
    const mode = ['help', 'app'].includes(searchParams.get('mode')) ? searchParams.get('mode') : 'report';
    return sendJson(res, 200, { ok: true, ...(await describeContext(mode, searchParams.get('lang') === 'fr' ? 'fr' : 'en', searchParams.get('eclipseTerms') !== 'off')) });
  }
  if (pathname === '/api/settings/ai') {
    if (req.method === 'POST') {
      const change = await readJson(req);
      const allowed = ['reportLevel', 'externalLevel', 'appMode'];
      if ('instructions' in change) saveInstructions(change.instructions);
      aiSettings = ownSettings(saveAiSettings(Object.fromEntries(Object.entries(change).filter(([k]) => allowed.includes(k)))));
      gate.levelChanged();
    }
    return sendJson(res, 200, { ok: true, ...aiSettings, instructions: readInstructions() });
  }
  // What is left of the subscriptions, asked to each program of the agent. `?agent=` for one, `?fresh=1` to ask again.
  if (req.method === 'GET' && pathname === '/api/settings/quota') {
    const query = url.searchParams;
    const asked = PROVIDERS.filter((p) => p.bin && (!query.has('agent') || p.id === query.get('agent')));
    const agents = await Promise.all(asked.map(async (p) => ({
      label: p.label,
      ...(hasQuota(p.id) ? await quotaOf(p.id, p.bin, agentEnvironment(p.id, process.env), query.get('fresh') === '1') : { id: p.id, state: 'none', plan: '', windows: [], at: Date.now() }),
    })));
    return sendJson(res, 200, { ok: true, agents });
  }
  if (await handleVersions(req, res, url)) return;
  if (req.method === 'GET' && pathname === '/api/settings/storage') {
    return sendJson(res, 200, { ok: true, folder: HOME, items: storedFiles() });
  }
  if (req.method === 'GET' && pathname === '/api/settings/usage') {
    const usage = readUsage();
    return sendJson(res, 200, { ok: true, agents: PROVIDERS.filter((p) => usage[p.id]).map((p) => ({ id: p.id, label: p.label, ...usage[p.id] })) });
  }

  if (req.method === 'POST' && pathname === '/api/chat/approve') {
    const { id, decision } = await readJson(req);
    return sendJson(res, 200, { ok: gate.answer(id, decision) });
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
    fileWatch.again();
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/notify') {
    const raw = (await readBody(req)).toString('utf8');
    const payload = raw ? JSON.parse(raw) : {};
    broadcast('report-updated', payload);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/selection') {
    if (req.method === 'GET') {
      return sendJson(res, 200, { selectedElementId });
    }
    if (req.method === 'POST') {
      const raw = (await readBody(req)).toString('utf8');
      const body = raw ? JSON.parse(raw) : {};
      selectedElementId = body.selectedElementId ?? null;
      return sendJson(res, 200, { ok: true, selectedElementId });
    }
  }

  if (pathname === '/api/ai-setup') {
    if (req.method === 'POST') {
      const { action } = await readJson(req);
      if (action === 'install') void setup.install();
      if (action === 'stop') setup.stop();
    }
    const free = getProvider('opencode').defaultModel || undefined;
    return sendJson(res, 200, {
      ok: true, ...setup.state(),
      model: free && { id: free, label: getProvider('opencode').models.find((m) => m.id === free)?.label ?? free, private: PRIVATE_FREE.includes(free) },
      agents: ['claude', 'copilot'].map((id) => ({ id, label: getProvider(id).label, installed: Boolean(getProvider(id).bin), canInstall: Boolean(INSTALL[id]) })),
    });
  }
  if (req.method === 'GET' && pathname === '/api/chat/providers') {
    const refresh = url.searchParams.get('refresh') === '1';
    // Each CLI lookup has its own 8 s timeout
    await discoverCliModels(refresh);
    const problems = new Map(await Promise.all(PROVIDERS.filter((p) => p.bin).map(async (p) => [p.id, await checkLock(p.id, p.bin)])));
    return sendJson(res, 200, {
      providers: PROVIDERS.map((p) => ({
        id: p.id,
        label: p.label,
        available: Boolean(p.bin),
        bin: p.bin,
        defaultModel: p.defaultModel || '',
        models: (p.models || []).map((m) => ({
          id: m.id,
          label: m.label,
          ...(m.group ? { group: m.group } : {}),
          ...(m.efforts ? { efforts: m.efforts } : {}),
          ...(m.free ? { free: true } : {}),
          ...(m.pictures === false ? { pictures: false } : {}),
          ...(p.id === 'opencode' ? { source: openCodeSource(m) } : {}),
        })),
        efforts: p.efforts || [],
        ...(p.setupHint ? { setupHint: p.setupHint } : {}),
        ...(p.sources ? { sources: p.sources } : {}),
        ...(p.terminalOnly ? { terminalOnly: true } : {}),
        // Hidden: BIRT Studio cannot promise that it stays away from the files and the terminal
        ...(problems.get(p.id) ? { hidden: problems.get(p.id) } : {}),
        ...(APP_AGENTS.includes(p.id) ? { appMode: true } : {}),
        ...(PICTURE_AGENTS.includes(p.id) ? { pictures: true } : {}),
        ...(WEB_AGENTS.includes(p.id) ? { web: true } : {}),
      })),
      mcpCommand: `${process.execPath} ${MCP_SCRIPT}`,
    });
  }

  if (await handleFolders(req, res, url)) return;
  if (await handleConnections(req, res, pathname)) return;
  if (await handleTemplates(req, res, pathname)) return;
  if (pathname === '/api/fonts/library') {
    if (req.method === 'GET') return sendJson(res, 200, { ok: true, ...fontLibrary.list() });
    const { action, id } = await readJson(req);
    if (!['install', 'remove'].includes(action)) return sendJson(res, 400, { ok: false, error: 'Unknown action' });
    try {
      return sendJson(res, 200, { ok: true, ...(await fontLibrary[action](id)), ...fontLibrary.list() });
    } catch (err) {
      return sendJson(res, 400, { ok: false, code: err.code || 'FONT_DISK', error: err.message });
    }
  }
  // Loaded by the browser itself, for the visual and the HTML preview
  if (req.method === 'GET' && pathname.startsWith('/api/fonts/file/')) {
    const file = fontLibrary.fileOf(...pathname.slice('/api/fonts/file/'.length).split('/'));
    if (!file) return sendJson(res, 404, { ok: false, error: 'Unknown font' });
    res.writeHead(200, { 'Content-Type': 'font/ttf', 'Cache-Control': 'private, max-age=3600' });
    return res.end(readFileSync(file));
  }

  if (pathname === '/api/annotations') {
    const report = new URL(req.url, 'http://localhost').searchParams.get('report') || '';
    if (!path.isAbsolute(report)) return sendJson(res, 400, { ok: false, error: 'Report missing' });
    if (req.method === 'GET') return sendJson(res, 200, { notes: readNotes(report) });
    if (req.method !== 'PUT') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    try {
      return sendJson(res, 200, { notes: saveNotes(report, (await readJson(req)).notes) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/voice' || pathname.startsWith('/api/voice/')) return await handleVoice(voice, { req, res, url, readBody, sendJson });

  if (pathname === '/api/chat/files') {
    try {
      if (req.method === 'GET') {
        const query = url.searchParams;
        const found = attachments.part(query.get('chat'), query.get('id'), query.get('part'));
        if (!found) return sendJson(res, 404, { ok: false, code: 'gone', error: 'File gone' });
        res.writeHead(200, { 'Content-Type': found.type, 'Content-Length': found.data.length, 'Cache-Control': 'no-store' });
        return res.end(found.data);
      }
      const body = JSON.parse((await readBody(req, MAX_BODY)).toString('utf8'));
      if (req.method === 'POST') return sendJson(res, 200, { ok: true, file: attachments.add(body) });
      if (req.method !== 'DELETE') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      if (body.chat) attachments.remove(body.chat);
      else attachments.sweep(body);
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, err.status || 400, { ok: false, code: err.code, error: err.message });
    }
  }

  if (pathname.startsWith('/api/chat')) {
    try {
      if (req.method === 'POST' && pathname === '/api/chat/open-terminal') return await handleOpenTerminal(req, res);
      if (req.method === 'POST' && pathname === '/api/chat') return await handleChat(req, res);
      if (req.method === 'POST' && pathname === '/api/chat/test') return await handleChatTest(req, res);
      if (req.method === 'POST' && pathname === '/api/chat/review') return await handleReview(req, res);
      if (req.method === 'POST' && pathname === '/api/chat/app-rollback') return await handleAppRollback(req, res);
      if (req.method === 'POST' && pathname === '/api/chat/dry-run') {
        const plan = await planChat(await readJson(req));
        plan.release();
        const args = plan.args.map((a) => (a === plan.prompt ? '<prompt>' : a));
        return sendJson(res, 200, { ok: true, provider: plan.prov.id, mode: plan.mode, cwd: plan.cwd, args, files: plan.files, prompt: plan.prompt });
      }
      // The question before the web: the answer is kept here, for this conversation and this report. Without one: what it is now
      if (req.method === 'POST' && pathname === '/api/chat/web') {
        const { chat, answer, rule } = await readJson(req);
        const { mark } = await reportMark(daemonFetch);
        const given = answer === undefined ? webChats.answerOf(chat, mark) : webChats.setAnswer(chat, { answer, rule }, mark);
        return sendJson(res, 200, { ok: true, answer: given && { answer: given.answer, rule: given.rule }, used: webChats.hasUsed(chat) });
      }
      if (req.method === 'POST' && pathname === '/api/chat/stop') {
        const turn = runningTurns.get((await readJson(req)).turnId);
        if (turn) stopTurn(turn);
        return sendJson(res, 200, { ok: Boolean(turn) });
      }
      if (pathname === '/api/chat/report-changes') {
        try {
          if (req.method === 'GET') return sendJson(res, 200, { ok: true, runs: turnChanges.comparison(url.searchParams.get('turnId')) });
          const snapshot = await turnChanges.revert((await readJson(req)).turnId);
          broadcast('report-updated', { reason: 'revert' });
          return sendJson(res, 200, snapshot);
        } catch (err) {
          return sendJson(res, err.code ? 409 : 400, { ok: false, error: err.message, code: err.code });
        }
      }
      if (req.method === 'GET' && pathname === '/api/chat/app-changes') {
        const turn = appTurns.get(url.searchParams.get('turnId'));
        if (!turn) return sendJson(res, 404, { ok: false, error: 'Unknown AI turn' });
        return sendJson(res, 200, await turn.card);
      }
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === 'POST' && pathname === '/api/open-pdf') return await handleOpenPdf(req, res, url);

  // Proxy all other /api/* requests to Java BIRT daemon
  if (pathname.startsWith('/api/')) {
    try {
      let body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : undefined;
      if (req.method === 'POST' && /^\/api\/(render|data\/dataset|data\/parameter-choices)/.test(pathname)) {
        body = JSON.stringify(connections.withConnection(pathname, JSON.parse(String(body) || '{}'), await openReport(), 'page'));
      }
      const send = async () => {
        const answer = await daemonFetch(`${pathname}${url.search}`, {
          method: req.method,
          headers: {
            ...(body && { 'Content-Type': req.headers['content-type'] || 'application/json' }),
            // The report the page means: the daemon refuses a change when another one is open
            ...(req.headers['x-birt-report'] && { 'X-Birt-Report': req.headers['x-birt-report'] }),
          },
          body,
        }, pathname === '/api/render' ? patientFetch : fetch); // A long render is stopped by the user, not by a clock
        return [answer, Buffer.from(await answer.arrayBuffer())];
      };
      const changes = req.method !== 'GET' && !NO_CHANGE.test(pathname);
      const [upstream, buf] = await (changes ? gate.fromPage(send) : send());
      // The other tabs still show the report of before
      if (pathname === '/api/close' && upstream.ok) {
        selectedElementId = null;
        broadcast('report-closed', {});
      }
      if (pathname === '/api/open' && upstream.ok) broadcast('report-opened', {});
      const headers = {
        'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
        'Content-Length': buf.length,
      };
      if (upstream.headers.has('x-render-ms')) headers['X-Render-Ms'] = upstream.headers.get('x-render-ms');
      if (upstream.headers.has('x-render-errors')) headers['X-Render-Errors'] = upstream.headers.get('x-render-errors');
      if (upstream.headers.has('x-render-problems')) headers['X-Render-Problems'] = upstream.headers.get('x-render-problems');
      if (upstream.headers.has('x-render-missing-fonts')) headers['X-Render-Missing-Fonts'] = upstream.headers.get('x-render-missing-fonts');
      if (upstream.headers.has('x-render-phase')) headers['X-Render-Phase'] = upstream.headers.get('x-render-phase');
      if (upstream.headers.has('x-render-map')) headers['X-Render-Map'] = upstream.headers.get('x-render-map');
      res.writeHead(upstream.status, headers);
      return res.end(buf);
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: `BIRT daemon unreachable (${DAEMON_URL}): ${err.message}` });
    }
  }

  // Serve built static frontend in production
  if (existsSync(DIST_DIR)) {
    let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!statSync(filePath, { throwIfNoEntry: false })?.isFile()) filePath = path.join(DIST_DIR, 'index.html');
    const ext = path.extname(filePath);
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
    sendJson(res, 400, { ok: false, error: err.message });
  });
});

server.listen(PORT, '127.0.0.1', () => {
  writeExternalKey(PORT, externalKey);
  setTimeout(() => void versions.sweep().catch(() => {}), 60_000).unref();
  const found = PROVIDERS.filter((p) => p.bin).map((p) => p.id).join(', ');
  console.log(`[birt-bridge] Listening on http://127.0.0.1:${PORT} -> daemon ${DAEMON_URL}`);
  console.log(`[birt-bridge] Available CLIs (${PROVIDERS.filter((p) => p.bin).length}/${PROVIDERS.length}): ${found || 'none'}`);
  console.log(`[birt-bridge] MCP stdio server: node ${MCP_SCRIPT}`);
});
