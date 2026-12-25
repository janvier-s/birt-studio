#!/usr/bin/env node
import http from 'node:http';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {
  OPENCODE_SETUP_HINT,
  buildCommand,
  buildPrompt,
  classifyCliError,
  describeOpenCodeSources,
  explainCliError,
  openCodeSource,
  pickOpenCodeDefaultModel,
} from './ai-plan.mjs';
import { sortOpenCodeModels } from './model-ranking.mjs';
import { diffSnapshots, disposeSnapshot, rollbackSnapshot, takeSnapshot } from './app-snapshot.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MCP_SCRIPT = path.join(__dirname, 'mcp-stdio.mjs');
const DIST_DIR = process.env.BIRT_WEB_DIST || path.join(ROOT, 'web', 'dist');
// Repository edited by the AI "Edit App" mode
const APP_ROOT = process.env.BIRT_APP_ROOT || ROOT;

const PORT = Number(process.env.BIRT_BRIDGE_PORT || 4171);
const DAEMON_URL = process.env.BIRT_DAEMON_URL || 'http://127.0.0.1:4170';

let selectedElementId = null;
const sseClients = new Set();

function findBin(...names) {
  for (const name of names) {
    const candidates = [
      path.join(os.homedir(), '.local', 'bin', name),
      `/opt/homebrew/bin/${name}`,
      `/usr/local/bin/${name}`,
      path.join(os.homedir(), '.bun', 'bin', name),
    ];
    for (const c of candidates) {
      if (existsSync(c)) return c;
    }
    try {
      const found = execFileSync('which', [name], { encoding: 'utf8' }).trim();
      if (found) return found;
    } catch {
      // continue
    }
  }
  return null;
}

const EFFORT_ORDER = ['none', 'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

const PROVIDERS = [
  {
    id: 'claude',
    label: 'Claude Code',
    bin: findBin('claude'),
    models: [
      { id: 'sonnet', label: 'Claude Sonnet (latest)' },
      { id: 'opus', label: 'Claude Opus (latest)' },
      { id: 'haiku', label: 'Claude Haiku (latest)' },
    ],
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  },
  {
    id: 'codex',
    label: 'OpenAI Codex',
    bin: findBin('codex'),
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
    bin: findBin('agy', 'antigravity'),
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
    bin: findBin('vibe', 'mistral'),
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
    bin: findBin('copilot'),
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
    bin: process.env.BIRT_CLI_OPENCODE || findBin('opencode'),
    // Filled only from `opencode models`: never list a model the CLI does not serve
    models: [],
    efforts: ['low', 'medium', 'high', 'max'],
  },
  {
    id: 'kilocode',
    label: 'Kilo Code',
    bin: findBin('kilocode', 'kilo'),
    models: [],
    efforts: ['minimal', 'low', 'medium', 'high', 'max'],
  },
  {
    id: 'freebuff',
    label: 'Freebuff',
    bin: process.env.BIRT_CLI_FREEBUFF || findBin('freebuff'),
    // Freebuff only has a full-screen terminal UI: it cannot answer a piped prompt
    terminalOnly: true,
    models: [],
    efforts: [],
  },
];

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
    execFile(bin, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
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
        ...(Array.isArray(details.variants) ? { efforts: details.variants.map((v) => v.id) } : {}),
      };
    });
  }
  return models;
}

let discoveryPromise = null;
function discoverCliModels(force = false) {
  if (discoveryPromise && !force) return discoveryPromise;
  const tasks = [];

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
      execModelsAsync(oc.bin, ['models']).then(async (serviceOut) => {
        // Fall back to a private server when OpenCode's background service does not answer
        const out = serviceOut || (await execModelsAsync(oc.bin, ['models', '--standalone']));
        const listed = parseSlashModels(out, false).map((m) =>
          // Good enough when the price catalog is unavailable
          m.group === 'opencode' && /-free$|\/big-pickle$/.test(m.id) ? { ...m, free: true } : m,
        );
        oc.models = sortOpenCodeModels(listed.length > 0 ? await addOpenCodeDetails(oc.bin, listed) : listed);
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

function prepareAgentWorkspace(mode) {
  // One folder per bridge and mode: concurrent sessions must not share an MCP config
  const agentDir = path.join(os.tmpdir(), `birt-studio-agent-${PORT}`, mode);
  mkdirSync(agentDir, { recursive: true });

  const mcpEntry = {
    command: process.execPath,
    args: [MCP_SCRIPT],
    env: {
      BIRT_DAEMON_URL: DAEMON_URL,
      BIRT_BRIDGE_URL: `http://127.0.0.1:${PORT}`,
      ...(mode === 'help' ? { BIRT_READ_ONLY: '1' } : {}),
    },
  };

  // Standard MCP JSON (Claude, Copilot)
  const mcpJsonPath = path.join(agentDir, 'mcp.json');
  writeFileSync(mcpJsonPath, JSON.stringify({ mcpServers: { 'birt-studio': mcpEntry } }, null, 2));

  // OpenCode & Kilo Code project config
  const opencodeJsonPath = path.join(agentDir, 'opencode.json');
  writeFileSync(
    opencodeJsonPath,
    JSON.stringify(
      {
        $schema: 'https://opencode.ai/config.json',
        mcp: {
          'birt-studio': {
            type: 'local',
            command: [process.execPath, MCP_SCRIPT],
            environment: mcpEntry.env,
            enabled: true,
          },
        },
      },
      null,
      2,
    ),
  );

  return { agentDir, mcpJsonPath, mcpEntry };
}

const shellQuote = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);

// Opens a terminal on a fixed command: the agent itself (terminal-only agents) or its sign-in
async function handleOpenTerminal(req, res) {
  const { provider, action, dryRun } = await readJson(req);
  const prov = getProvider(provider);
  let args;
  if (action === 'login') args = LOGIN_ARGS[prov?.id];
  const { agentDir, mcpEntry } = prepareAgentWorkspace('report');
  if (action === 'chat' && prov?.terminalOnly) {
    mkdirSync(path.join(agentDir, '.agents'), { recursive: true });
    writeFileSync(
      path.join(agentDir, '.agents', 'mcp.json'),
      JSON.stringify({ mcpServers: { 'birt-studio': mcpEntry } }, null, 2),
    );
    args = ['--cwd', agentDir, '--trust-agents'];
  }
  if (!prov?.bin || !args) return sendJson(res, 400, { ok: false, error: 'Unknown agent or action' });

  const command = [prov.bin, ...args].map(shellQuote).join(' ');
  const script = path.join(agentDir, `${prov.id}-${action}.command`);
  writeFileSync(script, `#!/bin/sh\ncd ${shellQuote(agentDir)}\n${command}\n`);
  chmodSync(script, 0o755);
  const opened =
    !dryRun &&
    process.platform === 'darwin' &&
    (await new Promise((resolve) => execFile('open', [script], (err) => resolve(!err))));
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

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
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

const stripAnsi = (s) => s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '');

async function describeOpenReport() {
  let context = '';
  try {
    const repRes = await fetch(`${DAEMON_URL}/api/report`);
    if (!repRes.ok) return context;
    const rep = await repRes.json();
    context += `Open BIRT report: ${rep.path} (units: ${rep.units || 'default'})\n`;
    if (selectedElementId == null) return context;
    const elRes = await fetch(`${DAEMON_URL}/api/element/${selectedElementId}`);
    if (!elRes.ok) return context;
    const el = await elRes.json();
    const setProps = (el.properties || [])
      .filter((p) => p.isLocal)
      .map((p) => `${p.name}=${JSON.stringify(p.value)}`)
      .join(', ');
    context += `Currently selected element in Visual Builder: id=${el.id}, type=${el.type}, name=${el.name || '(unnamed)'}. Local properties: ${setProps || 'none'}.\n`;
  } catch {
    // Daemon may not have a report open
  }
  return context;
}

const terminalOnlyMessage = (prov, lang) =>
  lang === 'fr'
    ? `${prov.label} ne fonctionne que dans un terminal et ne peut pas répondre dans ce panneau.`
    : `${prov.label} only works in a terminal and cannot answer in this panel.`;

// Resolves a chat request into everything needed to spawn the CLI
async function planChat(body, { rawPrompt } = {}) {
  const prov = getProvider(body.provider || 'claude');
  if (!prov?.bin) throw new Error(`CLI provider not installed: ${body.provider}`);
  const mode = ['report', 'help', 'app'].includes(body.mode) ? body.mode : 'report';
  const lang = body.lang === 'fr' ? 'fr' : 'en';
  if (prov.terminalOnly) throw new Error(terminalOnlyMessage(prov, lang));
  const model = typeof body.model === 'string' ? body.model.trim() : '';
  const effort = typeof body.effort === 'string' ? body.effort.trim() : '';
  if (prov.id === 'opencode' && !model) {
    await discoverCliModels();
    if (!prov.defaultModel) {
      throw new Error(lang === 'fr' ? 'Choisissez un modèle OpenCode dans la liste.' : 'Pick an OpenCode model from the list.');
    }
  }

  const { agentDir, mcpJsonPath, mcpEntry } = prepareAgentWorkspace(mode);
  const cwd = mode === 'app' ? APP_ROOT : agentDir;
  const prompt =
    rawPrompt ||
    buildPrompt({
      mode,
      lang,
      message: body.message,
      history: Array.isArray(body.history) ? body.history : [],
      context: mode === 'app' ? '' : await describeOpenReport(),
      root: APP_ROOT,
      port: PORT,
    });
  const { args, stdin } = buildCommand({ prov, model, effort, mode, prompt, cwd, mcpEntry, mcpJsonPath });
  return { prov, mode, lang, model, effort, cwd, prompt, args, stdin };
}

function spawnPlan(plan) {
  const child = spawn(plan.prov.bin, plan.args, {
    cwd: plan.cwd,
    env: {
      ...process.env,
      BIRT_DAEMON_URL: DAEMON_URL,
      BIRT_BRIDGE_URL: `http://127.0.0.1:${PORT}`,
      NO_COLOR: '1',
    },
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
  if (!turn.child) return;
  turn.child.kill('SIGTERM');
  setTimeout(() => {
    if (turn.child.exitCode === null && turn.child.signalCode === null) turn.child.kill('SIGKILL');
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

async function finishAppTurn(turnId, turn) {
  turn.after = await takeSnapshot(APP_ROOT);
  const files = await diffSnapshots(turn.before, turn.after);
  const touches = (dir) => files.some((f) => f.path.startsWith(dir));
  return {
    turnId,
    files,
    areas: { web: touches('web/'), server: touches('server/'), daemon: touches('daemon/') },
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

  let plan;
  let appTurn = null;
  let child;
  const turn = { child: null, stopped: false };
  runningTurns.set(turnId, turn);
  try {
    plan = await planChat(body);
    if (plan.mode === 'app') appTurn = { before: await takeSnapshot(APP_ROOT), after: null, card: null };
    if (turn.stopped || res.destroyed) {
      runningTurns.delete(turnId);
      disposeSnapshot(appTurn?.before);
      return res.destroyed ? undefined : endStoppedTurn(res);
    }
    child = spawnPlan(plan);
  } catch (err) {
    runningTurns.delete(turnId);
    disposeSnapshot(appTurn?.before);
    return sendJson(res, 400, { ok: false, error: err.message });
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

  let stderrBuf = '';
  let finished = false;
  // Decoded as a stream: a chunk can end in the middle of an accented letter
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    const clean = stripAnsi(chunk);
    if (clean) emit('chunk', { text: clean });
  });
  child.stderr.on('data', (chunk) => {
    stderrBuf += stripAnsi(chunk);
  });
  child.on('error', (err) => {
    stderrBuf += err.message;
  });
  child.on('close', async (code, signal) => {
    finished = true;
    runningTurns.delete(turnId);
    if (code !== 0 && !signal && !turn.stopped) {
      emit('error', { message: explainCliError(stderrBuf, code, plan.lang) });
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
    // Always refresh the UI in report mode in case the CLI edited via REST curl
    if (plan.mode === 'report') broadcast('report-updated', { reason: `chat:${plan.prov.id}` });
    emit('done', { code });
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

  await discoverCliModels(true);
  if (prov.setupHint) return fail('No OpenCode model available', prov.setupHint);
  if (!body.live) {
    const version = await execModelsAsync(prov.bin, ['--version']);
    if (!version.trim()) return fail(`${prov.label} did not answer`);
    return sendJson(res, 200, { ok: true, ms: Date.now() - started, version: version.trim().split('\n')[0] });
  }

  let child;
  try {
    child = spawnPlan(await planChat({ ...body, mode: 'help' }, { rawPrompt: 'Reply with exactly: OK' }));
  } catch (err) {
    return fail(err.message);
  }
  let out = '';
  let errOut = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { errOut += c; });
  const timer = setTimeout(() => child.kill('SIGTERM'), 60000);
  child.on('error', (err) => { errOut += err.message; });
  child.on('close', (code, signal) => {
    clearTimeout(timer);
    if (signal) return fail('No answer after 60 s');
    const reply = stripAnsi(out).trim();
    if (code !== 0 || !reply) {
      const text = stripAnsi(errOut);
      return fail(explainCliError(text, code, body.lang), undefined, classifyCliError(text));
    }
    return sendJson(res, 200, { ok: true, ms: Date.now() - started, reply: reply.slice(-200) });
  });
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
  res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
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

  if (req.method === 'GET' && pathname === '/api/chat/providers') {
    const refresh = url.searchParams.get('refresh') === '1';
    // Each CLI lookup has its own 8 s timeout
    await discoverCliModels(refresh);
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
          ...(p.id === 'opencode' ? { source: openCodeSource(m) } : {}),
        })),
        efforts: p.efforts || [],
        ...(p.setupHint ? { setupHint: p.setupHint } : {}),
        ...(p.sources ? { sources: p.sources } : {}),
        ...(p.terminalOnly ? { terminalOnly: true } : {}),
      })),
      mcpCommand: `${process.execPath} ${MCP_SCRIPT}`,
    });
  }

  if (pathname.startsWith('/api/chat')) {
    try {
      if (req.method === 'POST' && pathname === '/api/chat/open-terminal') return await handleOpenTerminal(req, res);
      if (req.method === 'POST' && pathname === '/api/chat') return await handleChat(req, res);
      if (req.method === 'POST' && pathname === '/api/chat/test') return await handleChatTest(req, res);
      if (req.method === 'POST' && pathname === '/api/chat/app-rollback') return await handleAppRollback(req, res);
      if (req.method === 'POST' && pathname === '/api/chat/dry-run') {
        const plan = await planChat(await readJson(req));
        const args = plan.args.map((a) => (a === plan.prompt ? '<prompt>' : a));
        return sendJson(res, 200, { ok: true, provider: plan.prov.id, mode: plan.mode, cwd: plan.cwd, args, prompt: plan.prompt });
      }
      if (req.method === 'POST' && pathname === '/api/chat/stop') {
        const turn = runningTurns.get((await readJson(req)).turnId);
        if (turn) stopTurn(turn);
        return sendJson(res, 200, { ok: Boolean(turn) });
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

  // Proxy all other /api/* requests to Java BIRT daemon
  if (pathname.startsWith('/api/')) {
    try {
      const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : undefined;
      const upstream = await fetch(`${DAEMON_URL}${pathname}${url.search}`, {
        method: req.method,
        headers: body ? { 'Content-Type': req.headers['content-type'] || 'application/json' } : undefined,
        body,
      });
      const buf = Buffer.from(await upstream.arrayBuffer());
      const headers = {
        'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
        'Content-Length': buf.length,
      };
      if (upstream.headers.has('x-render-ms')) headers['X-Render-Ms'] = upstream.headers.get('x-render-ms');
      if (upstream.headers.has('x-render-errors')) headers['X-Render-Errors'] = upstream.headers.get('x-render-errors');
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
  const found = PROVIDERS.filter((p) => p.bin).map((p) => p.id).join(', ');
  console.log(`[birt-bridge] Listening on http://127.0.0.1:${PORT} -> daemon ${DAEMON_URL}`);
  console.log(`[birt-bridge] Available CLIs (${PROVIDERS.filter((p) => p.bin).length}/${PROVIDERS.length}): ${found || 'none'}`);
  console.log(`[birt-bridge] MCP stdio server: node ${MCP_SCRIPT}`);
});
