import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AXELOR_INVOICE_REPORT,
  ROOT_DIR,
  findNode,
  startTestStack, useStandInAgents
} from './_harness.mjs';

describe('AI Architecture v2 Modes, Truthful Providers, and Visibility Metadata', () => {
  let stack;

  before(async () => {
    useStandInAgents();
    stack = await startTestStack({ daemonPort: 4183, bridgePort: 4182 });
  });

  after(async () => {
    if (stack) await stack.stop();
  });

  test('GET /api/chat/providers returns truthful Antigravity label and OpenCode models or setupHint', async () => {
    const res = await stack.bridgeFetch('/api/chat/providers');
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.providers) && data.providers.length > 0, 'providers must be non-empty');

    const agy = data.providers.find((p) => p.id === 'antigravity');
    assert.ok(agy, 'Expected antigravity provider');
    assert.equal(agy.label, 'Antigravity');
    assert.ok(!/agy/i.test(agy.label), `antigravity.label must not include "agy", got: ${agy.label}`);

    const oc = data.providers.find((p) => p.id === 'opencode');
    assert.ok(oc, 'Expected opencode provider');
    assert.ok(Array.isArray(oc.models), 'opencode.models must be an array');

    if (oc.models.length > 0) {
      // Go first, then free, then the other providers
      const rank = { go: 0, free: 1, api: 2 };
      const ranks = oc.models.map((m) => rank[m.source]);
      assert.ok(ranks.every((r) => r !== undefined), 'every OpenCode model must name its source');
      assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), 'sources must not be mixed');
    } else {
      assert.ok(
        oc.setupHint && typeof oc.setupHint === 'object',
        'opencode.setupHint must be present when opencode.models is empty',
      );
      assert.ok(
        typeof oc.setupHint.fr === 'string' && oc.setupHint.fr.trim().length > 0,
        'opencode.setupHint.fr must be a non-empty string',
      );
      assert.ok(
        typeof oc.setupHint.en === 'string' && oc.setupHint.en.trim().length > 0,
        'opencode.setupHint.en must be a non-empty string',
      );
    }
  });

  test('POST /api/chat/test probes provider connectivity and rejects nonexistent CLIs', async () => {
    const ocRes = await stack.bridgeFetch('/api/chat/test', {
      method: 'POST',
      json: { provider: 'opencode' },
    });
    assert.equal(ocRes.status, 200, 'POST /api/chat/test for opencode must return HTTP 200');
    const ocData = await ocRes.json();
    assert.equal(typeof ocData.ok, 'boolean', 'Response must contain boolean ok field');
    if (ocData.ok === false) {
      assert.ok(ocData.setupHint, 'setupHint must be included when provider test returns ok=false');
    }

    const badRes = await stack.bridgeFetch('/api/chat/test', {
      method: 'POST',
      json: { provider: 'nonexistent-cli' },
    });
    const badData = await badRes.json().catch(() => ({}));
    assert.ok(
      badRes.status === 400 || badData.ok === false,
      `Expected HTTP 400 or ok=false for nonexistent-cli, got status=${badRes.status}, body=${JSON.stringify(badData)}`,
    );
    assert.equal(badData.ok, false, 'nonexistent-cli test must return ok=false');
  });

  test('POST /api/chat/dry-run builds isolated plans for report, help, and app modes', async () => {
    const repoRoot = path.resolve(ROOT_DIR);
    const tmpRoot = path.resolve(os.tmpdir());

    // 1. Report mode
    const reportRes = await stack.bridgeFetch('/api/chat/dry-run', {
      method: 'POST',
      json: {
        provider: 'claude',
        mode: 'report',
        message: 'Rename the main table header labels cleanly.',
        lang: 'en',
      },
    });
    assert.equal(reportRes.status, 200, 'dry-run report mode must return HTTP 200');
    const reportPlan = await reportRes.json();
    assert.equal(reportPlan.ok, true);
    assert.equal(typeof reportPlan.cwd, 'string');
    assert.notEqual(
      path.resolve(reportPlan.cwd),
      repoRoot,
      'report mode cwd must be temporary agent workspace, not repo root',
    );
    assert.ok(
      path.resolve(reportPlan.cwd).startsWith(tmpRoot) || reportPlan.cwd.includes('birt-studio-agent'),
      `report mode cwd should point to temp agent workspace, got: ${reportPlan.cwd}`,
    );
    assert.equal(typeof reportPlan.prompt, 'string');
    assert.match(
      reportPlan.prompt,
      /birt-studio|birt_get_state/i,
      'report mode prompt must reference birt-studio MCP tools',
    );

    // 2. Help mode
    const helpRes = await stack.bridgeFetch('/api/chat/dry-run', {
      method: 'POST',
      json: {
        provider: 'claude',
        mode: 'help',
        message: 'Comment utiliser les groupes de tableau et la vue donnees ?',
        lang: 'fr',
      },
    });
    assert.equal(helpRes.status, 200, 'dry-run help mode must return HTTP 200');
    const helpPlan = await helpRes.json();
    assert.equal(helpPlan.ok, true);
    assert.equal(typeof helpPlan.cwd, 'string');
    assert.notEqual(
      path.resolve(helpPlan.cwd),
      repoRoot,
      'help mode cwd must be temporary agent workspace, not repo root',
    );
    assert.equal(typeof helpPlan.prompt, 'string');
    assert.match(
      helpPlan.prompt,
      /read[- ]only|lecture seule|do not (modify|edit|change|call)|ne pas modifier|sans modifier|ne modifi|never (modify|edit|mutate)/i,
      'help mode prompt must enforce read-only Q&A',
    );
    assert.match(
      helpPlan.prompt,
      /Donn[eé]es & Groupes|Explorateur/i,
      'help mode prompt must include grounded content loaded from docs/USER_GUIDE.md',
    );

    // 3. App mode
    const appRes = await stack.bridgeFetch('/api/chat/dry-run', {
      method: 'POST',
      json: {
        provider: 'claude',
        mode: 'app',
        message: 'Add a keyboard shortcut to toggle the data explorer.',
        lang: 'en',
      },
    });
    assert.equal(appRes.status, 200, 'dry-run app mode must return HTTP 200');
    const appPlan = await appRes.json();
    assert.equal(appPlan.ok, true);
    assert.equal(typeof appPlan.cwd, 'string');
    assert.equal(
      path.resolve(appPlan.cwd),
      repoRoot,
      `app mode cwd must be BIRT Studio repo root (${repoRoot}), got: ${appPlan.cwd}`,
    );
    assert.equal(typeof appPlan.prompt, 'string');
    assert.ok(appPlan.prompt.includes('daemon/'), 'app mode prompt must describe daemon/');
    assert.ok(appPlan.prompt.includes('server/'), 'app mode prompt must describe server/');
    assert.ok(appPlan.prompt.includes('web/'), 'app mode prompt must describe web/');
    assert.match(
      appPlan.prompt,
      /build-daemon\.sh|pnpm build|node --test/i,
      'app mode prompt must include build/test commands',
    );
  });

  test('POST /api/chat/app-rollback rejects path traversal escaping repo root with HTTP 400', async () => {
    const res = await stack.bridgeFetch('/api/chat/app-rollback', {
      method: 'POST',
      json: {
        files: ['../../etc/passwd'],
        paths: ['../../etc/passwd'],
      },
    });
    assert.equal(res.status, 400, 'app-rollback must reject path traversal with HTTP 400');
    const data = await res.json().catch(() => ({}));
    assert.equal(data.ok, false);
  });

  test('Axelor Invoice.rptdesign exposes hasVisibility on body elements and masterPages[0].orientation', async (t) => {
    if (!existsSync(AXELOR_INVOICE_REPORT)) {
      t.skip(`Axelor Invoice.rptdesign not present at ${AXELOR_INVOICE_REPORT}`);
      return;
    }

    const openRes = await stack.bridgeFetch('/api/open', {
      method: 'POST',
      json: { path: AXELOR_INVOICE_REPORT },
    });
    assert.equal(openRes.status, 200, 'POST /api/open on Axelor Invoice.rptdesign must return 200');
    const report = await openRes.json();

    const visibleGuardedNode = findNode(report.body, (n) => n.hasVisibility === true);
    assert.ok(
      visibleGuardedNode,
      'Expected at least one body element in Axelor Invoice.rptdesign with hasVisibility === true',
    );

    const mp0 = report.masterPages?.[0];
    assert.ok(mp0, 'Expected masterPages[0] in Axelor Invoice.rptdesign');
    assert.equal(typeof mp0.orientation, 'string', 'masterPages[0].orientation must be a string');
    assert.ok(mp0.orientation.length > 0, 'masterPages[0].orientation must be non-empty');
  });
});
