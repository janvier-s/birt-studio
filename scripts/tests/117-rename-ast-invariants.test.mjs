// A rename reads the code as BIRT does: what only looks like the name stays, and `preview` tells the truth for any element.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

let stack, dir, seq = 0;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'birt-rename-ast-'));
  stack = await startTestStack({ daemonPort: 4820, bridgePort: 4821 });
});
after(async () => {
  await stack?.stop();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

// ---- Requests ---------------------------------------------------------------

async function send(route, json = {}) {
  const res = await stack.daemonFetch('/api/' + route, { method: 'POST', json });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

async function post(route, json) {
  const { status, data } = await send(route, json);
  assert.equal(status, 200, `${route}: ${status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

const report = async () => (await stack.daemonFetch('/api/report')).json();

async function rendered(parameters = {}) {
  const res = await stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: parameters } });
  const html = await res.text();
  assert.ok(res.ok, `render ${res.status} ${html.slice(0, 300)}`);
  return html.split(/<body\b[^>]*>/i).at(-1).replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function open(xml) {
  const path = join(dir, `${++seq}.rptdesign`);
  writeFileSync(path, xml);
  return { path, opened: await post('open', { path }) };
}

/** One undo step, redo, and the saved file. Gives the renamed text. */
async function renames(xml, route, body) {
  const { path, opened } = await open(xml);
  await post(route, body);
  const renamed = (await report()).xml;
  const undone = await post('undo');
  assert.equal(undone.xml, opened.xml, 'one undo gives the first text back');
  assert.equal(undone.canUndo, false, 'it was one step');
  assert.equal((await post('redo')).xml, renamed, 'redo gives the renamed text back');
  await post('save');
  assert.equal((await post('open', { path })).xml, renamed, 'the file has the renamed text');
  return renamed;
}

async function unchanged(opened) {
  const now = await report();
  assert.equal(now.xml, opened.xml, 'the report is as it was');
  assert.equal(now.canUndo, false, 'there is nothing to undo');
}

async function refused(xml, route, body, code) {
  const { opened } = await open(xml);
  const res = await send(route, body);
  assert.deepEqual([res.status, res.data.code], [409, code], JSON.stringify(res.data).slice(0, 300));
  await unchanged(opened);
}

/** What a preview tells, with nothing changed. */
async function preview(xml, id, name = 'Next') {
  const { opened } = await open(xml);
  const seen = await post(`element/${id}/rename`, { name, preview: true });
  await unchanged(opened);
  assert.equal(seen.newName, name);
  return { count: seen.count, ids: [...seen.ids].sort((a, b) => a - b), name: seen.name };
}

// ---- Reports ----------------------------------------------------------------

const js = (name, code) => `<expression name="${name}" type="javascript"><![CDATA[${code}]]></expression>`;
const prop = (name, value) => `<property name="${name}">${value}</property>`;
const SOURCE = `<data-sources><oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DS" id="4">
    ${prop('odaDriverClass', 'org.apache.derby.iapi.jdbc.AutoloadedDriver')}${prop('odaURL', 'jdbc:derby:memory:birt-117;create=true')}</oda-data-source></data-sources>`;
const wrap = (inner) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">${inner}</report>`;
const page = '<page-setup><simple-master-page name="Simple" id="2"/></page-setup>';
const query = (name, id, sql, extra = '') => `<oda-data-set extensionID="org.eclipse.birt.report.data.oda.jdbc.JdbcSelectDataSet" name="${name}" id="${id}">
  ${extra}${prop('dataSource', 'DS')}<xml-property name="queryText"><![CDATA[${sql}]]></xml-property></oda-data-set>`;
const ONE = query('Q', 5, "SELECT 'Alpha' AS NAME FROM SYSIBM.SYSDUMMY1");
const withData = (sets, body, more = '') => wrap(`${more}${SOURCE}<data-sets>${sets}</data-sets>${page}<body>${body}</body>`);
const text = (id, code) => `<text-data id="${id}">${js('valueExpr', code)}</text-data>`;
const html = (id, content) => `<text id="${id}">${prop('contentType', 'html')}<text-property name="content"><![CDATA[${content}]]></text-property></text>`;
const script = (id, code) => `<label id="${id}"><method name="onCreate"><![CDATA[${code}]]></method><text-property name="text">x</text-property></label>`;
const binding = (name, code, extra = '') => `<structure>${prop('name', name)}${extra}${js('expression', code)}</structure>`;
const bindings = (...all) => `<list-property name="boundDataColumns">${all.join('')}</list-property>`;
const table = (id, head, items, more = '') => `<table name="T${id}" id="${id}">${head}<column id="${id + 1}"/>${more}<detail><row id="${id + 2}"><cell id="${id + 3}">${items}</cell></row></detail></table>`;
const parameter = (name, id) => `<scalar-parameter name="${name}" id="${id}">${prop('dataType', 'string')}${prop('controlType', 'text-box')}</scalar-parameter>`;
const variables = (...names) => `<property name="pageVariables">${names.map((n) => `<variable-element name="${n}">${js('value', `"${n}"`)}</variable-element>`).join('')}</property>`;
const chart = (id, code, head) => `<extended-item extensionName="Chart" id="${id}"><xml-property name="xmlRepresentation"><![CDATA[<model:ChartWithoutAxes xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:model="http://www.birt.eclipse.org/ChartModel" xmlns:layout="http://www.birt.eclipse.org/ChartModelLayout" xmlns:type="http://www.birt.eclipse.org/ChartModelType"><Version>2.6.1</Version><Type>Pie Chart</Type><Block><Children xsi:type="layout:TitleBlock"><Label><Caption><Value>Title</Value><Font/></Caption></Label></Children><Children xsi:type="layout:Plot"/><Children xsi:type="layout:Legend"/></Block><SeriesDefinitions><Series xsi:type="type:PieSeries"><DataDefinition><Definition>${code.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}</Definition></DataDefinition></Series></SeriesDefinitions></model:ChartWithoutAxes>]]></xml-property>${head}</extended-item>`;

const decoded = (s) => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');
/** The formula, script or content of an item. */
function codeOf(xml, id) {
  const part = xml.slice(xml.search(new RegExp(` id="${id}"`)));
  const found = part.match(/<(expression name="valueExpr"|method|text-property name="content")[^>]*>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))</);
  return found[2] ?? decoded(found[3]);
}

/** Each case is `[code]` when it stays, or `[code, expected]`. All of them are in one report, renamed once. */
async function follow(cases, item, write, route, body) {
  const xml = await renames(write(cases.map(([code], i) => item(100 + i, code)).join('')), route, body);
  cases.forEach(([code, expected = code], i) => assert.equal(codeOf(xml, 100 + i), expected));
}

// ---- 1. What code reads ---------------------------------------------------------

describe('only what reads the name is renamed', () => {
  const inParameters = (body) => wrap(`<parameters>${parameter('Old', 50)}</parameters>${page}<body>${body}</body>`);

  test('a parameter in formulas', () => follow([
    ['params["Old"].value', 'params["Next"].value'],
    ["params [ 'Old' ] .value", "params [ 'Next' ] .value"],
    ['params.Old.value', 'params["Next"].value'],
    ['params /* a */ . /* b */ Old /* params.Old */', 'params /* a */ [ /* b */ "Next"] /* params.Old */'],
    ['(params).Old', '(params)["Next"]'],
    ['params?.Old', 'params?.["Next"]'],
    ['params["\\u004fld"].value', 'params["Next"].value'],
    ['params.\\u004fld.value', 'params["Next"].value'],
    ['params[`Old`].value', 'params["Next"].value'],
    ['`${params.Old} params.Old`', '`${params["Next"]} params.Old`'],
    ['// params.Old\nparams.Old // params["Old"]', '// params.Old\nparams["Next"] // params["Old"]'],
    ['/params.Old/.test("params.Old") + params.Old', '/params.Old/.test("params.Old") + params["Next"]'],
    ['"é😀" + params.Old + \'params["Old"]\'', '"é😀" + params["Next"] + \'params["Old"]\''],
    ['reportContext.getParameterValue("Old") + reportContext.getParameterDisplayText( \'Old\' )', 'reportContext.getParameterValue("Next") + reportContext.getParameterDisplayText( \'Next\' )'],
    ["reportContext.evaluate('params[\"Old\"].value')", "reportContext.evaluate('params[\"Next\"].value')"],
    ['params["Old" + 1] + params[Old] + params.Older + params["Old "]'],
    ['var o = {params: {Old: 1}}; o.params.Old + ({params: {Old: 2}}).params["Old"] + this.params.Old'],
    ['var o = {getParameterValue: function (n) { return n; }}; o.getParameterValue("Old")'],
    ['function getParameterValue(n) { return n; } getParameterValue("Old")'],
    // BIRT cannot run it either
    ['params.Old + ('],
  ], text, inParameters, 'element/50/rename', { name: 'Next', agreed: true }));

  test('a variable of the script that hides the one of BIRT', () => follow([
    ['(function (params) { return params.Old; })({Old: 1}) + params.Old', '(function (params) { return params.Old; })({Old: 1}) + params["Next"]'],
    ['(params => params.Old)({Old: 1})'],
    ['(({params}) => params.Old)({params: {Old: 1}})'],
    ['var params = {Old: 1}; params.Old'],
    ['var {params} = {params: {Old: 1}}; params.Old'],
    ['{ let params = {Old: 1}; params.Old; } params.Old', '{ let params = {Old: 1}; params.Old; } params["Next"]'],
    ['for (let params of [{Old: 1}]) params.Old; params.Old', 'for (let params of [{Old: 1}]) params.Old; params["Next"]'],
    ['try { throw {Old: 1}; } catch (params) { params.Old; } params.Old', 'try { throw {Old: 1}; } catch (params) { params.Old; } params["Next"]'],
    ['(function () { if (true) { var params = {Old: 1}; } return function () { return params.Old; }; })()()'],
    ['(function () { params = 1; var x; return params.Old; })', '(function () { params = 1; var x; return params["Next"]; })'],
    ['(function (x = params.Old, params) { return x; })()'],
    ['(function (x = params.Old) { return x; })()', '(function (x = params["Next"]) { return x; })()'],
  ], text, inParameters, 'element/50/rename', { name: 'Next', agreed: true }));

  test('a page variable', () => follow([
    ['vars["caf"] + vars.caf + vars.café + "vars.caf"', 'vars["Next"] + vars["Next"] + vars.café + "vars.caf"'],
    ['reportContext.getPageVariable("caf"); reportContext.setPageVariable("caf", "caf")', 'reportContext.getPageVariable("Next"); reportContext.setPageVariable("Next", "caf")'],
    ['var o = {vars: {caf: 1}}; o.vars.caf /* vars.caf */'],
  ], text, (body) => wrap(`${page}<body>${body}</body>${variables('caf', 'café')}`), 'variables', { op: 'update', oldName: 'caf', name: 'Next' }));

  test('a style in scripts', () => follow([
    ['this.setStyleName("Old"); this.getStyle().styleName = \'Old\';', 'this.setStyleName("Next"); this.getStyle().styleName = \'Next\';'],
    ['var s = this.getStyle(); s.styleName = "Old"; s.styleName == "Old";', 'var s = this.getStyle(); s.styleName = "Next"; s.styleName == "Old";'],
    ['var o = {}; o.styleName = "Old"; var p = {in: {}}; p.in.styleName = "Old"; // this.styleName = "Old"'],
    ['var o = {el: this}; o.el.styleName = "Old";', 'var o = {el: this}; o.el.styleName = "Next";'],
    ['function Mine() {} var m = new Mine(); m.styleName = "Old"; m.setStyleName("Old");'],
  ], script, (body) => wrap(`<styles><style name="Old" id="40">${prop('color', 'red')}</style></styles>${page}<body>${body}</body>`), 'element/40/rename', { name: 'Next' }));

  test('a data set and a data source by their names', async () => {
    const cases = (list, kind, old, next) => [
      [`reportContext.getDesignHandle().find${kind}("${old}")`, `reportContext.getDesignHandle().find${kind}("${next}")`],
      [`report.get${kind}('${old}') + report.${list}["${old}"] + ${list}.${old}`, `report.get${kind}('${next}') + report.${list}["${next}"] + ${list}["${next}"]`],
      [`var o = {${list}: {${old}: 1}}; o.${list}.${old} + "${list}.${old}" + find${kind}s("${old}")`],
    ];
    const write = (body) => withData(ONE, body);
    await follow(cases('dataSets', 'DataSet', 'Q', 'Next'), text, write, 'element/5/rename', { name: 'Next' });
    await follow(cases('dataSources', 'DataSource', 'DS', 'Next'), text, write, 'element/4/rename', { name: 'Next' });
  });

  test('a column binding, at any depth', async () => {
    const inner = (body) => table(60, prop('dataSet', 'Q') + bindings(binding('Old', '1')), body);
    const write = (body) => withData(ONE, table(10, prop('dataSet', 'Q') + bindings(binding('Old', 'dataSetRow["NAME"]'), binding('Old-b', '2')), inner(body)));
    await follow([
      ['row._outer.Old + row["_outer"]["Old"] + row.Old + row["Old"]', 'row._outer["Next"] + row["_outer"]["Next"] + row.Old + row["Old"]'],
      ['var b = 1; row._outer.Old-b + "row._outer.Old"', 'var b = 1; row._outer["Next"]-b + "row._outer.Old"'],
      ['({row: {_outer: {Old: 1}}}).row._outer.Old'],
    ], text, write, 'element/10/rename-binding', { name: 'Old', newName: 'Next' });
    await follow([
      ['var b = 1; (row._outer.Old-b) + row._outer["Old-b"]', 'var b = 1; (row._outer.Old-b) + row._outer["Next"]'],
    ], text, write, 'element/10/rename-binding', { name: 'Old-b', newName: 'Next' });
  });

  const rows = (body) => withData(ONE, table(10, prop('dataSet', 'Q') + bindings(binding('Old', 'dataSetRow["NAME"]')), body));
  const toNext = ['element/10/rename-binding', { name: 'Old', newName: 'Next' }];

  test('a column binding read from the data of the row', () => follow([
    ['var d; d = this.getRowData(); d.getColumnValue("Old"); "d.getColumnValue(\\"Old\\")";', 'var d; d = this.getRowData(); d.getColumnValue("Next"); "d.getColumnValue(\\"Old\\")";'],
    ['this.getRowData().getExpressionValue("row[Old] + row.Old");', 'this.getRowData().getExpressionValue("row[\\"Next\\"] + row[\\"Next\\"]");'],
    ['var o = {getColumnValue: function (n) { return n; }}; o.getColumnValue("Old");'],
    ['var a = this.getRowData(); (function (a) { return row.Old; })();', 'var a = this.getRowData(); (function (a) { return row["Next"]; })();'],
  ], script, rows, ...toNext));

  for (const code of ['unknown.getColumnValue("Old");', '(function (d) { d.getColumnValue("Old"); })(this.getRowData());', 'for (var d in x) d.getExpressionValue("row[Old]");']) {
    test(`refused, as the row is not known: ${code}`, () => refused(rows(script(100, code)), ...toNext, 'RENAME_LEFT'));
  }

  test('a chart stops it only when its formula reads the name', async () => {
    const write = (code) => withData(ONE, table(10, prop('dataSet', 'Q') + bindings(binding('Old', 'dataSetRow["NAME"]')), chart(100, code, '')));
    for (const code of ['row["Old"]', 'row . Old', 'row["\\u004fld"]', '"x" + row.Old']) await refused(write(code), ...toNext, 'RENAME_LEFT');
    for (const code of ['"row.Old"', 'row.Oldé', 'row["Older"] /* row.Old */']) await renames(write(code), ...toNext);
  });

  test('the script of a scripted data set may return', async () => {
    const xml = await renames(wrap(`<parameters>${parameter('Old', 50)}</parameters><data-sources><script-data-source name="S" id="4"/></data-sources>
      <data-sets><script-data-set name="Q" id="5"><method name="fetch"><![CDATA[row["x"] = params.Old; return false;]]></method>${prop('dataSource', 'S')}</script-data-set></data-sets>${page}<body/>`),
      'element/50/rename', { name: 'Next', agreed: true });
    assert.ok(xml.includes('row["x"] = params["Next"]; return false;'));
  });

  test('names with quotes come out as valid code', () => follow([
    ["params['Old'] + params.Old + reportContext.evaluate('params.Old')", `params['a"\\'b'] + params["a\\"'b"] + reportContext.evaluate('params["a\\\\"\\'b"]')`],
  ], text, inParameters, 'element/50/rename', { name: `a"'b`, agreed: true }));
});

// ---- Columns of joined data sets ----------------------------------------------------

describe('columns of a joined data set', () => {
  const joint = `<joint-data-set name="J" id="7"><list-property name="computedColumns"><structure>${prop('name', 'C')}${js('expression', 'row["Q::NAME"] + "Q::NAME"')}${prop('dataType', 'string')}</structure></list-property><list-property name="joinConditions"><structure>${prop('joinType', 'inner')}${prop('joinOperator', 'eq')}${prop('leftDataSet', 'Q')}${prop('rightDataSet', 'P')}
    ${js('leftExpression', 'dataSetRow["NAME"]')}${js('rightExpression', 'dataSetRow["NAME"]')}</structure></list-property><simple-property-list name="dataSets"><value>Q</value><value>P</value></simple-property-list></joint-data-set>`;
  const P = query('P', 6, "SELECT 'Alpha' AS NAME FROM SYSIBM.SYSDUMMY1");
  const write = (body) => withData(ONE + P + joint, body + table(10, prop('dataSet', 'J') + bindings(binding('B', 'dataSetRow["Q::NAME"] + " Q::NAME " + "Q::NAME"')),
    text(20, 'row["B"]') + script(21, `this.text = "Q::note"; this.getRowData().getExpressionValue('dataSetRow["Q::NAME"]'); this.getRowData().getColumnValue("Q::NAME");`)));

  test('are followed where they are read, and nowhere else', async () => {
    const xml = await renames(write(text(100, '"Q::note"') + html(101, '<b>"Q::x" dataSets["Q"]</b><value-of>"Q::y"</value-of>')), 'element/5/rename', { name: 'N' });
    assert.ok(decoded(xml).includes('dataSetRow["N::NAME"] + " Q::NAME " + "Q::NAME"'));
    assert.ok(decoded(xml).includes('>row["N::NAME"] + "Q::NAME"<'), 'in the join itself');
    assert.equal(codeOf(xml, 21), `this.text = "Q::note"; this.getRowData().getExpressionValue('dataSetRow["N::NAME"]'); this.getRowData().getColumnValue("Q::NAME");`);
    assert.equal(codeOf(xml, 100), '"Q::note"');
    assert.equal(codeOf(xml, 101), '<b>"Q::x" dataSets["Q"]</b><value-of>"Q::y"</value-of>');
  });
});

test('a computed column is followed in the scripts of its data set, also by the methods of a row', async () => {
  const own = `<list-property name="computedColumns"><structure>${prop('name', 'Old')}${js('expression', '1')}${prop('dataType', 'integer')}</structure></list-property>
    <method name="onFetch"><![CDATA[row["Old"] + row.getColumnValue("Old") + "row.Old"; var o = {row: {Old: 1}}; o.row.Old;]]></method>`;
  const xml = await renames(withData(query('Q', 5, 'SELECT 1 AS ID FROM SYSIBM.SYSDUMMY1', own), ''), 'data/dataset/5/computed-column', { op: 'update', index: 0, name: 'Next' });
  assert.equal(codeOf(xml, 5), 'row["Next"] + row.getColumnValue("Next") + "row.Old"; var o = {row: {Old: 1}}; o.row.Old;');
});

// ---- 2. Texts -------------------------------------------------------------------------

describe('a text is renamed only where it computes', () => {
  const inText = (read) => `<p title='${read}'>${read} <value-of>${read}</value-of> <VALUE-OF format="x">"${read.replaceAll('"', '\\"')}" + ${read}</VALUE-OF></p>`;
  const cases = [
    ['a parameter', 'params["Old"]', 50, `<parameters>${parameter('Old', 50)}</parameters>`, { name: 'Next', agreed: true }],
    ['a data set', 'dataSets["Q"]', 5, '', { name: 'Next' }],
    ['a data source', 'dataSources["DS"]', 4, '', { name: 'Next' }],
  ];
  for (const [what, read, id, more, body] of cases) test(what, async () => {
    const next = read.replace(/"\w+"/, '"Next"');
    const xml = await renames(withData(ONE, html(100, inText(read)), more), `element/${id}/rename`, body);
    const quoted = read.replaceAll('"', '\\"');
    assert.equal(codeOf(xml, 100), `<p title='${read}'>${read} <value-of>${next}</value-of> <VALUE-OF format="x">"${quoted}" + ${next}</VALUE-OF></p>`);
  });

  test('a page variable', async () => {
    const xml = await renames(wrap(`${page}<body>${html(100, inText('vars["Old"]'))}</body>${variables('Old')}`), 'variables', { op: 'update', oldName: 'Old', name: 'Next' });
    assert.ok(codeOf(xml, 100).startsWith(`<p title='vars["Old"]'>vars["Old"] <value-of>vars["Next"]</value-of>`));
  });
});

// ---- 3. Data sources --------------------------------------------------------------------

describe('data sources', () => {
  const xml = withData(ONE, text(100, 'reportContext.getDesignHandle().findDataSource("DS") != null ? "FOUND" : "MISSING"')
    + table(10, prop('dataSet', 'Q') + bindings(binding('B', 'dataSetRow["NAME"]')), text(20, 'row["B"]')));

  test('the data sets and the scripts follow', async () => {
    assert.deepEqual(await preview(xml, 4), { count: 2, ids: [5, 100], name: 'DS' });
    await open(xml);
    await post('trust');
    assert.equal(await rendered(), 'FOUND Alpha');
    await post('element/4/rename', { name: 'Next' });
    assert.equal(await rendered(), 'FOUND Alpha');
    await renames(xml, 'element/4/rename', { name: 'Next' });
  });

  test('with `ask`, the number of places is told first', async () => {
    const { opened } = await open(xml);
    for (const [route, body] of [['element/4/rename', { name: 'Next', ask: true }], ['element/4/property', { name: 'name', value: 'Next', ask: true }]]) {
      const res = await send(route, body);
      assert.deepEqual([res.status, res.data.code, res.data.detail.count], [409, 'RENAME_USES', 2]);
      await unchanged(opened);
    }
  });
});

// ---- 4 and 5. Preview ----------------------------------------------------------------------

describe('preview', () => {
  const grouped = (more = '') => withData(query('Q', 5, "SELECT G, AMT FROM (VALUES ('A',10)) AS T(G,AMT)"), table(10, prop('dataSet', 'Q')
    + bindings(binding('G', 'dataSetRow["G"]'), `<structure>${prop('name', 'S')}${prop('aggregateFunction', 'SUM')}${prop('aggregateOn', 'Old')}<list-property name="arguments"><structure>${prop('name', 'Expression')}${js('value', 'dataSetRow["AMT"]')}</structure></list-property></structure>`,
      binding('T', 'Total.sum(row["G"], null, "Old") + Total.count(null, "Old")')),
    text(30, '"Old"') + more, `<group id="20">${prop('groupName', 'Old')}${js('keyExpr', 'row["G"]')}<footer><row id="21"><cell id="22">${html(23, '<value-of>Total.count(null, "Old")</value-of>')}</cell></row></footer></group>`));

  test('a group: its totals', async () => {
    assert.deepEqual(await preview(grouped(), 20), { count: 4, ids: [10, 23], name: 'Old' });
    const xml = await renames(grouped(), 'element/20/rename', { name: 'Next' });
    assert.equal(xml.match(/Old/g).length, 1, 'only the text');
  });

  test('a group: a table that shares the bindings adds nothing', async () => {
    const shared = grouped().replace('</body>', table(60, prop('dataBindingRef', 'T10'), text(70, 'row["S"]')) + '</body>');
    assert.deepEqual(await preview(shared, 20), { count: 4, ids: [10, 23], name: 'Old' });
  });

  test('a parameter: formulas, scripts, texts, filters and data sets', async () => {
    const asks = query('Q', 5, 'SELECT 1 AS NAME FROM SYSIBM.SYSDUMMY1 WHERE 1 = ?', `<list-property name="parameters"><structure>${prop('name', 'a')}${prop('paramName', 'Old')}${prop('dataType', 'string')}${prop('position', 1)}${prop('isInput', true)}</structure></list-property>`);
    const xml = withData(asks, text(100, 'params.Old + params["Old"]') + script(101, 'params.Old;') + html(102, 'params.Old <value-of>params.Old</value-of>') + text(103, '"params.Old"'),
      `<parameters>${parameter('Old', 50)}</parameters>`);
    assert.deepEqual(await preview(xml, 50), { count: 5, ids: [5, 100, 101, 102], name: 'Old' });
    assert.equal((await renames(xml, 'element/50/rename', { name: 'Next', agreed: true })).match(/Next/g).length, 6, 'the five places, and the parameter');
  });

  test('a parameter that a chart reads: the refusal is told before', () => refused(
    withData(ONE, chart(100, 'params["Old"]', prop('dataSet', 'Q')), `<parameters>${parameter('Old', 50)}</parameters>`), 'element/50/rename', { name: 'Next', preview: true }, 'PARAM_LEFT'));

  test('a master page: what starts on it', async () => {
    const xml = wrap(`<page-setup><simple-master-page name="Old" id="2"/><simple-master-page name="Other" id="3"/></page-setup><body>
      <label id="100">${prop('masterPage', 'Old')}</label><label id="101">${prop('masterPage', 'Other')}</label></body>`);
    assert.deepEqual(await preview(xml, 2), { count: 1, ids: [100], name: 'Old' });
    for (const [route, body] of [['element/2/rename', { name: 'Next', ask: true }], ['element/2/property', { name: 'name', value: 'Next' }]]) {
      assert.match(await renames(xml, route, body), /name="masterPage">Next</);
    }
  });

  test('a data set that names itself is one of the places', async () => {
    const own = (extra) => withData(query('Q', 5, 'SELECT 1 AS ID FROM SYSIBM.SYSDUMMY1', extra), '<label id="6"/>');
    const xml = own('<method name="beforeOpen"><![CDATA[reportContext.getDesignHandle().findDataSet("Q");]]></method>');
    assert.deepEqual(await preview(xml, 5), { count: 1, ids: [5], name: 'Q' });
    assert.equal(codeOf(await renames(xml, 'element/5/rename', { name: 'Next' }), 5), 'reportContext.getDesignHandle().findDataSet("Next");');
    assert.deepEqual(await preview(own(''), 5), { count: 0, ids: [], name: 'Q' });
  });

  test('any other element: what points to it, if anything', async () => {
    const xml = withData(ONE, table(10, prop('dataSet', 'Q') + bindings(binding('B', '1')), text(20, '1')) + table(60, prop('dataBindingRef', 'T10'), text(70, 'row["B"]')) + '<label id="90"/>');
    assert.deepEqual(await preview(xml, 10), { count: 1, ids: [60], name: 'T10' });
    assert.match(await renames(xml, 'element/10/rename', { name: 'Next' }), /name="dataBindingRef">Next</, 'BIRT follows it');
    for (const id of [90, 12, 13, 11]) {
      const seen = await preview(xml, id);
      assert.deepEqual([seen.count, seen.ids], [0, []], `#${id}`);
    }
    const cubes = `<cubes><tabular-cube name="C" id="80">${prop('dataSet', 'Q')}</tabular-cube></cubes>`;
    const crossed = xml.replace(page, cubes + page).replace('<label id="90"/>', `<extended-item extensionName="Crosstab" id="90">${prop('cube', 'C')}</extended-item>`);
    assert.deepEqual(await preview(crossed, 80), { count: 1, ids: [90], name: 'C' });
    assert.match(await renames(crossed, 'element/80/rename', { name: 'Next' }), /name="cube">Next</);
  });
});
