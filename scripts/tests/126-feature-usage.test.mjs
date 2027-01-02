import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const { readUsage, recordUsage } = await import('../../server/studio-home.mjs');
const {
  FEATURE_IDS,
  clearFeatureUsage,
  readFeatureUsage,
  recordErrorCode,
  recordFeature,
  recordFeatures,
  recordProxyUsage,
  recordTiming,
} = await import('../../server/feature-usage.mjs');
const {
  FEATURE_GROUPS,
  buildFeedbackBundle,
  feedbackBundleText,
  flushTrackedFeatures,
  setUsageSender,
  trackFeature,
} = await import('../../web/src/lib/usage.ts');
const { usageText } = await import('../../web/src/lib/usage-text.ts');

describe('Local feature usage store', () => {
  let dir;
  let file;
  before(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-feature-usage-'));
    file = path.join(dir, 'usage.json');
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  test('counts allowlisted features, timings, and error codes while rejecting arbitrary text', () => {
    const day1 = new Date(2026, 11, 20, 10, 0);
    const day2 = new Date(2026, 11, 25, 14, 0);

    assert.equal(recordFeature('report.open', 2, file, day1), true);
    assert.equal(recordFeature('panel.visual', 1, file, day2), true);
    assert.equal(recordFeature('report.open', 1, file, day2), true);
    assert.equal(recordFeature('/Users/secret/invoice.rptdesign', 1, file, day2), false);
    assert.equal(recordFeature('SELECT * FROM clients', 1, file, day2), false);

    assert.equal(recordTiming('render.pdf', 200, file, day1), true);
    assert.equal(recordTiming('render.pdf', 400, file, day2), true);
    assert.equal(recordTiming('unknown.timing', 100, file, day2), false);

    assert.equal(recordErrorCode('DDL_BLOCKED', file, day2), true);
    assert.equal(recordErrorCode('bad error with spaces', file, day2), false);

    assert.equal(statSync(file).mode & 0o777, 0o600);

    const summary = readFeatureUsage(30, file, day2);
    assert.equal(summary.activeDays, 2);
    assert.deepEqual(summary.features, { 'report.open': 3, 'panel.visual': 1 });
    assert.deepEqual(summary.timings, { 'render.pdf': { count: 2, avgMs: 300, maxMs: 400 } });
    assert.deepEqual(summary.errors, { DDL_BLOCKED: 1 });
    assert.ok(!summary.unusedFeatures.includes('report.open'));
    assert.ok(summary.unusedFeatures.includes('tool.versions'));

    // Window filtering: 3 days includes day2 (Dec 25) but not day1 (Dec 20)
    const short = readFeatureUsage(3, file, day2);
    assert.equal(short.activeDays, 1);
    assert.deepEqual(short.features, { 'report.open': 1, 'panel.visual': 1 });
    assert.deepEqual(short.timings, { 'render.pdf': { count: 1, avgMs: 400, maxMs: 400 } });
  });

  test('coexists with AI usage in usage.json and clears only feature counts', () => {
    const f = path.join(dir, 'shared-usage.json');
    const now = new Date(2026, 11, 25, 12, 0);
    recordUsage('claude', 3, f, now);
    recordFeature('report.save', 2, f, now);
    recordUsage('claude', 1, f, now);

    assert.deepEqual(readUsage(7, f, now), { claude: { messages: 2, changes: 4 } });
    assert.deepEqual(readFeatureUsage(7, f, now).features, { 'report.save': 2 });
    assert.deepEqual(readFeatureUsage(7, f, now).ai, { claude: { messages: 2, changes: 4 } });

    clearFeatureUsage(f, now);
    assert.deepEqual(readFeatureUsage(7, f, now).features, {});
    assert.deepEqual(readUsage(7, f, now), { claude: { messages: 2, changes: 4 } });

    // Prunes entries older than 90 days
    recordFeature('report.open', 1, f, new Date(2027, 5, 1));
    const raw = JSON.parse(readFileSync(f, 'utf8'));
    assert.deepEqual(Object.keys(raw.features), ['2027-06-01']);

    // Survives damaged JSON
    writeFileSync(f, '{broken');
    assert.deepEqual(readFeatureUsage(30, f, now).features, {});
  });

  test('recordProxyUsage maps daemon routes, render timings, mock/live previews, and error codes', () => {
    const f = path.join(dir, 'proxy-usage.json');
    const now = new Date(2026, 11, 25, 12, 0);

    recordProxyUsage({ method: 'POST', pathname: '/api/open', status: 200, file: f, now });
    recordProxyUsage({ method: 'POST', pathname: '/api/save', status: 200, file: f, now });
    recordProxyUsage({
      method: 'POST',
      pathname: '/api/render',
      status: 200,
      reqBody: JSON.stringify({ format: 'PDF' }),
      resHeaders: new Headers({ 'x-render-ms': '320' }),
      file: f,
      now,
    });
    recordProxyUsage({
      method: 'POST',
      pathname: '/api/render',
      status: 200,
      reqBody: JSON.stringify({ format: 'DOCX' }),
      resHeaders: new Headers({ 'x-render-ms': '510', 'x-render-errors': 'minor' }),
      file: f,
      now,
    });
    recordProxyUsage({
      method: 'POST',
      pathname: '/api/element/42/property',
      status: 200,
      reqBody: JSON.stringify({ name: 'color', value: '#000' }),
      file: f,
      now,
    });
    recordProxyUsage({
      method: 'POST',
      pathname: '/api/element/42/property',
      status: 200,
      reqBody: JSON.stringify({ name: 'onCreate', value: 'x = 1;' }),
      file: f,
      now,
    });
    recordProxyUsage({
      method: 'POST',
      pathname: '/api/data/dataset/7/preview',
      status: 200,
      resBody: JSON.stringify({ ok: true, mode: 'mock' }),
      file: f,
      now,
    });
    recordProxyUsage({
      method: 'POST',
      pathname: '/api/data/dataset/7/preview',
      status: 400,
      resBody: JSON.stringify({ ok: false, code: 'DDL_BLOCKED', error: 'DROP TABLE secret' }),
      file: f,
      now,
    });

    const summary = readFeatureUsage(7, f, now);
    assert.deepEqual(summary.features, {
      'report.open': 1,
      'report.save': 1,
      'render.pdf': 1,
      'render.export': 1,
      'render.error': 1,
      'edit.visual_property': 1,
      'edit.script_save': 1,
      'data.preview_mock': 1,
    });
    assert.deepEqual(summary.timings, {
      'render.pdf': { count: 1, avgMs: 320, maxMs: 320 },
      'render.export': { count: 1, avgMs: 510, maxMs: 510 },
    });
    assert.deepEqual(summary.errors, { DDL_BLOCKED: 1 });
  });
});

describe('Frontend usage labels, batching, and feedback bundle', () => {
  test('every allowlisted feature is grouped and labelled in French and English', () => {
    const grouped = FEATURE_GROUPS.flatMap((g) => [...g.features]);
    assert.deepEqual([...grouped].sort(), [...FEATURE_IDS].sort());
    for (const lang of ['fr', 'en']) {
      const text = usageText(lang);
      for (const id of FEATURE_IDS) {
        assert.ok(text.features[id], `missing ${lang} label for ${id}`);
        assert.ok(!text.features[id].includes('\u2014'), `em dash in ${lang} label for ${id}`);
      }
    }
  });

  test('trackFeature coalesces counts and flushes cleanly', async () => {
    const sent = [];
    setUsageSender(async (events) => { sent.push(events); });
    try {
      trackFeature('panel.visual');
      trackFeature('panel.visual');
      trackFeature('tool.versions');
      await flushTrackedFeatures();
      assert.equal(sent.length, 1);
      assert.deepEqual(sent[0], [
        { feature: 'panel.visual', count: 2 },
        { feature: 'tool.versions', count: 1 },
      ]);
      // Second flush with empty queue sends nothing
      await flushTrackedFeatures();
      assert.equal(sent.length, 1);
    } finally {
      setUsageSender(null);
    }
  });

  test('buildFeedbackBundle masks private values in log and omits knownFeatures', () => {
    const bundle = buildFeedbackBundle({
      usage: {
        windowDays: 30,
        activeDays: 2,
        since: '2026-12-03',
        until: '2027-01-02',
        features: { 'report.open': 4 },
        unusedFeatures: ['tool.versions'],
        timings: { 'render.pdf': { count: 2, avgMs: 310, maxMs: 420 } },
        errors: { DDL_BLOCKED: 1 },
        ai: { claude: { messages: 1, changes: 2 } },
        knownFeatures: ['report.open', 'tool.versions'],
      },
      app: { version: '0.1.0', commit: 'abc1234', dirty: false, birtVersion: '4.26', lang: 'fr', platform: 'mac' },
      note: '  PDF preview felt fast  ',
      log: [
        {
          id: 1,
          at: Date.parse('2027-01-02T10:00:00.000Z'),
          level: 'error',
          text: 'Failed on /Users/alice/Dupont/facture.rptdesign for bob@dupont.fr',
          detail: 'Query: SELECT total FROM invoices WHERE id = 987654',
        },
      ],
      now: new Date('2027-01-02T12:00:00.000Z'),
    });

    const text = feedbackBundleText(bundle);
    const parsed = JSON.parse(text);
    assert.equal(parsed.kind, 'birt-studio-feedback');
    assert.equal(parsed.version, 1);
    assert.equal(parsed.note, 'PDF preview felt fast');
    assert.equal(parsed.usage.knownFeatures, undefined);
    assert.deepEqual(parsed.usage.unusedFeatures, ['tool.versions']);
    for (const secret of ['alice', 'Dupont', 'facture', 'bob@dupont.fr', 'invoices', '987654']) {
      assert.ok(!text.includes(secret), `secret leaked into feedback bundle: ${secret}`);
    }
  });
});

describe('Usage HTTP routes', () => {
  let stack;
  before(async () => { stack = await startTestStack({ daemonPort: 4326, bridgePort: 4327 }); });
  after(() => stack?.stop());

  test('records, reads, and clears feature counts through the bridge', async () => {
    const post = await stack.bridgeFetch('/api/settings/usage/events', {
      method: 'POST',
      json: {
        events: [
          { feature: 'panel.code', count: 2 },
          { feature: 'tool.tour', count: 1 },
          { feature: 'not.allowed.secret', count: 9 },
        ],
      },
    });
    assert.equal(post.status, 200);

    const get = await (await stack.bridgeFetch('/api/settings/usage/features?days=30')).json();
    assert.equal(get.ok, true);
    assert.equal(get.features['panel.code'], 2);
    assert.equal(get.features['tool.tour'], 1);
    assert.equal(get.features['not.allowed.secret'], undefined);
    assert.ok(Array.isArray(get.knownFeatures) && get.knownFeatures.length === FEATURE_IDS.length);

    const cleared = await (await stack.bridgeFetch('/api/settings/usage/features?days=30', { method: 'DELETE' })).json();
    assert.equal(cleared.ok, true);
    assert.deepEqual(cleared.features, {});
  });
});
