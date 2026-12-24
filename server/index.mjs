#!/usr/bin/env node
import http from 'node:http';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MCP_SCRIPT = path.join(__dirname, 'mcp-stdio.mjs');
const DIST_DIR = path.join(ROOT, 'web', 'dist');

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
    label: 'Antigravity (agy)',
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
    bin: findBin('opencode'),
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
    bin: findBin('freebuff'),
    models: [],
    efforts: [],
  },
];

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
      const m = token.match(/^(.*)-(none|off|minimal|low|medium|high|xhigh)$/i);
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
    } else if (!isKilo && parts.length >= 3 && parts[0] === 'openrouter') {
      group = `openrouter / ${parts[1].replace(/^~/, '')}`;
      label = parts.slice(2).join('/');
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

  // Prioritize opencode-go models first, then deepseek, then alphabetical by group/label
  if (!isKilo) {
    const rankGroup = (g) => {
      const gl = String(g || '').toLowerCase();
      if (gl === 'opencode-go' || gl.startsWith('opencode-go')) return 0;
      if (gl === 'opencode' || gl.startsWith('opencode')) return 1;
      if (gl.includes('deepseek')) return 2;
      if (gl === 'openai') return 3;
      if (gl === 'mistral') return 4;
      return 5;
    };
    list.sort((a, b) => {
      const ra = rankGroup(a.group);
      const rb = rankGroup(b.group);
      if (ra !== rb) return ra - rb;
      const gCmp = String(a.group || '').localeCompare(String(b.group || ''));
      if (gCmp !== 0) return gCmp;
      // Put deepseek-1214 models right at the top of their group
      const a1214 = a.id.includes('1214') && !a.id.endsWith(':tee') ? 0 : 1;
      const b1214 = b.id.includes('1214') && !b.id.endsWith(':tee') ? 0 : 1;
      if (a1214 !== b1214) return a1214 - b1214;
      return a.label.localeCompare(b.label);
    });
  }

  return list;
}

function pickOpenCodeDefaultModel(models) {
  if (!Array.isArray(models) || models.length === 0) return '';
  return (
    models.find((m) => m.id.toLowerCase().includes('opencode-go') && m.id.includes('1214') && !m.id.endsWith(':tee'))?.id ||
    models.find((m) => m.id.toLowerCase().includes('deepseek') && m.id.includes('1214') && !m.id.endsWith(':tee'))?.id ||
    models.find((m) => m.id.includes('1214'))?.id ||
    ''
  );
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
      execModelsAsync(oc.bin, ['models']).then((out) => {
        const parsed = parseSlashModels(out, false);
        if (parsed.length > 0) {
          oc.models = parsed;
          oc.defaultModel = pickOpenCodeDefaultModel(parsed);
        }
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

function prepareAgentWorkspace() {
  const agentDir = path.join(os.tmpdir(), 'birt-studio-agent');
  mkdirSync(agentDir, { recursive: true });

  const mcpStdioEntry = {
    command: process.execPath,
    args: [MCP_SCRIPT],
    env: {
      BIRT_DAEMON_URL: DAEMON_URL,
      BIRT_BRIDGE_URL: `http://127.0.0.1:${PORT}`,
    },
  };

  // Standard MCP JSON (Claude, Copilot, Freebuff)
  const mcpJsonPath = path.join(agentDir, 'mcp.json');
  writeFileSync(mcpJsonPath, JSON.stringify({ mcpServers: { 'birt-studio': mcpStdioEntry } }, null, 2));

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
            environment: mcpStdioEntry.env,
            enabled: true,
          },
        },
      },
      null,
      2,
    ),
  );

  return { agentDir, mcpJsonPath, mcpStdioEntry };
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
    'Access-Control-Allow-Origin': '*',
    'Content-Length': buf.length,
  });
  res.end(buf);
}

async function handleChat(req, res) {
  const raw = (await readBody(req)).toString('utf8');
  const body = raw ? JSON.parse(raw) : {};
  const {
    provider: providerId = 'claude',
    model: rawModel = '',
    effort: rawEffort = '',
    message = '',
    history = [],
    lang = 'en',
  } = body;
  const model = typeof rawModel === 'string' ? rawModel.trim() : '';
  const effort = typeof rawEffort === 'string' ? rawEffort.trim() : '';

  if (!message.trim()) {
    return sendJson(res, 400, { ok: false, error: 'Message is required' });
  }

  const prov = getProvider(providerId);
  if (!prov || !prov.bin) {
    return sendJson(res, 400, { ok: false, error: `CLI provider not installed: ${providerId}` });
  }

  let contextHeader = '';
  try {
    const repRes = await fetch(`${DAEMON_URL}/api/report`);
    if (repRes.ok) {
      const rep = await repRes.json();
      contextHeader += `Open BIRT report: ${rep.path} (units: ${rep.units || 'default'})\n`;
      if (selectedElementId != null) {
        const elRes = await fetch(`${DAEMON_URL}/api/element/${selectedElementId}`);
        if (elRes.ok) {
          const el = await elRes.json();
          const setProps = (el.properties || [])
            .filter((p) => p.isLocal)
            .map((p) => `${p.name}=${JSON.stringify(p.value)}`)
            .join(', ');
          contextHeader += `Currently selected element in Visual Builder: id=${el.id}, type=${el.type}, name=${el.name || '(unnamed)'}. Local properties: ${setProps || 'none'}.\n`;
        }
      }
    }
  } catch {
    // Daemon may not have a report open
  }

  const historyText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const langHint = lang === 'fr' ? 'Reply in French.' : 'Reply in English.';
  const fullPrompt = [
    `You are the built-in BIRT Studio AI assistant. ${langHint}`,
    'Prefer using the `birt-studio` MCP tools (`birt_get_state`, `birt_get_element`, `birt_rename_element`, `birt_batch_rename`, `birt_set_property`, `birt_mutate_structure`, `birt_add_element`, `birt_move_element`, `birt_duplicate_element`, `birt_table_op`, `birt_delete_element`, `birt_render_preview`, `birt_undo`, `birt_save`) so the live Visual Builder, undo stack, and Preview update immediately. When renaming multiple elements, always use `birt_batch_rename` in one call.',
    `If MCP tools are unavailable in this CLI session, you may call the live BIRT Studio REST API directly with curl at http://127.0.0.1:${PORT}/api (e.g. GET /api/report, GET /api/element/{id}, POST /api/element/{id}/property, POST /api/element/{id}/rename, POST /api/elements/rename-batch, POST /api/notify).`,
    'Keep replies concise and list exact element IDs and properties changed.',
    contextHeader,
    historyText ? `Recent conversation:\n${historyText}\n` : '',
    `User request: ${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });

  const emit = (type, data) => {
    res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const { agentDir, mcpJsonPath, mcpStdioEntry } = prepareAgentWorkspace();
  const env = {
    ...process.env,
    BIRT_DAEMON_URL: DAEMON_URL,
    BIRT_BRIDGE_URL: `http://127.0.0.1:${PORT}`,
    NO_COLOR: '1',
  };

  const runMeta = [model, effort].filter(Boolean).join(' · ');
  emit('status', { text: `Running ${prov.label}${runMeta ? ` (${runMeta})` : ''}...` });

  let child;
  let pipePromptToStdin = false;

  switch (prov.id) {
    case 'claude': {
      const args = [
        '-p',
        fullPrompt,
        '--mcp-config',
        mcpJsonPath,
        '--strict-mcp-config',
        '--allowedTools',
        'mcp__birt-studio__*',
        '--output-format',
        'text',
      ];
      if (model) args.push('--model', model);
      if (effort) args.push('--effort', effort);
      child = spawn(prov.bin, args, { cwd: agentDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      break;
    }

    case 'codex': {
      const args = [
        'exec',
        '--skip-git-repo-check',
        '-c',
        `mcp_servers.birt_studio.command="${process.execPath}"`,
        '-c',
        `mcp_servers.birt_studio.args=["${MCP_SCRIPT}"]`,
      ];
      if (model) args.push('--model', model);
      if (effort) args.push('--effort', effort);
      args.push(fullPrompt);
      child = spawn(prov.bin, args, { cwd: agentDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      break;
    }

    case 'antigravity': {
      const args = [
        '-p',
        fullPrompt,
        '--output-format',
        'text',
        '--mode',
        'accept-edits',
        '--dangerously-skip-permissions',
      ];
      const modelEntry = (prov.models || []).find((m) => m.id === model);
      if (modelEntry?.variants) {
        const concrete =
          (effort && modelEntry.variants[effort]) ||
          modelEntry.variants.high ||
          modelEntry.variants.medium ||
          Object.values(modelEntry.variants)[0];
        if (concrete) args.push('--model', concrete);
      } else {
        if (model) args.push('--model', model);
        if (effort) args.push('--effort', effort);
      }
      child = spawn(prov.bin, args, { cwd: agentDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      break;
    }

    case 'mistral': {
      const args = ['-p', fullPrompt, '--output', 'text', '--auto-approve', '--workdir', agentDir];
      if (model) args.push('--model', model);
      if (effort) args.push('--thinking', effort);
      child = spawn(prov.bin, args, { cwd: agentDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      break;
    }

    case 'copilot': {
      const args = [
        '-p',
        fullPrompt,
        '--additional-mcp-config',
        JSON.stringify({ mcpServers: { 'birt-studio': mcpStdioEntry } }),
        '--allow-all-tools',
      ];
      if (model) args.push('--model', model);
      if (effort) args.push('--reasoning-effort', effort);
      child = spawn(prov.bin, args, { cwd: agentDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      break;
    }

    case 'opencode': {
      const args = ['run', '--auto'];
      const chosenModel = model || prov.defaultModel || '';
      if (chosenModel) {
        const modelEntry = (prov.models || []).find((m) => m.id === chosenModel);
        let spec = chosenModel;
        if (effort && modelEntry?.variants?.[effort]) {
          spec = modelEntry.variants[effort];
        } else if (effort && !chosenModel.includes('#')) {
          spec = `${chosenModel}#${effort}`;
        }
        args.push('--model', spec);
      }
      args.push(fullPrompt);
      child = spawn(prov.bin, args, { cwd: agentDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      break;
    }

    case 'kilocode': {
      const args = ['run'];
      if (model) args.push('--model', model);
      if (effort) args.push('--variant', effort);
      args.push(fullPrompt);
      child = spawn(prov.bin, args, { cwd: agentDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      break;
    }

    case 'freebuff':
      pipePromptToStdin = true;
      child = spawn(
        prov.bin,
        ['--cwd', agentDir, '--trust-agents'],
        { cwd: agentDir, env, stdio: ['pipe', 'pipe', 'pipe'] },
      );
      break;

    default:
      emit('error', { message: `Unsupported provider: ${prov.id}` });
      return res.end();
  }

  if (pipePromptToStdin && child.stdin) {
    child.stdin.write(fullPrompt + '\n');
    child.stdin.end();
  }

  // Strip ANSI escape codes from CLI output for clean chat rendering
  const stripAnsi = (s) => s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '');

  let stderrBuf = '';
  child.stdout.on('data', (chunk) => {
    const clean = stripAnsi(chunk.toString('utf8'));
    if (clean) emit('chunk', { text: clean });
  });
  child.stderr.on('data', (chunk) => {
    stderrBuf += stripAnsi(chunk.toString('utf8'));
  });
  child.on('error', (err) => {
    emit('error', { message: err.message });
    res.end();
  });
  child.on('close', (code) => {
    if (code !== 0 && stderrBuf.trim()) {
      emit('error', { message: stderrBuf.trim().slice(-900) });
    }
    // Always trigger UI refresh in case CLI edited via REST curl
    broadcast('report-updated', { reason: `chat:${prov.id}` });
    emit('done', { code });
    res.end();
  });

  req.on('close', () => {
    if (child && !child.killed) child.kill('SIGTERM');
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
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
    await Promise.race([
      discoverCliModels(refresh),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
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
        })),
        efforts: p.efforts || [],
      })),
      mcpCommand: `${process.execPath} ${MCP_SCRIPT}`,
    });
  }

  if (req.method === 'POST' && pathname === '/api/chat') {
    return handleChat(req, res);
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
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Expose-Headers': 'X-Render-Ms, X-Render-Errors',
        'Content-Length': buf.length,
      };
      if (upstream.headers.has('x-render-ms')) headers['X-Render-Ms'] = upstream.headers.get('x-render-ms');
      if (upstream.headers.has('x-render-errors')) headers['X-Render-Errors'] = upstream.headers.get('x-render-errors');
      res.writeHead(upstream.status, headers);
      return res.end(buf);
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: `BIRT daemon unreachable (${DAEMON_URL}): ${err.message}` });
    }
  }

  // Serve built static frontend in production
  if (existsSync(DIST_DIR)) {
    let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!existsSync(filePath)) filePath = path.join(DIST_DIR, 'index.html');
    const ext = path.extname(filePath);
    const data = readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    return res.end(data);
  }

  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('BIRT Studio bridge running. Start Vite dev server or build web/.');
});

server.listen(PORT, '127.0.0.1', () => {
  const found = PROVIDERS.filter((p) => p.bin).map((p) => p.id).join(', ');
  console.log(`[birt-bridge] Listening on http://127.0.0.1:${PORT} -> daemon ${DAEMON_URL}`);
  console.log(`[birt-bridge] Available CLIs (${PROVIDERS.filter((p) => p.bin).length}/${PROVIDERS.length}): ${found || 'none'}`);
  console.log(`[birt-bridge] MCP stdio server: node ${MCP_SCRIPT}`);
});
