// Pure builders for the AI chat: prompt text and CLI command line per provider and mode.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const READ_ONLY_TOOLS = ['birt_get_state', 'birt_get_element'];

export const OPENCODE_SETUP_HINT = {
  fr: 'OpenCode ne propose aucun modèle. Pour les modèles gratuits : retirez la règle "provider.use" / "opencode" / "deny" de ~/.config/opencode/opencode.jsonc. Pour OpenCode Go : lancez "opencode auth login" dans un terminal. Cliquez ensuite sur Actualiser les modèles.',
  en: 'OpenCode reports no model. For the free models, remove the "provider.use" / "opencode" / "deny" rule from ~/.config/opencode/opencode.jsonc. For OpenCode Go, run "opencode auth login" in a terminal. Then click Refresh models.',
};

// Shown when the chosen OpenCode source has no model
export const OPENCODE_SOURCE_HINTS = {
  go: {
    fr: 'Aucun modèle OpenCode Go. Cliquez sur Se connecter, choisissez OpenCode Go, puis cliquez sur Actualiser les modèles.',
    en: 'No OpenCode Go model. Click Sign in, choose OpenCode Go, then click Refresh models.',
  },
  free: {
    fr: 'Les modèles gratuits d\'OpenCode sont bloqués par votre configuration. Retirez la règle "provider.use" / "opencode" / "deny" de ~/.config/opencode/opencode.jsonc, puis cliquez sur Actualiser les modèles.',
    en: 'Your configuration blocks the free OpenCode models. Remove the "provider.use" / "opencode" / "deny" rule from ~/.config/opencode/opencode.jsonc, then click Refresh models.',
  },
  api: {
    fr: 'Aucun autre fournisseur connecté dans OpenCode. Cliquez sur Se connecter, choisissez un fournisseur (OpenAI, OpenRouter, Mistral...), puis cliquez sur Actualiser les modèles.',
    en: 'No other provider is connected in OpenCode. Click Sign in, choose a provider (OpenAI, OpenRouter, Mistral...), then click Refresh models.',
  },
};

// go = subscription, free = no charge, api = billed or counted by the provider
export const openCodeSource = (m) => (m.group === 'opencode-go' ? 'go' : m.free ? 'free' : 'api');

const pickBest = (list) =>
  // The CLI may carry the build date only in the display name
  list.find((m) => /deepseek.*1214(?!.*fast)/i.test(`${m.id} ${m.label || ''}`)) ||
  list.find((m) => m.id === 'opencode-go/deepseek-v4.1-flash') ||
  list.find((m) => m.id.includes('/deepseek')) ||
  list[0];

// API models can cost money, so the user always picks those explicitly
export function pickOpenCodeSourceDefault(models, source) {
  if (source === 'api') return '';
  return pickBest(models.filter((m) => openCodeSource(m) === source))?.id || '';
}

export function pickOpenCodeDefaultModel(models = []) {
  return pickOpenCodeSourceDefault(models, 'go') || pickOpenCodeSourceDefault(models, 'free');
}

export function describeOpenCodeSources(models) {
  return Object.fromEntries(
    Object.keys(OPENCODE_SOURCE_HINTS).map((source) => {
      const count = models.filter((m) => openCodeSource(m) === source).length;
      return [
        source,
        {
          count,
          defaultModel: pickOpenCodeSourceDefault(models, source),
          ...(count === 0 ? { hint: OPENCODE_SOURCE_HINTS[source] } : {}),
        },
      ];
    }),
  );
}

const ERROR_KINDS = [
  ['limit', /usage limit|rate limit|quota|too many requests|\b429\b|insufficient (credit|balance|fund)|credit balance/i],
  ['auth', /not (logged|signed) in|unauthori[sz]ed|\b401\b|invalid api key|authentication (failed|required|error)|(run|please) .*\blogin\b|no credentials/i],
  ['model', /model (unavailable|not found)|unknown model/i],
];

export function classifyCliError(text) {
  return ERROR_KINDS.find(([, re]) => re.test(text))?.[0] || 'other';
}

export function explainCliError(stderr, code, lang) {
  const fr = lang === 'fr';
  const text = stderr.trim();
  if (!text) {
    return fr
      ? `Le CLI s'est arrêté sans message (code ${code}). Cliquez sur Tester pour vérifier la connexion.`
      : `The CLI stopped without a message (code ${code}). Click Test to check the connection.`;
  }
  const kind = classifyCliError(text);
  if (kind === 'other') return text.slice(-900);
  // The useful line is often repeated and buried in log output
  const pattern = ERROR_KINDS.find(([k]) => k === kind)[1];
  const lines = [...new Set(text.split('\n').map((l) => l.trim()).filter((l) => pattern.test(l)))];
  const advice = {
    limit: fr
      ? 'La connexion fonctionne, mais la limite d\'utilisation est atteinte. Choisissez un autre agent ou un autre modèle en attendant.'
      : 'The connection works, but the usage limit is reached. Pick another agent or model in the meantime.',
    auth: fr
      ? 'Vous n\'êtes pas connecté. Cliquez sur Tester, puis sur Se connecter.'
      : 'You are not signed in. Click Test, then Sign in.',
    model: fr
      ? 'Ce modèle n\'est pas proposé par votre compte. Cliquez sur Actualiser les modèles, puis choisissez-en un dans la liste.'
      : 'Your account does not serve this model. Click Refresh models, then pick one from the list.',
  }[kind];
  return `${lines.slice(-3).join('\n').slice(-900)}\n\n${advice}`;
}

// Read on every request so answers follow the docs without a restart
function loadGuide(root, name) {
  try {
    return readFileSync(path.join(root, 'docs', name), 'utf8');
  } catch {
    return '';
  }
}

export function buildPrompt({ mode, lang, message, history = [], context = '', root, port }) {
  const langHint = lang === 'fr' ? 'Reply in French.' : 'Reply in English.';
  let instructions;

  if (mode === 'help') {
    instructions = [
      `You are the built-in BIRT Studio Help & Q&A assistant in READ-ONLY mode. ${langHint}`,
      'IMPORTANT: DO NOT modify the open report, DO NOT call any mutating tool, and DO NOT edit any file.',
      'Answer with concise, practical, numbered steps. Use the exact UI labels from the guides below. If the guides do not cover the question, say so instead of guessing.',
      `=== USER GUIDE ===\n${loadGuide(root, 'USER_GUIDE.md')}`,
      `=== STEP-BY-STEP TEST GUIDE ===\n${loadGuide(root, 'TEST_GUIDE.md')}`,
      '=== END OF GUIDES ===',
    ];
  } else if (mode === 'app') {
    instructions = [
      `You are an expert software engineer editing the BIRT Studio application itself in repository ${root}. ${langHint}`,
      'Repository layout:',
      `- Java BIRT 4.26 daemon: ${root}/daemon/src/birtstudio/ (rebuild via ./scripts/build-daemon.sh)`,
      `- Node bridge & MCP stdio server: ${root}/server/ (syntax-check via node --check server/index.mjs)`,
      `- React + TypeScript + Tailwind frontend: ${root}/web/src/ (build via cd web && pnpm build)`,
      `- Documentation: ${root}/docs/ (French; NEVER use Unicode em dashes in docs/, README.md, web/src or server/)`,
      `- Automated tests: ${root}/scripts/tests/*.test.mjs (run via node --test scripts/tests/*.test.mjs)`,
      'The repository contains uncommitted work. Make the smallest change that answers the request. NEVER run git commit, push, checkout, restore, reset, stash or clean, and do not restart the running app.',
      'After editing, run the matching check above and summarize the files changed and the result.',
    ];
  } else {
    instructions = [
      `You are the built-in BIRT Studio AI assistant. ${langHint}`,
      'Prefer using the `birt-studio` MCP tools (`birt_get_state`, `birt_get_element`, `birt_rename_element`, `birt_batch_rename`, `birt_set_property`, `birt_get_expression_context`, `birt_check_expression`, `birt_mutate_structure`, `birt_add_element`, `birt_move_element`, `birt_duplicate_element`, `birt_table_op`, `birt_delete_element`, `birt_create_data_source`, `birt_create_data_set`, `birt_preview_data`, `birt_bind_column`, `birt_manage_table_group`, `birt_render_preview`, `birt_undo`, `birt_save`) so the live Visual Builder, undo stack, and Preview update immediately. When renaming multiple elements, always use `birt_batch_rename` in one call.',
      `If MCP tools are unavailable in this CLI session, you may call the live BIRT Studio REST API directly with curl at http://127.0.0.1:${port}/api (e.g. GET /api/report, GET /api/element/{id}, POST /api/element/{id}/property, POST /api/element/{id}/rename, POST /api/elements/rename-batch, POST /api/notify).`,
      `If the user is asking a "How do I..." question about using BIRT Studio rather than requesting a report change, answer clearly in their language without modifying the report (reference: ${root}/docs/USER_GUIDE.md).`,
      'Keep replies concise and list exact element IDs and properties changed.',
    ];
  }

  const historyText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  return [
    ...instructions,
    context,
    historyText ? `Recent conversation:\n${historyText}\n` : '',
    `User request: ${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

const tomlString = (s) => JSON.stringify(String(s));

// Returns { args, stdin }: stdin is the prompt for CLIs that read it from standard input
export function buildCommand({ prov, model, effort, mode, prompt, cwd, mcpEntry, mcpJsonPath }) {
  const app = mode === 'app';
  const help = mode === 'help';

  switch (prov.id) {
    case 'claude': {
      const args = ['-p', prompt];
      if (app) {
        args.push(
          '--permission-mode',
          'acceptEdits',
          '--allowedTools',
          'Bash(node --check:*),Bash(node --test:*),Bash(pnpm build),Bash(cd web && pnpm build),Bash(./scripts/build-daemon.sh)',
        );
      } else {
        args.push(
          '--mcp-config',
          mcpJsonPath,
          '--strict-mcp-config',
          '--allowedTools',
          help ? READ_ONLY_TOOLS.map((n) => `mcp__birt-studio__${n}`).join(',') : 'mcp__birt-studio__*',
        );
      }
      args.push('--output-format', 'text');
      if (model) args.push('--model', model);
      if (effort) args.push('--effort', effort);
      return { args };
    }

    case 'codex': {
      const args = ['exec', '--skip-git-repo-check'];
      if (app) {
        args.push('--sandbox', 'workspace-write');
      } else {
        const env = Object.entries(mcpEntry.env).map(([k, v]) => `${k}=${tomlString(v)}`).join(',');
        args.push(
          '-c',
          `mcp_servers.birt_studio.command=${tomlString(mcpEntry.command)}`,
          '-c',
          `mcp_servers.birt_studio.args=[${mcpEntry.args.map(tomlString).join(',')}]`,
          '-c',
          `mcp_servers.birt_studio.env={${env}}`,
        );
      }
      if (model) args.push('--model', model);
      if (effort) args.push('--effort', effort);
      args.push(prompt);
      return { args };
    }

    case 'antigravity': {
      const args = ['-p', prompt, '--output-format', 'text'];
      if (help) args.push('--mode', 'plan');
      else args.push('--mode', 'accept-edits', '--dangerously-skip-permissions');
      const variants = (prov.models || []).find((m) => m.id === model)?.variants;
      if (variants) {
        args.push('--model', variants[effort] || variants.high || variants.medium || Object.values(variants)[0]);
      } else {
        if (model) args.push('--model', model);
        if (effort) args.push('--effort', effort);
      }
      return { args };
    }

    case 'mistral': {
      const args = ['-p', prompt, '--output', 'text', '--workdir', cwd];
      if (!help) args.push('--auto-approve');
      if (model) args.push('--model', model);
      if (effort) args.push('--thinking', effort);
      return { args };
    }

    case 'copilot': {
      const args = ['-p', prompt];
      if (help) args.push('--allow-tool=birt-studio', '--deny-tool=write', '--deny-tool=shell');
      else args.push('--allow-all-tools');
      if (!app) args.push('--additional-mcp-config', JSON.stringify({ mcpServers: { 'birt-studio': mcpEntry } }));
      if (model) args.push('--model', model);
      if (effort) args.push('--reasoning-effort', effort);
      return { args };
    }

    case 'opencode': {
      // Without --auto, OpenCode rejects anything that would need an approval
      const args = help ? ['run', '--agent', 'plan'] : ['run', '--auto'];
      const chosen = model || prov.defaultModel;
      if (chosen) {
        const variant = (prov.models || []).find((m) => m.id === chosen)?.variants?.[effort];
        args.push('--model', variant || (effort && !chosen.includes('#') ? `${chosen}#${effort}` : chosen));
      }
      args.push(prompt);
      return { args };
    }

    case 'kilocode': {
      const args = ['run'];
      if (model) args.push('--model', model);
      if (effort) args.push('--variant', effort);
      args.push(prompt);
      return { args };
    }

    default:
      throw new Error(`Unsupported provider: ${prov.id}`);
  }
}
