// What is left of the subscription of each agent. Each program is asked with its own sign-in and its own command:
// no message is sent to an AI, no password or key is read here, and nothing is written to disk.
import { maskText } from './redact.mjs';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runProgram, startProgram, stopProgram } from './programs.mjs';

const FIVE_HOURS = 300;
const WEEK = 10_080;
const percent = (n) => Math.min(100, Math.max(0, Math.round(n)));
const time = (value) => {
  const ms = typeof value === 'number' ? value * 1000 : Date.parse(value ?? '');
  // Antigravity sends 1970 when nothing is planned
  return ms > 0 ? ms : null;
};
/** `scope`: the models that share this limit, empty for all of them */
const row = (minutes, used, resets, scope = '') => ({ minutes, used: percent(used), resets: time(resets), scope });

export function readClaude(answer) {
  if (!answer?.rate_limits_available) return null;
  const limits = (answer.rate_limits?.limits ?? []).filter((l) => typeof l.percent === 'number');
  const windows = limits.length
    ? limits.map((l) => row(l.group === 'session' ? FIVE_HOURS : WEEK, l.percent, l.resets_at, l.scope?.model?.display_name ?? ''))
    : [['five_hour', FIVE_HOURS], ['seven_day', WEEK]].flatMap(([key, minutes]) => {
        const w = answer.rate_limits?.[key];
        return typeof w?.utilization === 'number' ? [row(minutes, w.utilization, w.resets_at)] : [];
      });
  return { plan: answer.subscription_type ?? '', windows };
}

export function readCodex(answer) {
  const limits = answer?.rateLimits;
  if (!limits) return null;
  const windows = [limits.primary, limits.secondary].filter((w) => typeof w?.usedPercent === 'number');
  return { plan: limits.planType ?? '', windows: windows.map((w) => row(w.windowDurationMins ?? null, w.usedPercent, w.resetsAt)) };
}

export function readAntigravity(answer) {
  const groups = answer?.command?.data?.groups;
  if (!Array.isArray(groups)) return null;
  return {
    plan: '',
    windows: groups.flatMap((g) => (g.buckets ?? [])
      .filter((b) => !b.disabled && typeof b.remaining_fraction === 'number')
      .map((b) => row({ '5h': FIVE_HOURS, weekly: WEEK }[b.window] ?? null, (1 - b.remaining_fraction) * 100, b.reset_time, g.name ?? ''))
      .sort((a, b) => (a.minutes ?? 0) - (b.minutes ?? 0))),
  };
}

const COPILOT_FREE = 'free_limited_copilot';
export function readCopilot(answer) {
  const shots = answer?.quota_snapshots;
  if (!shots) return null;
  const free = answer.access_type_sku === COPILOT_FREE;
  // The chat has no limit of its own on a paid plan, and code completion is not used here
  const windows = [shots.premium_interactions, shots.chat]
    .filter((s) => s && !s.unlimited && s.entitlement > 0 && typeof s.percent_remaining === 'number')
    .map((s) => row(null, 100 - s.percent_remaining, answer.quota_reset_date_utc ?? answer.quota_reset_date));
  return { plan: free ? 'free' : (answer.copilot_plan ?? ''), windows };
}

const TIMEOUT = 25_000;

function runJson(bin, args, env) {
  return new Promise((resolve, reject) => {
    runProgram(bin, args, { env, cwd: os.tmpdir(), timeout: TIMEOUT, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(err ?? new Error('Unreadable answer'));
      }
    });
  });
}

/** Talks to a program that answers with one JSON object per line, until `onLine` gives a result. */
function converse(bin, args, env, first, onLine) {
  return new Promise((resolve, reject) => {
    const child = startProgram(bin, args, { env, cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'ignore'] });
    const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
    let finished = false;
    const end = (settle, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (child.exitCode === null && child.signalCode === null) {
        stopProgram(child);
        const force = setTimeout(() => stopProgram(child, 'SIGKILL'), 4000);
        force.unref();
        child.once('close', () => clearTimeout(force));
      }
      settle(value);
    };
    const timer = setTimeout(() => end(reject, new Error('No answer in time')), TIMEOUT);
    child.on('error', (err) => end(reject, err));
    child.on('close', () => end(reject, new Error('Stopped without an answer')));
    child.stdin.on('error', () => {});
    let rest = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }
        if (!message || typeof message !== 'object' || finished) continue;
        const result = onLine(message, send);
        if (result !== undefined) return end(resolve, result);
      }
    });
    send(first);
  });
}

function askClaude(bin, env, subtype = 'get_usage') {
  // None of the user's hooks, tools or servers is started for a question about figures
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--strict-mcp-config', '--setting-sources', '', '--tools', '', '--no-session-persistence'];
  return converse(bin, args, env, { type: 'control_request', request_id: 'quota', request: { subtype } }, (m) =>
    m.type === 'control_response' ? (m.response?.response ?? null) : undefined);
}

/** The models of the account under their real names, such as « Claude Opus 5.6 »; null when the program does not say. */
export async function claudeModels(bin, env) {
  const answer = await askClaude(bin, env, 'initialize').catch(() => null);
  return namedModels(answer?.models);
}

export function namedModels(models) {
  const listed = (Array.isArray(models) ? models : []).filter((m) => typeof m?.value === 'string' && m.value !== 'default' && !m.overflow && typeof m.displayName === 'string');
  return listed.length ? listed.map((m) => ({ id: m.value, label: `Claude ${m.displayName}`, efforts: m.supportedEffortLevels ?? [] })) : null;
}

function askCodex(bin, env) {
  return converse(bin, ['app-server'], env, { id: 1, method: 'initialize', params: { clientInfo: { name: 'birt-studio', version: '1' } } }, (m, send) => {
    if (m.id === 1) {
      send({ method: 'initialized' });
      send({ id: 2, method: 'account/rateLimits/read' });
    }
    return m.id === 2 ? (m.result ?? null) : undefined;
  });
}

/** Another account than the one of `gh` may be signed in to Copilot: its figures would be wrong */
function copilotLogin(env) {
  const file = path.join(env.COPILOT_HOME || path.join(os.homedir(), '.copilot'), 'config.json');
  if (!existsSync(file)) return null;
  try {
    const config = JSON.parse(readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, ''));
    return (config.lastLoggedInUser ?? config.last_logged_in_user)?.login ?? null;
  } catch {
    return null;
  }
}

async function askCopilot(_bin, env) {
  const answer = await runJson('gh', ['api', 'copilot_internal/user'], env);
  const login = copilotLogin(env);
  return login && login !== answer.login ? null : answer;
}

const SOURCES = {
  claude: [askClaude, readClaude],
  codex: [askCodex, readCodex],
  antigravity: [(bin, env) => runJson(bin, ['usage', '--output-format', 'json'], { ...env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }), readAntigravity],
  copilot: [askCopilot, readCopilot],
};

export const hasQuota = (id) => Object.hasOwn(SOURCES, id);

const KEEP = 60_000;
const known = new Map();

/** `state`: ok, or none when the program does not say. Kept one minute, and two pages at once ask only one time. */
export function quotaOf(id, bin, env, fresh = false) {
  const last = known.get(id);
  if (last && (last.pending || (!fresh && Date.now() - last.at < KEEP))) return last.answer;
  const [ask, read] = SOURCES[id];
  const entry = { at: Date.now(), pending: true };
  entry.answer = ask(bin, env)
    .then(read)
    .catch((err) => {
      console.error(`Quota of ${id} not read: ${maskText(err.message.split('\n')[0])}`);
      return null;
    })
    .then((quota) => {
      entry.pending = false;
      return { id, state: quota?.windows.length ? 'ok' : 'none', plan: quota?.plan ?? '', windows: quota?.windows ?? [], at: entry.at };
    });
  known.set(id, entry);
  return entry.answer;
}
