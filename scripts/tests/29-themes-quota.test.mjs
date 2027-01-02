import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';
import { namedModels, readAntigravity, readClaude, readCodex, readCopilot } from '../../server/ai-quota.mjs';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { contrast } = await import('../../web/src/lib/color.ts');
const { THEMES, codeColors, themeVariables } = await import('../../web/src/lib/themes.ts');
const { getMessages } = await import('../../web/src/i18n.ts');
const { resetText, tightest, windowsFor } = await import('../../web/src/lib/quota.ts');

describe('Themes', () => {
  for (const mode of ['light', 'dark']) {
    for (const [id, theme] of Object.entries(THEMES[mode])) {
      test(`${id} (${mode}) can be read`, () => {
        for (const [part, color] of Object.entries(theme)) if (part !== 'name') assert.match(color, /^#[0-9a-f]{6}$/, part);
        for (const more of [false, true]) {
          const v = themeVariables(id, mode, more);
          for (const surface of ['--background', '--raised', '--desk', '--fill']) {
            for (const text of ['--foreground', '--muted-foreground', '--link', '--success', '--warning', '--destructive']) {
              assert.ok(contrast(v[text], v[surface]) >= 4, `${text} on ${surface}: ${contrast(v[text], v[surface]).toFixed(2)}`);
            }
          }
          assert.ok(contrast(v['--foreground'], v['--selected']) >= 4.5, 'selected row');
          assert.ok(contrast(v['--destructive-foreground'], v['--destructive']) >= 4, 'red button');
        }
        const code = codeColors(theme, mode);
        for (const part of ['text', 'tag', 'attr', 'str', 'key']) assert.ok(contrast(code[part], code.bg) >= 3.4, part);
      });
    }
  }
  test('an unknown theme changes nothing', () => assert.deepEqual(themeVariables('birt', 'dark'), {}));
});

describe('Quota of the agents', () => {
  test('Claude Code: all limits, and those of one model', () => {
    const limits = [
      { group: 'session', percent: 13, resets_at: '2026-12-25T16:40:00+00:00', scope: null },
      { group: 'weekly', percent: 48, resets_at: '2026-12-25T22:00:00+00:00', scope: null },
      { group: 'weekly', percent: 91, resets_at: null, scope: { model: { display_name: 'Opus' } } },
    ];
    const quota = readClaude({ subscription_type: 'pro', rate_limits_available: true, rate_limits: { limits } });
    assert.equal(quota.plan, 'pro');
    assert.deepEqual(quota.windows[0], { minutes: 300, used: 13, resets: Date.parse('2026-12-25T16:40:00Z'), scope: '' });
    assert.equal(tightest(windowsFor(quota.windows, 'claude-sonnet-5-6')).used, 48);
    assert.equal(tightest(windowsFor(quota.windows, 'claude-opus-5-6')).used, 91);
    assert.equal(readClaude({ rate_limits_available: false }), null);
    assert.equal(readClaude(null), null);
  });

  test('Claude models have their version, and old ones stay out', () => {
    const models = namedModels([{ value: 'default', displayName: 'Default' }, { value: 'opus', displayName: 'Opus 5.6', supportedEffortLevels: ['low'] }, { value: 'claude-opus-5-5', displayName: 'Opus 5.5', overflow: true }]);
    assert.deepEqual(models, [{ id: 'opus', label: 'Claude Opus 5.6', efforts: ['low'] }]);
    assert.equal(namedModels(undefined), null);
    assert.equal(namedModels([null, { displayName: 'Missing ID' }]), null);
  });

  test('Codex', () => {
    const quota = readCodex({ rateLimits: { planType: 'plus', primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: 1798223946 }, secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: 1798374710 } } });
    assert.deepEqual(quota.windows.map((w) => [w.minutes, w.used, w.resets]), [[300, 0, 1798223946000], [10080, 100, 1798374710000]]);
  });

  test('Antigravity: a limit that is off is not shown as free', () => {
    const quota = readAntigravity({ command: { data: { groups: [
      { name: 'Gemini Models', buckets: [{ window: 'weekly', remaining_fraction: 0.998, reset_time: '2026-12-28T10:22:45Z' }, { window: '5h', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' }] },
      { name: 'Claude and GPT models', buckets: [{ window: 'weekly', remaining_fraction: 0 }, { window: '5h', disabled: true, remaining_fraction: 1 }] },
    ] } } });
    assert.deepEqual(quota.windows.map((w) => [w.scope, w.minutes, w.used, w.resets !== null]), [['Gemini Models', 300, 0, false], ['Gemini Models', 10080, 0, true], ['Claude and GPT models', 10080, 100, false]]);
    assert.equal(tightest(windowsFor(quota.windows, 'gemini-neon')).used, 0);
    assert.equal(tightest(windowsFor(quota.windows, 'claude-opus-5-5')).used, 100);
    // No model chosen yet: the agent decides, so show its tightest limit
    assert.equal(tightest(windowsFor(quota.windows, '')).used, 100);
    assert.equal(tightest(windowsFor(quota.windows, '  ')).used, 100);
    assert.equal(tightest(windowsFor(quota.windows, 'unlisted-model')).used, 100);
  });

  test('Copilot: only the limits that exist', () => {
    const quota = readCopilot({ copilot_plan: 'individual', access_type_sku: 'free_limited_copilot', quota_reset_date_utc: '2027-01-01T00:00:00.000Z', quota_snapshots: {
      chat: { percent_remaining: 61.8, entitlement: 200 }, completions: { percent_remaining: 95, entitlement: 2000 }, premium_interactions: { percent_remaining: 0, entitlement: 0 },
    } });
    assert.equal(quota.plan, 'free');
    assert.deepEqual(quota.windows, [{ minutes: null, used: 38, resets: Date.parse('2027-01-01T00:00:00Z'), scope: '' }]);
  });

  test('the time before the reset', () => {
    const now = Date.parse('2026-12-25T10:00:00Z');
    const fr = getMessages('fr');
    assert.match(resetText(now + 125 * 60_000, 'fr', fr, now), /2 h 05$/);
    assert.match(resetText(now + 9 * 60_000, 'fr', fr, now), /9 min$/);
    assert.equal(resetText(now - 1, 'fr', fr, now), '');
  });
});
