// The AI programs BIRT Studio knows, and the models each one offers
import path from 'node:path';
import { OPENCODE_SETUP_HINT, agentEnvironment, describeOpenCodeSources, pickOpenCodeDefaultModel } from './ai-plan.mjs';
import { claudeModels } from './ai-quota.mjs';
import { createSetup } from './ai-setup.mjs';
import { sortOpenCodeModels } from './model-ranking.mjs';
import { findProgram, runProgram } from './programs.mjs';
import { HOME } from './studio-home.mjs';

const EFFORT_ORDER = ['none', 'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export const PROVIDERS = [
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
export function lookForAgents() {
  for (const p of PROVIDERS) p.bin = p.own || findProgram(p.names) || (p.id === 'opencode' ? setup.program() : null);
}
export const setup = createSetup({ folder: path.join(HOME, 'tools'), ready: () => discoverCliModels(true) });

export function stripAnsiCodes(s) {
  return s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '\n');
}

export function execModelsAsync(bin, args, timeout = 8000) {
  return new Promise((resolve) => {
    runProgram(bin, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) return resolve('');
      resolve(stripAnsiCodes(stdout));
    });
  });
}

export function parseAntigravityModels(raw) {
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

export function parseSlashModels(raw, isKilo = false) {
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
export async function addOpenCodeDetails(bin, models) {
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
export function discoverCliModels(force = false) {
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
