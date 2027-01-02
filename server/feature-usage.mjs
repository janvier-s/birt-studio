// Local-only feature usage counts, render timings, and error codes.
// Stored in the user's private usage.json (mode 0600), pruned after 90 days.
// Only fixed allowlisted keys and numbers are ever kept: never file names, paths, SQL, XML, or prompts.
import path from 'node:path';
import {
  USAGE_DAYS_KEPT,
  USAGE_FILE,
  checkStore,
  dayOf,
  daysAgo,
  pruneByDay,
  readUsage,
  readUsageStore,
  writePrivate,
} from './studio-home.mjs';

export const FEATURE_IDS = Object.freeze([
  // Sessions and reports
  'session.start',
  'report.open',
  'report.save',
  'report.new_template',
  'report.undo',
  'report.redo',
  // Panels
  'panel.code',
  'panel.visual',
  'panel.preview',
  'panel.ai',
  'panel.terminal',
  'panel.files',
  // Editing and design
  'edit.visual_property',
  'edit.visual_insert',
  'edit.visual_move',
  'edit.visual_delete',
  'edit.table_op',
  'edit.table_bind',
  'edit.table_group',
  'edit.xml_apply',
  'edit.script_save',
  'edit.style',
  'edit.expression',
  'edit.rename',
  // Data
  'data.source_create',
  'data.dataset_create',
  'data.dataset_edit',
  'data.preview_live',
  'data.preview_mock',
  'data.connection_save',
  // Preview and export
  'render.pdf',
  'render.html',
  'render.export',
  'render.error',
  // AI and review
  'ai.chat_report',
  'ai.chat_help',
  'ai.chat_app',
  'ai.pdf_review',
  'ai.annotation',
  'ai.voice',
  // Tools and workflow
  'tool.search',
  'tool.versions',
  'tool.diagnostics',
  'tool.tour',
  'tool.settings',
]);

export const TIMING_IDS = Object.freeze(['render.pdf', 'render.html', 'render.export']);

const FEATURE_SET = new Set(FEATURE_IDS);
const TIMING_SET = new Set(TIMING_IDS);
const ERROR_CODE_RE = /^[A-Z][A-Z0-9_]{1,40}$/;

export const isFeatureId = (id) => typeof id === 'string' && FEATURE_SET.has(id);
export const isTimingId = (id) => typeof id === 'string' && TIMING_SET.has(id);
export const isErrorCode = (code) => typeof code === 'string' && ERROR_CODE_RE.test(code);

function clampCount(n) {
  const value = Math.floor(Number(n));
  return Number.isFinite(value) && value > 0 ? Math.min(value, 1000) : 0;
}

function clampMs(ms) {
  const value = Math.round(Number(ms));
  return Number.isFinite(value) && value >= 0 ? Math.min(value, 3_600_000) : -1;
}

function mutateUsage(file, now, apply) {
  checkStore(path.dirname(file));
  const oldest = daysAgo(now, USAGE_DAYS_KEPT);
  const store = readUsageStore(file);
  const next = {
    version: 1,
    days: pruneByDay(store.days, oldest),
    features: pruneByDay(store.features, oldest),
    timings: pruneByDay(store.timings, oldest),
    errors: pruneByDay(store.errors, oldest),
  };
  const changed = apply(next, dayOf(now));
  if (!changed) return false;
  for (const key of ['features', 'timings', 'errors']) {
    if (!Object.keys(next[key]).length) delete next[key];
  }
  writePrivate(file, `${JSON.stringify(next)}\n`);
  return true;
}

/** Records a batch of allowlisted feature counts, timing samples, and safe error codes in one write. */
export function recordUsageBatch({ features = [], timings = [], errors = [] } = {}, file = USAGE_FILE, now = new Date()) {
  const validFeatures = features
    .filter((entry) => entry && isFeatureId(entry.feature))
    .map((entry) => ({ feature: entry.feature, count: clampCount(entry.count ?? 1) }))
    .filter((entry) => entry.count > 0);
  const validTimings = timings
    .filter((entry) => entry && isTimingId(entry.name))
    .map((entry) => ({ name: entry.name, ms: clampMs(entry.ms) }))
    .filter((entry) => entry.ms >= 0);
  const validErrors = errors
    .filter((entry) => entry && isErrorCode(entry.code))
    .map((entry) => ({ code: entry.code, count: clampCount(entry.count ?? 1) }))
    .filter((entry) => entry.count > 0);

  if (!validFeatures.length && !validTimings.length && !validErrors.length) return false;

  return mutateUsage(file, now, (next, today) => {
    if (validFeatures.length) {
      const bucket = (next.features[today] ??= {});
      for (const { feature, count } of validFeatures) {
        bucket[feature] = (Number(bucket[feature]) || 0) + count;
      }
    }
    if (validTimings.length) {
      const bucket = (next.timings[today] ??= {});
      for (const { name, ms } of validTimings) {
        const before = bucket[name] && typeof bucket[name] === 'object' ? bucket[name] : { count: 0, totalMs: 0, maxMs: 0 };
        bucket[name] = {
          count: (Number(before.count) || 0) + 1,
          totalMs: (Number(before.totalMs) || 0) + ms,
          maxMs: Math.max(Number(before.maxMs) || 0, ms),
        };
      }
    }
    if (validErrors.length) {
      const bucket = (next.errors[today] ??= {});
      for (const { code, count } of validErrors) {
        bucket[code] = (Number(bucket[code]) || 0) + count;
      }
    }
    return true;
  });
}

export function recordFeature(feature, count = 1, file = USAGE_FILE, now = new Date()) {
  return recordUsageBatch({ features: [{ feature, count }] }, file, now);
}

export function recordFeatures(events, file = USAGE_FILE, now = new Date()) {
  if (!Array.isArray(events)) return false;
  return recordUsageBatch({ features: events.slice(0, 100) }, file, now);
}

export function recordTiming(name, ms, file = USAGE_FILE, now = new Date()) {
  return recordUsageBatch({ timings: [{ name, ms }] }, file, now);
}

export function recordErrorCode(code, file = USAGE_FILE, now = new Date()) {
  return recordUsageBatch({ errors: [{ code, count: 1 }] }, file, now);
}

/** Aggregated local usage over the last `days` (1..90, today included). */
export function readFeatureUsage(days = 30, file = USAGE_FILE, now = new Date()) {
  const windowDays = Math.min(USAGE_DAYS_KEPT, Math.max(1, Math.floor(Number(days) || 30)));
  const oldest = daysAgo(now, windowDays);
  const since = daysAgo(now, windowDays - 1);
  const until = dayOf(now);
  const store = readUsageStore(file);

  const features = {};
  const timings = {};
  const errors = {};
  const activeDaySet = new Set();

  for (const [day, map] of Object.entries(pruneByDay(store.features, oldest))) {
    let any = false;
    for (const [key, val] of Object.entries(map)) {
      if (!isFeatureId(key)) continue;
      const n = Number(val) || 0;
      if (n <= 0) continue;
      features[key] = (features[key] || 0) + n;
      any = true;
    }
    if (any) activeDaySet.add(day);
  }

  for (const [day, map] of Object.entries(pruneByDay(store.timings, oldest))) {
    let any = false;
    for (const [key, entry] of Object.entries(map)) {
      if (!isTimingId(key) || !entry || typeof entry !== 'object') continue;
      const count = Number(entry.count) || 0;
      const totalMs = Number(entry.totalMs) || 0;
      const maxMs = Number(entry.maxMs) || 0;
      if (count <= 0) continue;
      const cur = (timings[key] ??= { count: 0, totalMs: 0, maxMs: 0 });
      cur.count += count;
      cur.totalMs += totalMs;
      cur.maxMs = Math.max(cur.maxMs, maxMs);
      any = true;
    }
    if (any) activeDaySet.add(day);
  }

  for (const [day, map] of Object.entries(pruneByDay(store.errors, oldest))) {
    let any = false;
    for (const [code, val] of Object.entries(map)) {
      if (!isErrorCode(code)) continue;
      const n = Number(val) || 0;
      if (n <= 0) continue;
      errors[code] = (errors[code] || 0) + n;
      any = true;
    }
    if (any) activeDaySet.add(day);
  }

  for (const day of Object.keys(pruneByDay(store.days, oldest))) {
    activeDaySet.add(day);
  }

  const formattedTimings = Object.fromEntries(
    Object.entries(timings).map(([key, { count, totalMs, maxMs }]) => [
      key,
      { count, avgMs: Math.round(totalMs / count), maxMs },
    ]),
  );

  const unusedFeatures = FEATURE_IDS.filter((id) => !features[id]);
  const ai = readUsage(windowDays, file, now);

  return {
    windowDays,
    activeDays: activeDaySet.size,
    since,
    until,
    features,
    unusedFeatures,
    timings: formattedTimings,
    errors,
    ai,
  };
}

/** Clears local feature, timing, and error counts while keeping AI subscription/message counts intact. */
export function clearFeatureUsage(file = USAGE_FILE, now = new Date()) {
  checkStore(path.dirname(file));
  const oldest = daysAgo(now, USAGE_DAYS_KEPT);
  const store = readUsageStore(file);
  const days = pruneByDay(store.days, oldest);
  writePrivate(file, `${JSON.stringify({ version: 1, days })}\n`);
}

function safeJsonParse(text) {
  if (!text) return null;
  try {
    return JSON.parse(typeof text === 'string' ? text : text.toString('utf8'));
  } catch {
    return null;
  }
}

/** Maps a completed daemon proxy call to allowlisted local usage counts. Never throws. */
export function recordProxyUsage({ method, pathname, status, resHeaders, reqBody, resBody, file = USAGE_FILE, now = new Date() }) {
  try {
    const features = [];
    const timings = [];
    const errors = [];
    const ok = status >= 200 && status < 400;

    if (!ok) {
      const parsed = safeJsonParse(resBody);
      if (parsed && isErrorCode(parsed.code)) errors.push({ code: parsed.code, count: 1 });
      if (method === 'POST' && pathname === '/api/render') features.push({ feature: 'render.error', count: 1 });
      if (features.length || errors.length) recordUsageBatch({ features, errors }, file, now);
      return;
    }

    if (method === 'POST' && pathname === '/api/open') {
      features.push({ feature: 'report.open', count: 1 });
    } else if (method === 'POST' && (pathname === '/api/save' || pathname === '/api/save-as')) {
      features.push({ feature: 'report.save', count: 1 });
    } else if (method === 'POST' && pathname === '/api/undo') {
      features.push({ feature: 'report.undo', count: 1 });
    } else if (method === 'POST' && pathname === '/api/redo') {
      features.push({ feature: 'report.redo', count: 1 });
    } else if (method === 'POST' && pathname === '/api/render') {
      const parsed = safeJsonParse(reqBody);
      const fmt = String(parsed?.format || 'PDF').toUpperCase();
      const key = fmt === 'HTML' ? 'render.html' : fmt === 'PDF' ? 'render.pdf' : 'render.export';
      features.push({ feature: key, count: 1 });
      const ms = Number(resHeaders?.get?.('x-render-ms') ?? resHeaders?.['x-render-ms']);
      if (Number.isFinite(ms) && ms >= 0) timings.push({ name: key, ms });
      const renderErrs = resHeaders?.get?.('x-render-errors') ?? resHeaders?.['x-render-errors'];
      if (renderErrs) features.push({ feature: 'render.error', count: 1 });
    } else if (method === 'POST' && pathname === '/api/xml') {
      features.push({ feature: 'edit.xml_apply', count: 1 });
    } else if (method === 'POST' && /^\/api\/element\/\d+\/(property|properties|structure)$/.test(pathname)) {
      const parsed = safeJsonParse(reqBody);
      const isScript = typeof parsed?.name === 'string' && /^(on|before|after|initialize|open|fetch|close)/i.test(parsed.name);
      features.push({ feature: isScript ? 'edit.script_save' : 'edit.visual_property', count: 1 });
    } else if (method === 'POST' && pathname === '/api/elements/set-property-batch') {
      features.push({ feature: 'edit.visual_property', count: 1 });
    } else if (method === 'POST' && (pathname === '/api/element/add' || /^\/api\/element\/\d+\/(duplicate|paste)$/.test(pathname) || pathname === '/api/paste' || pathname === '/api/master-page')) {
      features.push({ feature: 'edit.visual_insert', count: 1 });
    } else if (method === 'POST' && /^\/api\/element\/\d+\/move$/.test(pathname)) {
      features.push({ feature: 'edit.visual_move', count: 1 });
    } else if ((method === 'DELETE' && /^\/api\/element\/\d+$/.test(pathname)) || (method === 'POST' && pathname === '/api/elements/delete-batch')) {
      features.push({ feature: 'edit.visual_delete', count: 1 });
    } else if (method === 'POST' && (/^\/api\/element\/\d+\/rename$/.test(pathname) || pathname === '/api/elements/rename-batch')) {
      features.push({ feature: 'edit.rename', count: 1 });
    } else if (method === 'POST' && /^\/api\/table\/\d+\/op$/.test(pathname)) {
      features.push({ feature: 'edit.table_op', count: 1 });
    } else if (method === 'POST' && /^\/api\/table\/\d+\/bind-column$/.test(pathname)) {
      features.push({ feature: 'edit.table_bind', count: 1 });
    } else if (method === 'POST' && /^\/api\/table\/\d+\/group$/.test(pathname)) {
      features.push({ feature: 'edit.table_group', count: 1 });
    } else if (method === 'POST' && (/^\/api\/style(\/\d+)?$/.test(pathname) || pathname === '/api/styles/css')) {
      const parsed = safeJsonParse(reqBody);
      if (!parsed?.preview) features.push({ feature: 'edit.style', count: 1 });
    } else if (method === 'POST' && pathname === '/api/expression/check') {
      features.push({ feature: 'edit.expression', count: 1 });
    } else if (method === 'POST' && pathname === '/api/data/source') {
      features.push({ feature: 'data.source_create', count: 1 });
    } else if (method === 'POST' && pathname === '/api/data/dataset') {
      features.push({ feature: 'data.dataset_create', count: 1 });
    } else if (method === 'POST' && /^\/api\/data\/dataset\/\d+(\/(computed-column|filter|columns|inputs))?$/.test(pathname)) {
      features.push({ feature: 'data.dataset_edit', count: 1 });
    } else if (method === 'POST' && /^\/api\/data\/dataset\/\d+\/preview$/.test(pathname)) {
      const parsed = safeJsonParse(resBody);
      const mode = parsed?.mode === 'mock' ? 'data.preview_mock' : 'data.preview_live';
      features.push({ feature: mode, count: 1 });
      if (parsed?.ddlBlocked) errors.push({ code: 'DDL_BLOCKED', count: 1 });
    }

    if (features.length || timings.length || errors.length) {
      recordUsageBatch({ features, timings, errors }, file, now);
    }
  } catch {
    // Local usage logging must never break a user request
  }
}
