// Order of the OpenCode model list.
import { openCodeSource, pickOpenCodeDefaultModel } from './ai-plan.mjs';

// Artificial Analysis Intelligence Index, highest reasoning setting, read on 2026-12-24 from
// https://artificialanalysis.ai/leaderboards/models. Update by hand; models missing here go last.
const SCORES = {
  'kimi-k3.2-flash': 43.7,
  'minimax-m4': 43.4,
  'kimi-k3.1-pro': 43.2,
  'deepseek-v4.1-flash': 39.6,
  'qwen4-max': 39.4,
  'subq-savant-1.5': 37.5,
  'muse-ember-1.1': 37.4,
  'glm-5.4': 37.2,
  'step-5': 36.6,
  'grok-4.7': 34.4,
  'claude-haiku-5-5': 34.2,
  hy4: 32.2,
  'mimo-v2.6-pro': 27.5,
  'glm-5.3-flash': 25.9,
  'gpt-6-luna': 24.4,
  'hy4-flash': 22.3,
};

// Shown right after the default model
const SECOND_CHOICE = 'opencode-go/kimi-k3.2-flash';

const baseName = (m) => m.id.split('/').pop().replace(/-(fast|free)$/, '');
const isFast = (m) => (m.id.endsWith('-fast') ? 1 : 0);

export function sortOpenCodeModels(models) {
  const preferred = pickOpenCodeDefaultModel(models);
  const tier = (m) => {
    if (m.id === preferred) return 0;
    if (m.id === SECOND_CHOICE) return 1;
    return { go: 2, free: 3, api: 4 }[openCodeSource(m)];
  };
  const score = (m) => SCORES[baseName(m)] ?? -1;
  return [...models].sort(
    (a, b) =>
      tier(a) - tier(b) ||
      // API models are shown per provider
      (tier(a) === 4 ? a.group.localeCompare(b.group) : 0) ||
      score(b) - score(a) || isFast(a) - isFast(b) || a.label.localeCompare(b.label),
  );
}
