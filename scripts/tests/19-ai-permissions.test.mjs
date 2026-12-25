// The guards of docs/specs/PERMISSIONS.md that need no running app.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_AGENTS, READ_ONLY_TOOLS, agentEnvironment, buildCommand } from '../../server/ai-plan.mjs';
import { LOCKS, lockProblem } from '../../server/ai-locks.mjs';
import { TOOL_CLASSES, cleanArguments, describeAction, hideSecrets, isReadQuery, isSimpleExpression, outsidePath } from '../../server/ai-permissions.mjs';
import { createGate } from '../../server/ai-gate.mjs';
import { TOOLS } from '../../server/mcp-stdio.mjs';
import { readAiSettings, saveAiSettings } from '../../server/studio-home.mjs';

const AGENTS = ['claude', 'codex', 'opencode', 'kilocode', 'copilot', 'antigravity', 'mistral'];
const names = TOOLS.map((t) => t.name);
const command = (id, mode, level) =>
  buildCommand({
    prov: { id, label: id, models: [] }, model: '', effort: '', mode, level, toolNames: names, prompt: 'hello', cwd: '/tmp/agent',
    mcpEntry: { command: 'node', args: ['/x/mcp-stdio.mjs', '--session', '/tmp/agent/session.json'], env: {} }, mcpJsonPath: '/tmp/agent/mcp.json',
  });

describe('Commands of the agents', () => {
  test('no agent approves its own tools, in any mode and level', () => {
    for (const id of AGENTS) {
      for (const [mode, level] of [['report', 'read'], ['report', 'ask'], ['report', 'apply'], ['help', 'read'], ...(APP_AGENTS.includes(id) ? [['app', 'ask']] : [])]) {
        const { args, files = {} } = command(id, mode, level);
        const all = JSON.stringify([args, files]);
        for (const bad of ['dangerously', 'bypass', '--yolo', '--auto"', '--allow-all', '"never-ask"', '--force', 'danger-full-access', 'auto-approve']) {
          assert.ok(!all.toLowerCase().includes(bad), `${id} ${mode} ${level}: ${bad}`);
        }
      }
    }
  });

  test('only two agents may change BIRT Studio itself', () => {
    for (const id of AGENTS.filter((a) => !APP_AGENTS.includes(a))) assert.throws(() => command(id, 'app', 'ask'));
  });

  test('an agent never receives the variables of BIRT Studio nor a switch that lifts its limits', () => {
    const env = agentEnvironment('copilot', { PATH: '/bin', HOME: '/h', BIRT_STUDIO_HOME: '/x', BIRT_DAEMON_URL: 'u', COPILOT_ALLOW_ALL: '1', DB_PASSWORD: 'p' });
    assert.deepEqual(Object.keys(env).filter((k) => /BIRT|ALLOW_ALL|PASSWORD/.test(k)), []);
    assert.equal(env.PATH, '/bin');
  });

  test('an agent is hidden until proven, when too old, unknown or without its protection', () => {
    const { tested, flags } = LOCKS.claude;
    const help = flags.join('\n');
    assert.equal(lockProblem('claude', tested, help), null);
    assert.ok(lockProblem('claude', '2.0.0', help));
    assert.ok(lockProblem('claude', '3.0.0', help));
    assert.ok(lockProblem('claude', '', help));
    assert.match(lockProblem('claude', tested, flags.slice(1).join('\n')).fr, new RegExp(flags[0]));
    assert.ok(lockProblem('freebuff', '1.0.0', ''));
    assert.ok(lockProblem('someone', '1.0.0', ''));
  });
});

describe('Rules on the tools', () => {
  test('every tool has a class, and none lifts the daemon guard by itself', () => {
    assert.deepEqual(names.filter((n) => !TOOL_CLASSES[n]), []);
    assert.deepEqual(names.filter((n) => TOOL_CLASSES[n] === 'read' && READ_ONLY_TOOLS.includes(n)).sort(), [...READ_ONLY_TOOLS].sort());
    assert.ok(!JSON.stringify(TOOLS).includes('allowDdl'));
  });

  test('an unknown argument or a path in place of a number does not pass', () => {
    const schema = TOOLS.find((t) => t.name === 'birt_preview_data').inputSchema;
    assert.equal('allowDdl' in cleanArguments(schema, { id: 5, allowDdl: true }), false);
    assert.throws(() => cleanArguments(schema, { id: '5/../../save' }));
  });

  test('only a query that surely reads passes without a question', () => {
    for (const q of ['SELECT * FROM t', 'select a from t where b = ?', 'WITH x AS (SELECT 1) SELECT * FROM x']) assert.equal(isReadQuery(q), true, q);
    for (const q of [
      'DELETE FROM t', 'MERGE INTO t USING s ON (1=1)', 'CALL p()', '{call p()}', 'EXEC p', 'EXECUTE p', 'GRANT ALL ON t TO u', 'REVOKE ALL ON t FROM u',
      'SELECT 1; DROP TABLE t', '/* SELECT */ DELETE FROM t', '-- SELECT\nDELETE FROM t', 'SELECT * INTO copy FROM t', 'WITH x AS (DELETE FROM t RETURNING *) SELECT * FROM x',
      "SELECT 1 /*! ; DELETE FROM t */", 'TRUNCATE t', 'do something',
    ]) assert.equal(isReadQuery(q), false, q);
  });

  test('a calculation passes, code does not', () => {
    for (const e of ['row["a"]', 'row["a"] * 1.2', 'dataSetRow["x"] + " kg"']) assert.equal(isSimpleExpression(e), true, e);
    for (const e of ['Packages.java.lang.Runtime.getRuntime().exec("x")', 'java.lang.System.exit(0)', 'eval("x")', 'a = 1; b()', 'this["con" + "structor"]("x")()']) {
      assert.equal(isSimpleExpression(e), false, e);
    }
  });

  describe('Files', () => {
    let dir;
    before(() => {
      dir = mkdtempSync(path.join(os.tmpdir(), 'birt-outside-'));
      mkdirSync(path.join(dir, 'reports'));
      mkdirSync(path.join(dir, 'private'));
      writeFileSync(path.join(dir, 'private', 's.txt'), 's');
      writeFileSync(path.join(dir, 'reports', 'logo.png'), '');
      symlinkSync(path.join(dir, 'private'), path.join(dir, 'reports', 'link'));
    });
    after(() => rmSync(dir, { recursive: true, force: true }));
    test('a path is followed to its real place', () => {
      const place = { reportPath: path.join(dir, 'reports', 'a.rptdesign'), workspace: path.join(dir, 'reports') };
      assert.ok(!outsidePath('logo.png', place));
      for (const p of ['../private/s.txt', 'link/s.txt', path.join(dir, 'private', 's.txt'), 'file:///etc/passwd', '%2e%2e/private/s.txt']) {
        assert.ok(outsidePath(p, place), p);
      }
    });
  });

  test('passwords are hidden from the agent', () => {
    const text = JSON.stringify(hideSecrets({ name: 'odaPassword', value: 'hunter2', url: 'jdbc:mysql://u:hunter2@h/db?password=hunter2' }));
    assert.ok(!text.includes('hunter2'), text);
  });
});

describe('Always asks, whatever the level', () => {
  const report = {
    path: '/r/a.rptdesign', xml: '<report/>', undoLabel: '',
    dataSources: [{ id: 2, name: 'DS', extensionId: 'org.eclipse.birt.report.data.oda.jdbc' }],
    dataSets: [{ id: 3, name: 'Q', type: 'OdaDataSet', dataSource: 'DS', queryText: 'DELETE FROM t' }, { id: 4, name: 'R', type: 'OdaDataSet', dataSource: 'DS', queryText: 'SELECT 1' }],
  };
  const elements = {
    2: { id: 2, type: 'OdaDataSource', name: 'DS', properties: [{ name: 'odaURL', type: 'string', value: 'x' }] },
    4: { id: 4, type: 'OdaDataSet', name: 'R', properties: [{ name: 'queryText', type: 'string', value: 'SELECT 1' }] },
    9: { id: 9, type: 'Label', name: 'L', properties: [{ name: 'color', type: 'color', value: 'red' }], scripts: [{ name: 'onRender', value: '' }] },
  };
  const kinds = async (name, args, rep = report) =>
    (await describeAction(name, args, { report: rep, element: async (id) => elements[id], workspace: '/r' })).reasons.map((r) => r.kind);

  test('save, delete, queries, connections, scripts', async () => {
    assert.deepEqual(await kinds('birt_save', {}), ['save']);
    assert.deepEqual(await kinds('birt_delete_element', { id: 9 }), ['delete']);
    assert.deepEqual(await kinds('birt_preview_data', { id: 3 }), ['sql']);
    assert.deepEqual(await kinds('birt_preview_data', { id: 4 }), []);
    assert.deepEqual(await kinds('birt_render_preview', {}), ['sql'], 'a render runs every query');
    assert.deepEqual(await kinds('birt_set_property', { id: 4, name: 'queryText', value: 'GRANT ALL ON t TO u' }), ['sql']);
    assert.deepEqual(await kinds('birt_set_property', { id: 2, name: 'odaURL', value: 'jdbc:other' }), ['connection']);
    assert.ok((await kinds('birt_create_data_source', { name: 'N', kind: 'jdbc', odaURL: 'jdbc:x' })).includes('connection'));
    assert.deepEqual(await kinds('birt_set_property', { id: 9, name: 'onRender', value: 'doIt()' }), ['script']);
    assert.deepEqual(await kinds('birt_set_property', { id: 9, name: 'neverHeardOf', value: 'x' }), ['unknown']);
    assert.deepEqual(await kinds('birt_set_property', { id: 9, name: 'color', value: 'blue' }), []);
  });

  test('the password of a new connection is not shown', async () => {
    const action = await describeAction('birt_create_data_source', { name: 'N', kind: 'jdbc', odaURL: 'jdbc:x', odaPassword: 'hunter2' }, { report, element: async () => null, workspace: '/r' });
    assert.ok(!JSON.stringify(action).includes('hunter2'));
  });
});

describe('Questions', () => {
  function setup({ level = 'ask', waitMs = 5000 } = {}) {
    const state = { level, xml: '<a/>', ran: [], events: [] };
    const gate = createGate({
      tools: TOOLS,
      run: async (name, args) => { state.ran.push([name, args]); return { ok: true }; },
      report: async () => ({ path: '/r/a.rptdesign', xml: state.xml, undoLabel: '', dataSets: [], dataSources: [] }),
      element: async (id) => ({ id, type: 'Label', name: 'L', properties: [] }),
      selected: async () => null,
      workspace: async () => '/r',
      settings: () => ({ reportLevel: state.level, externalLevel: 'read', appMode: false }),
    });
    const turn = gate.open({ mode: 'report', waitMs, emit: (type, data) => state.events.push([type, data]) });
    const rename = (name = 'N') => gate.call(turn.key, 'birt_rename_element', { id: 9, name });
    const question = async (n = 1) => {
      for (let i = 0; i < 200; i++) {
        const asked = state.events.filter(([t]) => t === 'approval');
        if (asked.length >= n) return asked[n - 1][1];
        await new Promise((r) => setTimeout(r, 5));
      }
      throw new Error('no question');
    };
    return { state, gate, turn, rename, question };
  }

  test('accepted: exactly what was shown runs, once, and a second click does nothing', async () => {
    const { state, gate, rename, question } = setup();
    const done = rename('Total');
    const q = await question();
    assert.deepEqual(q.changes, [{ field: 'name', before: 'L', after: 'Total' }]);
    assert.equal(state.ran.length, 0);
    assert.equal(gate.answer(q.id, 'allow'), true);
    assert.equal(gate.answer(q.id, 'allow'), false);
    await done;
    assert.deepEqual(state.ran, [['birt_rename_element', { id: 9, name: 'Total' }]]);
  });

  test('the agent cannot lift the guard on writing queries itself, also for a render', async () => {
    const { state, gate, turn } = setup();
    for (const name of ['birt_render_preview', 'birt_preview_data']) await gate.call(turn.key, name, { id: 9, allowDdl: true }).catch(() => {});
    assert.ok(state.ran.some(([name]) => name === 'birt_render_preview'));
    for (const [, args] of state.ran) assert.equal(args.allowDdl, false);
  });

  test('refused, unanswered, stopped: nothing runs, and a late click does nothing', async () => {
    const refused = setup();
    const a = refused.rename();
    refused.gate.answer((await refused.question()).id, 'refuse');
    await assert.rejects(a, /refused/);

    const late = setup({ waitMs: 30 });
    await assert.rejects(late.rename(), /Nobody answered/);
    assert.equal(late.gate.answer((await late.question()).id, 'allow'), false);

    const stopped = setup();
    const c = stopped.rename();
    const q = await stopped.question();
    stopped.gate.end(stopped.turn);
    await assert.rejects(c, /no longer valid/);
    assert.equal(stopped.gate.answer(q.id, 'allow'), false);
    await assert.rejects(stopped.rename(), /no longer valid/, 'the key is dead');
    for (const s of [refused, late, stopped]) assert.deepEqual(s.state.ran, []);
  });

  test('the report changed while the question was open: it asks again', async () => {
    const { state, gate, rename, question } = setup();
    const done = rename();
    const first = await question();
    state.xml = '<b/>';
    gate.answer(first.id, 'allow');
    const second = await question(2);
    assert.equal(second.again, true);
    assert.deepEqual(state.ran, []);
    gate.answer(second.id, 'allow');
    await done;
    assert.equal(state.ran.length, 1);
  });

  test('"allow all" covers the other changes of this answer, never a save', async () => {
    const { state, gate, turn, rename, question } = setup();
    const done = rename();
    gate.answer((await question()).id, 'allow-all');
    await done;
    await rename('second');
    assert.equal(state.events.filter(([t]) => t === 'approval').length, 1);
    const save = gate.call(turn.key, 'birt_save', {});
    const q = await question(2);
    assert.equal(q.reasons[0].kind, 'save');
    assert.equal(gate.answer(q.id, 'allow-all'), false, 'cannot be accepted for all');
    gate.answer(q.id, 'refuse');
    await assert.rejects(save);
    const other = gate.open({ mode: 'report', waitMs: 30, emit() {} });
    await assert.rejects(gate.call(other.key, 'birt_rename_element', { id: 9, name: 'x' }), /Nobody/, 'not the next answer');
  });

  test('applying directly still asks before saving', async () => {
    const { state, gate, turn, rename, question } = setup({ level: 'apply' });
    await rename();
    assert.equal(state.ran.length, 1);
    const save = gate.call(turn.key, 'birt_save', {});
    gate.answer((await question()).id, 'refuse');
    await assert.rejects(save);
  });

  test('lowering the level counts at once, raising it at the next message', async () => {
    const low = setup();
    const waiting = low.rename();
    await low.question();
    low.state.level = 'read';
    low.gate.levelChanged();
    await assert.rejects(waiting);
    await assert.rejects(low.rename(), /read-only/);
    const up = setup({ level: 'read' });
    up.state.level = 'apply';
    await assert.rejects(up.rename(), /read-only/);
    assert.deepEqual([...low.state.ran, ...up.state.ran], []);
  });
});

describe('Settings', () => {
  let dir;
  let file;
  before(() => { dir = mkdtempSync(path.join(os.tmpdir(), 'birt-settings-')); file = path.join(dir, 'settings.json'); });
  after(() => rmSync(dir, { recursive: true, force: true }));

  test('no file: the defaults; damaged or unknown: read only, and said', () => {
    assert.deepEqual(readAiSettings(file), { reportLevel: 'ask', externalLevel: 'read', appMode: false });
    for (const text of ['{', '', '{"version":2,"ai":{"reportLevel":"apply"}}', '{"version":1,"ai":{"reportLevel":"all"}}', '{"version":1,"ai":{"appMode":"yes"}}']) {
      writeFileSync(file, text);
      assert.deepEqual(readAiSettings(file), { reportLevel: 'read', externalLevel: 'read', appMode: false, problem: true }, text);
    }
  });

  test('saved for the user only; an unknown level is refused', () => {
    saveAiSettings({ reportLevel: 'apply' }, file);
    assert.equal(readAiSettings(file).reportLevel, 'apply');
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.throws(() => saveAiSettings({ reportLevel: 'all' }, file));
  });
});
