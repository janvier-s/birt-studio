// The check before delivery, and what is only shown to people who work with Axelor.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { READ_ONLY_TOOLS } from '../../server/ai-plan.mjs';
import { TOOL_CLASSES } from '../../server/ai-permissions.mjs';
import { structureOnly } from '../../server/ai-web.mjs';
import { TOOLS } from '../../server/mcp-stdio.mjs';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { AXELOR_TEXTS, axelorSeen, noteAxelorReport, resolveAxelorVisibility } = await import('../../web/src/lib/axelor-mode.ts');
const { DIAGNOSTICS_TEXTS, findingRef, overflowIds } = await import('../../web/src/lib/diagnostics-text.ts');
const { matchCommands, parseCommand } = await import('../../web/src/lib/slash-commands.ts');
const { finishTour, nextTour, pauseTour, TOUR_IDS, tourIds } = await import('../../web/src/lib/tours.ts');
const { getMessages } = await import('../../web/src/i18n.ts');
const { withoutAxelor } = await import('../../web/src/lib/no-axelor-text.ts');
const { setSetting } = await import('../../web/src/lib/settings.ts');

const report = (body, { parameters = '', sources = '', sets = '', page = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
    <property name="units">mm</property>
    <parameters>${parameters}</parameters>
    <data-sources>${sources}</data-sources>
    <data-sets>${sets}</data-sets>
    <page-setup><simple-master-page name="Page" id="3">${page}</simple-master-page></page-setup>
    <body>${body}</body>
</report>`;
const parameter = (name, id, value) => `<scalar-parameter name="${name}" id="${id}"><property name="valueType">static</property><property name="dataType">string</property>${value === undefined ? '' : `<simple-property-list name="defaultValue"><value type="constant">${value}</value></simple-property-list>`}</scalar-parameter>`;
const source = (url = 'jdbc:postgresql://db.example:5432/shop') => `<oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="Base" id="6"><property name="odaURL">${url}</property><property name="odaUser">bob</property><encrypted-property name="odaPassword" encryptionID="base64">c2VjcmV0</encrypted-property></oda-data-source>`;
const set = (name, id, columns = ['id', 'amount'], query = 'select id, amount from sales') => `<oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="${name}" id="${id}">
  <list-property name="resultSet">${columns.map((c, i) => `<structure><property name="position">${i + 1}</property><property name="name">${c}</property><property name="nativeName">${c}</property><property name="dataType">string</property></structure>`).join('')}</list-property>
  <property name="dataSource">Base</property><xml-property name="queryText"><![CDATA[${query}]]></xml-property></oda-data-set>`;
const binding = (name, column = name) => `<structure><property name="name">${name}</property><expression name="expression" type="javascript">dataSetRow["${column}"]</expression><property name="dataType">string</property></structure>`;
const data = (id, column) => `<data id="${id}"><property name="resultSetColumn">${column}</property></data>`;
const table = (id, bindings, inside) => `<table id="${id}"><property name="dataSet">Sales</property><list-property name="boundDataColumns">${bindings}</list-property><column id="${id + 1}"/><detail><row id="${id + 2}"><cell id="${id + 3}">${inside}</cell></row></detail></table>`;
const grid = (id, ...columns) => `<grid id="${id}">${columns.map(([width, more = ''], i) => `<column id="${id + 1 + i}"><property name="width">${width}</property>${more}</column>`).join('')}<row id="${id + 20}">${columns.map((_, i) => `<cell id="${id + 21 + i}"/>`).join('')}</row></grid>`;
const image = (id, uri, type = 'constant') => `<image id="${id}"><property name="source">file</property>${uri === null ? '' : `<expression name="uri" type="${type}">${uri}</expression>`}</image>`;
const A4 = '<property name="type">a4</property><property name="leftMargin">10mm</property><property name="rightMargin">10mm</property>';

describe('GET /api/diagnostics', () => {
  let stack;
  let dir;
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-95-')));
    writeFileSync(path.join(dir, 'here.png'), 'x');
    stack = await startTestStack({ daemonPort: 4750, bridgePort: 4751 });
  });
  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });
  async function open(xml) {
    const file = path.join(dir, 'report.rptdesign');
    writeFileSync(file, xml);
    const res = await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } });
    assert.equal(res.status, 200, await res.clone().text());
    return res.json();
  }
  async function check(xml, query = '') {
    if (xml) await open(xml);
    const res = await stack.bridgeFetch(`/api/diagnostics${query}`);
    assert.equal(res.status, 200, await res.clone().text());
    return res.json();
  }
  const places = (answer, category, severity) => answer.findings.filter((f) => f.category === category && (!severity || f.severity === severity)).map((f) => f.elementId);

  test('a report without a problem has none, and the answer has its full form', async () => {
    const answer = await check(report(table(10, binding('id'), data(20, 'id')), { sources: source(), sets: set('Sales', 7), page: A4 }));
    assert.deepEqual(answer, { ok: true, isAxelor: false, counts: { error: 0, warning: 0, info: 0 }, findings: [] });
  });

  test('a data item that reads a column nobody bound', async () => {
    const answer = await check(report(table(10, binding('id'), data(20, 'id') + data(21, 'gone')), { sources: source(), sets: set('Sales', 7) }));
    assert.deepEqual(places(answer, 'binding'), [21]);
    // The engine says it too: once is enough
    assert.equal(answer.findings.length, 1, JSON.stringify(answer.findings));
    const [found] = answer.findings;
    assert.equal(found.id, 'diag-1');
    assert.equal(found.severity, 'error');
    assert.equal(found.elementName, 'Data #21');
    for (const key of ['messageFr', 'messageEn', 'fixPromptFr', 'fixPromptEn']) assert.match(found[key], /gone/, key);
    assert.equal(answer.counts.error, 1);
  });

  test('a formula that reads a column the data set lacks: an error when it is shown, else only told', async () => {
    const wrong = binding('id') + binding('total', 'totl');
    const base = { sources: source(), sets: set('Sales', 7) };
    assert.deepEqual(places(await check(report(table(10, wrong, data(20, 'total')), base)), 'binding', 'error'), [10]);
    assert.deepEqual(places(await check(report(table(10, wrong, data(20, 'id')), base)), 'binding', 'info'), [10]);
  });

  test('a column named by the query is not missing, even when the kept columns are older', async () => {
    const sets = set('Sales', 7, ['id'], 'select id, amount as total from sales');
    assert.deepEqual(places(await check(report(table(10, binding('total'), data(20, 'total')), { sources: source(), sets })), 'binding'), []);
  });

  test('images: no file, a file that is not there, and those that cannot be judged', async () => {
    const answer = await check(report([
      image(10, null), image(11, 'gone.png'), image(12, '"gone too.png"', 'javascript'), image(13, 'here.png'), image(14, path.join(dir, 'here.png')),
      image(15, 'params["Folder"].value + "/logo.png"', 'javascript'), image(16, 'https://example.org/logo.png'),
    ].join('')));
    assert.deepEqual(places(answer, 'image'), [10, 11, 12]);
    // The engine says the same of an empty image: once is enough
    assert.deepEqual(answer.findings.filter((f) => f.elementId === 10).length, 1);
  });

  test('columns wider than the page between its margins, with 2 mm to spare', async () => {
    const hide = '<list-property name="visibility"><structure><property name="format">all</property><expression name="valueExpr" type="javascript">params["x"].value</expression></structure></list-property>';
    const body = grid(100, ['100mm'], ['95mm']) + grid(200, ['100mm'], ['91mm']) + grid(300, ['8in']) + grid(400, ['100%'], ['50mm']) + grid(500, ['150mm'], ['100mm', hide]);
    const answer = await check(report(body, { page: A4 }));
    assert.deepEqual(places(answer, 'width'), [100, 300]);
    assert.match(answer.findings.find((f) => f.elementId === 100).messageEn, /195 mm wide.*190 mm/);
    assert.deepEqual([...overflowIds(answer.findings)], [100, 300]);
    const landscape = await check(report(body, { page: `${A4}<property name="orientation">landscape</property>` }));
    assert.deepEqual(places(landscape, 'width'), []);
  });

  test('a page without a size counts as A4', async () => {
    const margins = '<property name="leftMargin">0mm</property><property name="rightMargin">0mm</property>';
    assert.deepEqual(places(await check(report(grid(100, ['213mm']) + grid(200, ['211mm']), { page: margins })), 'width'), [100]);
  });

  test('a data set that nothing uses, not one that fills the list of a parameter', async () => {
    const list = parameter('Pick', 30).replace('static', 'dynamic').replace('</scalar', '<property name="dataSetName">Choices</property></scalar');
    const answer = await check(report(table(10, binding('id'), data(20, 'id')), { parameters: list, sources: source(), sets: set('Sales', 7) + set('Choices', 8) + set('Left', 9) }));
    assert.deepEqual(places(answer, 'dataset'), [9]);
  });

  test('a font that this computer lacks, on the element that asks for it', async () => {
    const answer = await check(report('<label id="10"><property name="fontFamily">No Such Font 95</property><text-property name="text">x</text-property></label>'));
    assert.deepEqual(places(answer, 'font'), [10]);
  });

  test('the database logins: only for Axelor, and never their value', async () => {
    const own = { sources: source(), sets: set('Sales', 7) };
    const body = table(10, binding('id'), data(20, 'id'));
    assert.deepEqual(places(await check(report(body, own)), 'axelor'), []);
    assert.deepEqual(places(await check(null, '?axelor=1'), 'axelor'), [6, 6, 6]);
    const forAxelor = report(body, { ...own, parameters: parameter('AttachmentPath', 40) + parameter('Password', 41, 'secret') });
    const answer = await check(forAxelor);
    assert.equal(answer.isAxelor, true);
    assert.deepEqual(places(answer, 'axelor').sort((a, b) => a - b), [6, 6, 6, 41]);
    assert.doesNotMatch(JSON.stringify(answer), /secret|c2VjcmV0|db\.example|bob/);
    const off = await check(null, '?axelor=0');
    assert.deepEqual([off.isAxelor, places(off, 'axelor')], [true, []]);
  });

  test('the report says whether it is made for Axelor', async () => {
    assert.equal((await open(report(''))).isAxelor, false);
    assert.equal((await open(report('', { parameters: parameter('AttachmentPath', 40) }))).isAxelor, true);
  });

  test('checking changes nothing', async () => {
    const before = await open(report(image(10, null), { sources: source(), sets: set('Left', 9) }));
    await check(null);
    const now = await (await stack.bridgeFetch('/api/report')).json();
    assert.deepEqual([now.xml, now.canUndo, now.needsSave], [before.xml, before.canUndo, before.needsSave]);
  });
});

test('the AI may check a report at every level, and its texts stay here while the web is on', () => {
  assert.ok(TOOLS.some((tool) => tool.name === 'birt_check_report'));
  assert.equal(TOOL_CLASSES.birt_check_report, 'read');
  assert.ok(READ_ONLY_TOOLS.includes('birt_check_report'));
  const kept = structureOnly('birt_check_report', { findings: [{ category: 'image', message: '/Users/me/logo.png', fix: '/Users/me/logo.png' }, { category: 'binding', message: 'm' }] });
  assert.doesNotMatch(JSON.stringify(kept), /Users/);
  assert.equal(kept.findings[1].message, 'm');
});

test('resolveAxelorVisibility: every mode, report and past', () => {
  const cases = [
    // mode, report, seen: for the report, for the app
    ['auto', false, false, false, false], ['auto', false, true, false, true], ['auto', true, false, true, true], ['auto', true, true, true, true],
    ['auto', undefined, undefined, false, false],
    ['on', false, false, true, true], ['on', undefined, undefined, true, true], ['on', true, true, true, true],
    ['off', false, false, false, false], ['off', true, true, false, false],
  ];
  for (const [mode, reportIsAxelor, hasSeenAxelor, forCurrentReport, forWorkspaceUi] of cases) {
    assert.deepEqual(resolveAxelorVisibility({ mode, reportIsAxelor, hasSeenAxelor }), { forCurrentReport, forWorkspaceUi }, `${mode} ${reportIsAxelor} ${hasSeenAxelor}`);
  }
});

describe('The page, without Axelor', () => {
  beforeEach(() => {
    const kept = new Map();
    globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  });

  test('an Axelor report is remembered in automatic mode only', () => {
    noteAxelorReport(false);
    assert.equal(axelorSeen(), false);
    setSetting('axelorMode', 'off');
    noteAxelorReport(true);
    assert.equal(axelorSeen(), false);
    setSetting('axelorMode', 'auto');
    noteAxelorReport(true);
    assert.equal(axelorSeen(), true);
  });

  test('the command /axelor is neither listed nor read', () => {
    assert.equal(parseCommand('/axelor').id, 'axelor');
    assert.equal(parseCommand('/axelor', 'report', false), null);
    assert.equal(parseCommand('/vérifier', 'help', false).id, 'check');
    assert.ok(!matchCommands('/', 'fr', 'report', false).some((c) => c.id === 'axelor'));
  });

  test('its tour does not count, is not suggested, and does not hold back the others', () => {
    assert.deepEqual(tourIds(true), [...TOUR_IDS]);
    const others = TOUR_IDS.filter((id) => id !== 'axelor');
    assert.deepEqual(tourIds(false), others);
    assert.equal(nextTour(others, null, true).tour, 'axelor');
    assert.equal(nextTour(others, null, false), null);
    assert.equal(nextTour(['start'], { tour: 'axelor', step: 1 }, false).tour, 'layout');
    assert.equal(finishTour('code', false).topic, undefined);
    assert.equal(finishTour('terminal', false).topic, undefined);
    assert.equal(finishTour('git', false).topic, 'expert');
    for (const id of others) finishTour(id, false);
    assert.equal(finishTour('ai', false).next, undefined);
    pauseTour(null);
  });
});

test('without Axelor, the expert AI tour and what the assistant says it can do never name it', () => {
  for (const [lang, eclipse] of [['fr', false], ['fr', true], ['en', false]]) {
    const all = getMessages(lang, eclipse);
    const t = withoutAxelor(all, lang);
    assert.match(all.aiAbilities.report.text, /Axelor/);
    const { axelor, ...steps } = t.tour.list.aiPro.steps;
    assert.doesNotMatch(JSON.stringify([t.aiAbilities, t.tour.list.aiPro.about, steps, axelor, t.tour.tips.aiPro, Object.values(t.tour.aiProPractice)]), /axelor|DBName/i);
    assert.deepEqual(Object.keys(t.tour.list.aiPro.steps), Object.keys(all.tour.list.aiPro.steps));
    assert.equal(t.aiAbilities.report.text.split('\n').length, all.aiAbilities.report.text.split('\n').length);
    assert.equal(withoutAxelor(all, lang), t, 'the same result each time');
  }
});

test('the texts: both languages, no em dash, and a general audit that does not speak of Axelor', () => {
  const keys = (value) => (typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => [k, ...keys(v)]) : []);
  for (const texts of [AXELOR_TEXTS, DIAGNOSTICS_TEXTS]) assert.deepEqual(keys(texts.fr), keys(texts.en));
  for (const { audit } of Object.values(AXELOR_TEXTS)) assert.doesNotMatch(JSON.stringify(audit), /axelor/i);
  for (const file of [
    'web/src/lib/axelor-mode.ts', 'web/src/lib/diagnostics-text.ts', 'web/src/lib/use-diagnostics.ts', 'web/src/components/DiagnosticsDrawer.tsx',
    'web/src/components/visual/WidthWarning.tsx', 'daemon/src/birtstudio/DiagnosticsService.java', 'scripts/tests/95-diagnostics-axelor.test.mjs',
  ]) assert.doesNotMatch(readFileSync(path.join(ROOT_DIR, file), 'utf8'), /\u2014/, file);
});

test('a finding goes to the AI with its element', () => {
  const finding = { id: 'diag-1', severity: 'error', category: 'image', elementId: 5, messageFr: 'Le fichier manque', messageEn: 'The file is missing', fixPromptFr: '', fixPromptEn: '' };
  const ref = findingRef(finding, 'fr', '[Element 5]');
  assert.equal(ref.label, 'Le fichier manque');
  assert.match(ref.text, /The file is missing\n\[Element 5\]/);
});
