import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { agentEnvironment } from './ai-plan.mjs';
import { PRIVATE_FREE } from './ai-setup.mjs';
import { loadPty } from './terminal.mjs';
import { hasQuota, quotaOf } from './ai-quota.mjs';
import { HOME, saveAiSettings, readInstructions, readReportFolders, readTerminalOn, readUsage, saveReportFolders, saveTerminalOn, saveInstructions } from './studio-home.mjs';
import { FEATURE_IDS, clearFeatureUsage, readFeatureUsage, recordFeatures } from './feature-usage.mjs';
import { PROVIDERS, setup } from './cli-models.mjs';

import { getProvider, INSTALL } from './routes-chat.mjs';

/** What is kept in the folder of BIRT Studio: names and sizes, never the content. The keys of `run` are not shown. */
function storedFiles() {
  const sizeOf = (file) => statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  return Object.entries({ settings: 'settings.json', annotations: 'annotations', usage: 'usage.json', trusted: 'trusted-reports.json', repositories: 'trusted-repositories.json', connections: 'connections.json', web: 'web-chats.json', attachments: 'attachments', tools: 'tools', voice: 'voice', versions: 'versions', fonts: 'fonts', templates: 'templates' }).map(([name, entry]) => {
    const at = path.join(HOME, entry);
    const files = statSync(at, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(at, { recursive: true }).map((f) => path.join(at, f)).filter((f) => statSync(f, { throwIfNoEntry: false })?.isFile()) : existsSync(at) ? [at] : [];
    return { name, count: files.length, bytes: files.reduce((sum, f) => sum + sizeOf(f), 0) };
  });
}

export async function handleSettings(req, res, url, {
  terminal, describeContext, settings, updateSettings, APP_ROOT, fontLibrary, sendJson, readJson,
}) {
  const { pathname } = url;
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
  // What the "Files" list and the search may reach: only the page of the user changes it, never an agent
  if (pathname === '/api/settings/folders') {
    if (req.method === 'POST') {
      if (!req.headers.origin) return sendJson(res, 403, { ok: false, error: 'Origin not allowed' });
      const { folders, first } = await readJson(req);
      return sendJson(res, 200, { ok: true, ...saveReportFolders(folders, { first: first === true }) });
    }
    if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return sendJson(res, 200, { ok: true, ...readReportFolders() });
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
    const { searchParams } = url;
    const mode = ['help', 'app'].includes(searchParams.get('mode')) ? searchParams.get('mode') : 'report';
    return sendJson(res, 200, { ok: true, ...(await describeContext(mode, searchParams.get('lang') === 'fr' ? 'fr' : 'en', { eclipseTerms: searchParams.get('eclipseTerms') !== 'off', nextSteps: searchParams.get('nextSteps') === 'on' })) });
  }
  if (pathname === '/api/settings/ai') {
    if (req.method === 'POST') {
      const change = await readJson(req);
      const allowed = ['reportLevel', 'externalLevel', 'appMode'];
      if ('instructions' in change) saveInstructions(change.instructions);
      updateSettings(saveAiSettings(Object.fromEntries(Object.entries(change).filter(([k]) => allowed.includes(k)))));
    }
    const aiSettings = settings();
    return sendJson(res, 200, { ok: true, ...aiSettings, ...(aiSettings.appMode && { appFolder: APP_ROOT }), instructions: readInstructions() });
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
  if (req.method === 'GET' && pathname === '/api/settings/storage') {
    return sendJson(res, 200, { ok: true, folder: HOME, items: storedFiles() });
  }
  if (req.method === 'GET' && pathname === '/api/settings/usage') {
    const usage = readUsage();
    return sendJson(res, 200, { ok: true, agents: PROVIDERS.filter((p) => usage[p.id]).map((p) => ({ id: p.id, label: p.label, ...usage[p.id] })) });
  }
  if (pathname === '/api/settings/usage/features') {
    if (req.method === 'GET') {
      const days = Number(url.searchParams.get('days') || 30);
      return sendJson(res, 200, { ok: true, ...readFeatureUsage(days), knownFeatures: FEATURE_IDS });
    }
    if (req.method === 'DELETE') {
      clearFeatureUsage();
      const days = Number(url.searchParams.get('days') || 30);
      return sendJson(res, 200, { ok: true, ...readFeatureUsage(days), knownFeatures: FEATURE_IDS });
    }
    return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  }
  if (req.method === 'POST' && pathname === '/api/settings/usage/events') {
    const { events } = await readJson(req);
    recordFeatures(events);
    return sendJson(res, 200, { ok: true });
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

  return false;
}
