#!/usr/bin/env node
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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

function findBin(name) {
  const candidates = [
    path.join(os.homedir(), '.local', 'bin', name),
    `/opt/homebrew/bin/${name}`,
    `/usr/local/bin/${name}`,
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  try {
    return execFileSync('which', [name], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

const CLAUDE_BIN = findBin('claude');
const CODEX_BIN = findBin('codex');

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
  const { provider = CLAUDE_BIN ? 'claude' : 'codex', message = '', history = [] } = body;

  if (!message.trim()) {
    return sendJson(res, 400, { ok: false, error: 'Message is required' });
  }

  // Fetch lightweight context from daemon so agent immediately knows open file & selection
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
    // Daemon might not have a file open yet
  }

  const historyText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const fullPrompt = [
    'You are the built-in BIRT Studio AI assistant. You have MCP tools from `birt-studio` connected directly to the live Eclipse BIRT IDesignEngine and warm IReportEngine.',
    'Always prefer using the `birt-studio` MCP tools (`birt_get_state`, `birt_get_element`, `birt_set_property`, `birt_mutate_structure`, `birt_add_element`, `birt_delete_element`, `birt_render_preview`, `birt_undo`, `birt_save`) rather than editing XML directly on disk so the visual builder, undo stack, and preview update immediately.',
    'Keep replies concise and report exact element IDs and properties changed.',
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

  let child;
  const env = {
    ...process.env,
    BIRT_DAEMON_URL: DAEMON_URL,
    BIRT_BRIDGE_URL: `http://127.0.0.1:${PORT}`,
  };

  if (provider === 'claude') {
    if (!CLAUDE_BIN) {
      emit('error', { message: 'Claude CLI not found in PATH.' });
      return res.end();
    }
    const mcpConfigPath = path.join(os.tmpdir(), 'birt-studio-mcp.json');
    writeFileSync(
      mcpConfigPath,
      JSON.stringify({
        mcpServers: {
          'birt-studio': {
            command: process.execPath,
            args: [MCP_SCRIPT],
            env: {
              BIRT_DAEMON_URL: DAEMON_URL,
              BIRT_BRIDGE_URL: `http://127.0.0.1:${PORT}`,
            },
          },
        },
      }),
    );
    emit('status', { text: 'Running Claude CLI with birt-studio MCP tools...' });
    child = spawn(
      CLAUDE_BIN,
      [
        '-p',
        fullPrompt,
        '--mcp-config',
        mcpConfigPath,
        '--strict-mcp-config',
        '--allowedTools',
        'mcp__birt-studio__*',
        '--output-format',
        'text',
      ],
      { env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } else if (provider === 'codex') {
    if (!CODEX_BIN) {
      emit('error', { message: 'Codex CLI not found in PATH.' });
      return res.end();
    }
    emit('status', { text: 'Running Codex CLI with birt-studio MCP tools...' });
    child = spawn(
      CODEX_BIN,
      [
        'exec',
        '--skip-git-repo-check',
        '-c',
        `mcp_servers.birt_studio.command="${process.execPath}"`,
        '-c',
        `mcp_servers.birt_studio.args=["${MCP_SCRIPT}"]`,
        fullPrompt,
      ],
      { env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } else {
    emit('error', { message: `Unsupported provider: ${provider}` });
    return res.end();
  }

  let stderrBuf = '';
  child.stdout.on('data', (chunk) => {
    emit('chunk', { text: chunk.toString('utf8') });
  });
  child.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString('utf8');
  });
  child.on('error', (err) => {
    emit('error', { message: err.message });
    res.end();
  });
  child.on('close', (code) => {
    if (code !== 0 && stderrBuf.trim()) {
      emit('error', { message: stderrBuf.trim().slice(-800) });
    }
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

  // SSE live updates for MCP -> UI synchronization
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
    return sendJson(res, 200, {
      providers: [
        { id: 'claude', label: 'Claude Code CLI (subscription)', available: Boolean(CLAUDE_BIN), bin: CLAUDE_BIN },
        { id: 'codex', label: 'Codex CLI (subscription)', available: Boolean(CODEX_BIN), bin: CODEX_BIN },
      ],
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
  console.log(`[birt-bridge] Listening on http://127.0.0.1:${PORT} -> daemon ${DAEMON_URL}`);
  console.log(`[birt-bridge] CLIs: claude=${CLAUDE_BIN || 'none'}, codex=${CODEX_BIN || 'none'}`);
  console.log(`[birt-bridge] MCP stdio server: node ${MCP_SCRIPT}`);
});
