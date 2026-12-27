// Phase 2B: lists, dynamic text, named styles, CSS files, where a value comes from, and renaming everywhere
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, describe, test } from 'node:test';
import { ROOT_DIR, startTestStack } from './_harness.mjs';

const binding = (name, expr = `dataSetRow["${name}"]`) => `<structure><property name="name">${name}</property><expression name="expression" type="javascript">${expr}</expression><property name="dataType">string</property></structure>`;
const HEAD = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  PARAMS
  <data-sources><script-data-source name="S" id="4"/></data-sources>
  <data-sets>
    <script-data-set name="Ventes" id="5">
      <list-property name="resultSetHints">
        <structure><property name="position">1</property><property name="name">CLIENT</property><property name="dataType">string</property></structure>
        <structure><property name="position">2</property><property name="name">VILLE</property><property name="dataType">string</property></structure>
      </list-property>
      <property name="dataSource">S</property>
      <method name="open"><![CDATA[n = 0;]]></method>
      <method name="fetch"><![CDATA[if (n >= 4) return false; row["CLIENT"] = "Client" + n; row["VILLE"] = n < 2 ? "Paris" : "Lyon"; n++; return true;]]></method>
    </script-data-set>EXTRA
  </data-sets>
  <styles>STYLES</styles>
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body>BODY</body>
</report>`;
const report = ({ params = '', extra = '', styles = '', body = '' }) =>
  HEAD.replace('PARAMS', () => params).replace('EXTRA', () => extra).replace('STYLES', () => styles).replace('BODY', () => body);

describe('Lists, dynamic text and styles', { timeout: 180_000 }, () => {
  let stack, dir;
  let files = 0;
  const call = async (url, json, method = 'POST') => {
    const res = await stack.daemonFetch(url, json ? { method, json } : {});
    return { status: res.status, data: await res.json() };
  };
  const ok = async (url, json) => {
    const { status, data } = await call(url, json);
    assert.equal(status, 200, JSON.stringify(data));
    return data;
  };
  const open = (parts) => {
    const file = path.join(dir, `r${++files}.rptdesign`);
    writeFileSync(file, report(parts));
    return ok('/api/open', { path: file });
  };
  const xml = async () => (await ok('/api/report')).xml;
  const find = (node, id) => {
    if (node?.id === id) return node;
    for (const slot of node?.slots ?? []) for (const child of slot.children) { const hit = find(child, id); if (hit) return hit; }
    return null;
  };
  const inBody = async (id) => (await ok('/api/report')).body.map((n) => find(n, id)).find(Boolean);
  const html = async () => (await stack.daemonFetch('/api/render', { method: 'POST', json: { format: 'HTML' } })).text();
  const shown = async () => (await html()).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&#xa0;|&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const trust = () => ok('/api/trust', {});
  const property = async (id, name) => (await ok(`/api/element/${id}`)).properties.find((p) => p.name === name);

  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-2b-'));
    stack = await startTestStack({ daemonPort: 4550, bridgePort: 4551, homeDir: dir, externalLevel: 'apply' });
  });
  after(async () => {
    await stack?.cleanup?.();
    await stack?.stop?.();
    rmSync(dir, { recursive: true, force: true });
  });

  // ---- 1. Lists and dynamic text ---------------------------------------------

  test('a list is built from nothing, with a group, a total and dynamic text, and printed', async () => {
    await open({});
    await trust();
    const list = (await ok('/api/element/add', { type: 'List' })).newId;
    await ok(`/api/element/${list}/property`, { name: 'dataSet', value: 'Ventes' });
    // Dropped on the list: shown in its repeated part
    const bound = await ok(`/api/table/${list}/bind-column`, { columnName: 'CLIENT', dataType: 'string', dataSetName: 'Ventes', createHeaderLabel: true });
    assert.ok(bound.dataItemId);
    await ok(`/api/table/${list}/bind-column`, { columnName: 'VILLE', dataType: 'string' });
    const { groupId } = await ok(`/api/table/${list}/group`, { action: 'add', name: 'Villes', keyExpr: 'row["VILLE"]' });
    const inGroup = await ok(`/api/table/${list}/bind-column`, { columnName: 'VILLE', dataType: 'string', targetParentId: groupId, targetSlotName: 'header' });
    const total = await ok(`/api/table/${list}/bind-column`, { columnName: 'CLIENT', bindingName: 'Nombre', dataType: 'integer', aggregateFunction: 'COUNT', expression: '1', showTotal: true, totalLabel: 'Total' });
    const words = (await ok('/api/element/add', { type: 'TextData', parentId: list, slotName: 'detail', text: '"<b>Ville : </b>" + row["VILLE"]' })).newId;
    await ok('/api/element/add', { type: 'Label', parentId: list, slotName: 'header', text: 'Nos clients' });

    const node = await inBody(list);
    const band = (owner, name) => owner.slots.find((s) => s.name === name).children;
    assert.equal(node.type, 'List');
    assert.deepEqual(node.boundDataColumns.map((b) => b.name), ['CLIENT', 'VILLE', 'Nombre']);
    assert.deepEqual(node.tableGroups.map((g) => g.name), ['Villes']);
    assert.deepEqual(band(node, 'detail').map((n) => n.id), [bound.dataItemId, words]);
    assert.deepEqual(band(find(node, groupId), 'header').map((n) => n.id), [inGroup.dataItemId]);
    assert.deepEqual(band(node, 'footer').map((n) => n.id), [total.headerLabelId, total.dataItemId]);
    assert.match(await shown(), /Nos clients Lyon Client2 Ville : Lyon Client3 Ville : Lyon Paris Client0 Ville : Paris Client1 Ville : Paris Total 4/);
  });

  test('items move and paste into the parts of a list, and one undo takes a list away', async () => {
    const { body } = await open({ body: '<label id="20"><text-property name="text">A</text-property></label><list id="10"><property name="dataSet">Ventes</property></list>' });
    assert.equal(body.length, 2);
    await ok('/api/element/20/move', { targetParentId: 10, targetSlotName: 'footer' });
    const { newId } = await ok('/api/element/20/paste', { targetParentId: 10, targetSlotName: 'header' });
    const slots = Object.fromEntries((await inBody(10)).slots.map((s) => [s.name, s.children.map((c) => c.id)]));
    assert.deepEqual([slots.header, slots.detail, slots.footer], [[newId], [], [20]]);
    assert.equal((await call('/api/element/add', { type: 'Label', parentId: 10, slotName: 'nowhere' })).status, 400);
    await ok('/api/element/add', { type: 'List' });
    await ok('/api/undo', {});
    assert.equal((await ok('/api/report')).body.length, 1);
  });

  test('dynamic text is written as Eclipse writes it', async () => {
    await open({});
    const { newId } = await ok('/api/element/add', { type: 'TextData', text: '1 + 1' });
    assert.match(await xml(), /<text-data id="\d+">\s*<expression name="valueExpr">1 \+ 1<\/expression>\s*<property name="contentType">html<\/property>/);
    await ok(`/api/element/${newId}/property`, { name: 'valueExpr', value: '2 + 2' });
    assert.equal((await inBody(newId)).text, '2 + 2');
  });

  // ---- 2. Styles --------------------------------------------------------------

  const TABLE = `<table id="30"><property name="dataSet">Ventes</property>
    <list-property name="boundDataColumns">${binding('CLIENT')}</list-property><column id="31"/>
    <detail><row id="32"><cell id="33"><data id="34"><property name="resultSetColumn">CLIENT</property></data></cell></row></detail></table>`;

  test('a style is made, applied, changed in one undo step, and colours one row out of two', async () => {
    await open({ body: TABLE });
    await trust();
    const { id } = await ok('/api/style', { name: 'lignes', properties: { fontWeight: 'bold', borderBottomStyle: 'solid', borderBottomWidth: '1pt' }, stripes: { color: '#EEF2FF', start: 'second' } });
    await ok('/api/element/32/property', { name: 'style', value: 'lignes' });
    const page = await html();
    assert.equal((page.match(/background-color:\s*rgb\(238, 242, 255\)/g) ?? []).length, 2, 'two rows out of four');

    const before = await xml();
    await ok(`/api/style/${id}`, { properties: { fontWeight: null, color: '#112233' }, stripes: null });
    const after = await xml();
    assert.doesNotMatch(after, /highlightRules|fontWeight/);
    assert.match(after, /<property name="color">#112233/);
    await ok('/api/undo', {});
    assert.equal(await xml(), before);
  });

  test('coloured rows keep what the row already had from its style', async () => {
    const rule = '<list-property name="highlightRules"><structure><property name="operator">eq</property><property name="backgroundColor">#FF0000</property><expression name="testExpr" type="javascript">row["CLIENT"]</expression><simple-property-list name="value1"><value type="javascript">"Client1"</value></simple-property-list></structure></list-property>';
    await open({ body: TABLE, styles: `<style name="Ancien" id="90">${rule}<property name="fontWeight">bold</property><property name="color">#112233</property></style>` });
    await trust();
    await ok('/api/element/32/property', { name: 'style', value: 'Ancien' });
    const before = await xml();
    await ok('/api/style', { name: 'Rayures', properties: { color: '#445566' }, stripes: { color: '#EEF2FF', start: 'second' }, applyTo: [32] });
    assert.equal((await property(32, 'style')).value, 'Rayures');
    assert.equal((await property(32, 'fontWeight')).value, 'bold');
    assert.equal((await property(32, 'color')).value.toUpperCase(), '#445566', 'what the new style says wins');
    const page = await html();
    assert.equal((page.match(/background-color:\s*rgb\(238, 242, 255\)/g) ?? []).length, 1, 'the second coloured row');
    assert.equal((page.match(/background-color:\s*(?:red|rgb\(255, 0, 0\))/g) ?? []).length, 1, 'the rule of the old style stays above');
    assert.match(page, /font-weight:\s*bold/);
    await ok('/api/undo', {});
    assert.equal(await xml(), before);
  });

  test('a style that cannot be made or applied says why, and changes nothing', async () => {
    await open({ styles: '<style name="a" id="70"/>', body: TABLE });
    const before = await xml();
    assert.equal((await call('/api/style', { name: 'a' })).data.code, 'NAME_TAKEN');
    assert.equal((await call('/api/element/32/property', { name: 'style', value: 'absent' })).data.code, 'NO_STYLE');
    assert.equal((await call('/api/style', { name: 'b', properties: { color: '#000000', fontSize: 'beaucoup' } })).status, 400);
    assert.equal((await call('/api/style', { name: 'b', properties: { dataSet: 'x' } })).status, 400);
    assert.equal(await xml(), before);
    assert.ok((await ok('/api/styles/predefined')).names.includes('table-header'));
  });

  test('the styles of a CSS file are shown, then copied', async () => {
    await open({ styles: '<style name="titre" id="70"><property name="color">red</property><property name="fontStyle">italic</property></style>' });
    const css = '.titre { color: #0000FF; font-size: 14pt }\n.corps { font-family: Arial; float: left }\ndiv > p { color: red }';
    const seen = await ok('/api/styles/css', { css, preview: true });
    assert.deepEqual(seen.styles.map((s) => [s.name, s.exists]), [['titre', true], ['corps', false]]);
    assert.equal(seen.styles[0].style.fontSize, '14pt');
    assert.equal(seen.unsupported.length, 1);
    assert.equal(seen.report, undefined);

    const copied = await ok('/api/styles/css', { css });
    assert.equal(copied.styles.length, 2);
    assert.notEqual(copied.styles[0].name, 'titre', 'the style of the report is kept');
    await ok('/api/undo', {});
    await ok('/api/styles/css', { css, names: ['titre'], replace: true });
    const { styles } = await ok('/api/report');
    assert.deepEqual(styles.map((s) => s.name), ['titre']);
    assert.equal(styles[0].style.color.toUpperCase(), '#0000FF');
    assert.notEqual(styles[0].style.fontStyle, 'italic', 'replaced, not mixed');
    assert.equal((await call('/api/styles/css', { css: '  ' })).data.code, 'CSS_EMPTY');
  });

  test('the styles of a linked CSS file can be applied', async () => {
    const { id } = await open({ body: TABLE });
    writeFileSync(path.join(dir, 'maison.css'), '.fin { color: #123456 }');
    await ok(`/api/element/${id}/structure`, { name: 'cssStyleSheets', action: 'add', item: { fileName: 'maison.css' } });
    assert.deepEqual((await ok('/api/report')).cssStyles, [{ name: 'fin', file: 'maison.css' }]);
    await ok('/api/element/34/property', { name: 'style', value: 'fin' });
    const { origin } = await property(34, 'color');
    assert.deepEqual([origin.from, origin.name, origin.id], ['style', 'fin', undefined]);
  });

  // ---- 3. Where a value comes from --------------------------------------------

  test('a value tells the style, the name, the column or the element it comes from', async () => {
    await open({
      styles: `<style name="fort" id="70"><property name="fontWeight">bold</property><property name="color">blue</property></style>
        <style name="table-detail-cell" id="71"><property name="paddingTop">7pt</property></style>`,
      body: TABLE.replace('<table id="30">', '<table id="30"><property name="fontSize">9pt</property>')
        .replace('<column id="31"/>', '<column id="31"><property name="backgroundColor">yellow</property></column>')
        .replace('<data id="34">', '<data id="34"><property name="style">fort</property><property name="color">red</property>'),
    });
    const from = async (id, name) => { const { origin } = await property(id, name); return [origin.from, origin.id ?? null, origin.name ?? null]; };
    assert.deepEqual(await from(34, 'fontWeight'), ['style', 70, 'fort']);
    assert.deepEqual(await from(34, 'fontSize'), ['container', 30, null]);
    assert.deepEqual(await from(33, 'paddingTop'), ['by_name', 71, 'table-detail-cell']);
    assert.equal((await from(33, 'backgroundColor'))[0], 'column');
    assert.equal((await from(34, 'textAlign'))[0], 'default');
    const { origin } = await property(34, 'color');
    assert.equal(origin.from, 'own');
    assert.deepEqual([origin.over.from, origin.over.name, origin.over.value], ['style', 'fort', 'blue']);
  });

  // ---- 4. Renaming everywhere --------------------------------------------------

  test('a style is renamed everywhere, after telling how many places change', async () => {
    await open({
      styles: `<style name="fort" id="70"><property name="color">blue</property></style>
        <style name="autre" id="71"><list-property name="highlightRules"><structure><property name="operator">eq</property><property name="style">fort</property>
          <expression name="testExpr" type="javascript">1</expression><simple-property-list name="value1"><value type="javascript">1</value></simple-property-list></structure></list-property></style>`,
      body: TABLE.replace('<data id="34">', '<data id="34"><property name="style">fort</property><method name="onCreate"><![CDATA[this.setStyleName("fort"); var x = "fort";]]></method>'),
    });
    const before = await xml();
    const seen = await ok('/api/element/70/rename', { name: 'gras', preview: true });
    assert.deepEqual([seen.count, [...seen.ids].sort()], [3, [34, 71]]);
    const asked = await call('/api/element/70/rename', { name: 'gras', ask: true });
    assert.deepEqual([asked.status, asked.data.code, asked.data.detail.count], [409, 'RENAME_USES', 3]);
    assert.equal(await xml(), before, 'asking changes nothing');
    await ok('/api/element/70/rename', { name: 'gras' });
    const now = await xml();
    assert.equal((now.match(/name="style">gras</g) ?? []).length, 2);
    assert.match(now, /setStyleName\("gras"\); var x = "fort"/, 'another text that looks the same is left alone');
    await ok('/api/undo', {});
    assert.equal(await xml(), before, 'one undo step');
  });

  test('a style that works by its name alone always asks', async () => {
    await open({ styles: '<style name="table-header" id="70"/>' });
    const asked = await call('/api/element/70/rename', { name: 'x', ask: true });
    assert.deepEqual([asked.data.code, asked.data.detail.byName], ['RENAME_USES', true]);
  });

  test('a data set is renamed everywhere, joined ones too', async () => {
    await open({
      params: '<parameters><scalar-parameter name="P" id="60"><property name="dataSetName">Ventes</property></scalar-parameter></parameters>',
      extra: `<script-data-set name="Villes" id="6"><property name="dataSource">S</property></script-data-set>
        <joint-data-set name="Ensemble" id="7"><simple-property-list name="dataSets"><value>Ventes</value><value>Villes</value></simple-property-list>
          <list-property name="joinConditions"><structure><property name="joinType">inner</property><property name="joinOperator">eq</property>
            <property name="leftDataSet">Ventes</property><expression name="leftExpression">dataSetRow["VILLE"]</expression>
            <property name="rightDataSet">Villes</property><expression name="rightExpression">dataSetRow["VILLE"]</expression></structure></list-property></joint-data-set>`,
      body: `${TABLE}<table id="40"><property name="dataSet">Ensemble</property><list-property name="boundDataColumns">${binding('c', 'dataSetRow["Ventes::CLIENT"]')}</list-property></table>`,
    });
    const before = await xml();
    const { count } = await ok('/api/element/5/rename', { name: 'Factures', preview: true });
    assert.equal(count, 5, 'table, parameter, joined set, its condition, its column');
    await ok('/api/element/5/rename', { name: 'Factures' });
    const now = await xml();
    assert.doesNotMatch(now, /Ventes/);
    assert.match(now, /dataSetRow\["Factures::CLIENT"\]/);
    assert.match(now, /<value>Factures<\/value>\s*<value>Villes<\/value>/, 'the order is kept');
    await ok('/api/undo', {});
    assert.equal(await xml(), before);
  });

  const NESTED = `<table id="30"><property name="dataSet">Ventes</property>
    <list-property name="boundDataColumns">${binding('CLIENT')}${binding('Long', 'row["CLIENT"] + dataSetRow["CLIENT"]')}</list-property>
    <list-property name="sort"><structure><expression name="key" type="javascript">row["CLIENT"]</expression><property name="direction">asc</property></structure></list-property>
    <column id="31"/><detail><row id="32"><cell id="33">
      <data id="34"><property name="resultSetColumn">CLIENT</property></data>
      <text id="35"><property name="contentType">html</property><text-property name="content"><![CDATA[CLIENT <VALUE-OF>row["CLIENT"]</VALUE-OF>]]></text-property></text>
      <table id="50"><property name="dataSet">Ventes</property><list-property name="boundDataColumns">${binding('CLIENT')}</list-property>
        <column id="51"/><detail><row id="52"><cell id="53"><data id="54"><property name="resultSetColumn">CLIENT</property></data>
          <text-data id="55"><expression name="valueExpr">row["CLIENT"] + row._outer["CLIENT"]</expression><property name="contentType">html</property></text-data></cell></row></detail></table>
    </cell></row></detail></table>`;

  test('a column is renamed only where its name means this column', async () => {
    await open({ body: NESTED });
    await trust();
    const words = await shown();
    const before = await xml();
    const seen = await ok('/api/element/30/rename-binding', { name: 'CLIENT', newName: 'Nom du "client"', preview: true });
    assert.deepEqual([seen.count, [...seen.ids].sort()], [5, [30, 34, 35, 55]]);
    const { count } = await ok('/api/element/30/rename-binding', { name: 'CLIENT', newName: 'Nom du "client"' });
    assert.equal(count, 5);
    assert.equal((await inBody(55)).text, 'row["CLIENT"] + row._outer["Nom du \\"client\\""]');
    assert.equal((await inBody(54)).resultSetColumn, 'CLIENT', 'the table inside has its own column');
    assert.match(await xml(), /row\["Nom du \\"client\\""\] \+ dataSetRow\["CLIENT"\]/, 'the column of the query keeps its name');
    assert.equal(await shown(), words, 'the report prints the same words');
    await ok('/api/undo', {});
    assert.equal(await xml(), before);
    assert.equal((await call('/api/element/30/rename-binding', { name: 'CLIENT', newName: 'Long' })).data.code, 'NAME_TAKEN');
  });

  test('the same happens from the list of columns, which asks first', async () => {
    await open({ body: NESTED });
    const change = { name: 'boundDataColumns', action: 'update', index: 0, item: { name: 'Nom' } };
    assert.equal((await call('/api/element/30/structure', { ...change, ask: true })).data.code, 'RENAME_USES');
    await ok('/api/element/30/structure', change);
    assert.equal((await inBody(34)).resultSetColumn, 'Nom');
    assert.equal((await inBody(55)).text, 'row["CLIENT"] + row._outer["Nom"]');
  });

  test('the AI adds a list and a dynamic text, makes a style, imports CSS and renames a column with its own tools', async () => {
    await open({ body: '' });
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs')], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl },
    });
    const answers = new Map();
    createInterface({ input: child.stdout }).on('line', (line) => {
      const msg = JSON.parse(line);
      answers.get(msg.id)?.(msg.result ?? msg.error);
    });
    let next = 0;
    const rpc = (method, params) => new Promise((resolve) => {
      answers.set(++next, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: next, method, params })}\n`);
    });
    const use = async (name, args) => {
      const { content, isError } = await rpc('tools/call', { name, arguments: args });
      assert.ok(!isError, `${name}: ${content[0].text}`);
      return JSON.parse(content[0].text);
    };
    try {
      await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
      const list = (await use('birt_add_element', { type: 'List' })).newId;
      const bound = await use('birt_bind_column', { id: list, dataSetName: 'Ventes', columnName: 'CLIENT', targetParentId: list, targetSlotName: 'detail' });
      const text = (await use('birt_add_element', { type: 'TextData', parentId: list, slotName: 'detail', text: 'row["CLIENT"]' })).newId;
      assert.equal((await inBody(text)).type, 'TextData');

      const uses = await use('birt_rename_binding', { id: list, name: 'CLIENT', newName: 'Nom', preview: true });
      assert.ok(uses.count >= 2, JSON.stringify(uses));
      assert.equal((await inBody(bound.dataItemId)).resultSetColumn, 'CLIENT', 'a preview changes nothing');
      assert.equal((await use('birt_rename_binding', { id: list, name: 'CLIENT', newName: 'Nom' })).count, uses.count);
      assert.equal((await inBody(bound.dataItemId)).resultSetColumn, 'Nom');
      assert.equal((await inBody(text)).text, 'row["Nom"]');

      const style = (await use('birt_save_style', { name: 'Important', properties: { fontWeight: 'bold', color: '#AA0000' } })).id;
      await use('birt_set_property', { id: text, name: 'style', value: 'Important' });
      const weight = (await use('birt_get_element', { id: text })).properties.find((p) => p.name === 'fontWeight');
      assert.equal(weight.value, 'bold');
      assert.equal(weight.origin.from, 'style');
      assert.equal(weight.origin.name, 'Important');
      assert.equal((await use('birt_rename_element', { id: style, name: 'Urgent', preview: true })).count, 1);
      await use('birt_save_style', { id: style, name: 'Urgent', properties: { fontWeight: '' } });
      const after = (await use('birt_get_element', { id: text, onlySet: true })).properties;
      assert.equal(after.find((p) => p.name === 'style').value, 'Urgent');

      const css = '.titre { font-size: 14pt } .note { color: gray }';
      assert.equal((await use('birt_import_css', { css, preview: true })).styles.length, 2);
      assert.deepEqual((await use('birt_import_css', { css, names: ['titre'] })).styles.map((s) => s.name), ['titre']);
    } finally {
      child.kill();
    }
  });

  test('a new style goes on the chosen elements in the same undo step, and CSS settings BIRT refuses are named', async () => {
    await open({ body: '<label id="30"/><label id="31"/>' });
    await ok('/api/style', { name: 'Neuf', properties: { fontWeight: 'bold' }, applyTo: [30, 31] });
    assert.equal((await property(30, 'style')).value, 'Neuf');
    assert.equal((await property(31, 'fontWeight')).value, 'bold');
    await ok('/api/undo', {});
    const undone = await ok('/api/report');
    assert.equal(undone.styles.length, 0);
    assert.ok(!(await property(30, 'style')).value);
    // One wrong element: nothing is made
    assert.notEqual((await call('/api/style', { name: 'Neuf', applyTo: [30, 999] })).status, 200);
    assert.equal((await ok('/api/report')).styles.length, 0);
    const { styles } = await ok('/api/styles/css', { css: '.a { font-size: 9pt; flex: 1 }', preview: true });
    assert.deepEqual(styles[0].ignored, ['flex']);
  });

  test('the AI asks before a script or a file hides in a dynamic text, a style, a CSS text or a name', async () => {
    // Loaded after the test stack: it chooses the home folder of the server
    const { cleanArguments, describeAction } = await import('../../server/ai-permissions.mjs');
    const { TOOLS } = await import('../../server/mcp-stdio.mjs');
    const el = { id: 9, type: 'List', name: 'L', properties: [] };
    const reasons = async (name, args) => {
      const clean = cleanArguments(TOOLS.find((t) => t.name === name).inputSchema, args);
      const ctx = { report: { path: '/r/a.rptdesign' }, element: async () => el, workspace: '/r' };
      return (await describeAction(name, clean, ctx)).reasons.map((r) => r.kind);
    };
    assert.deepEqual(await reasons('birt_add_element', { type: 'TextData', text: 'row["A"]' }), []);
    assert.deepEqual(await reasons('birt_add_element', { type: 'TextData', text: 'new java.io.File("/x").delete()' }), ['script']);
    assert.deepEqual(await reasons('birt_save_style', { name: 'A', properties: { color: '#fff', fontWeight: '' }, stripes: { color: '#eee' } }), []);
    assert.deepEqual(await reasons('birt_save_style', { name: 'A', properties: { backgroundImage: '/etc/x.png' } }), ['file']);
    assert.deepEqual(await reasons('birt_import_css', { css: '.a { color: red }' }), []);
    assert.deepEqual(await reasons('birt_import_css', { css: '.a { background: url("https://x.test/i.png") }' }), ['file']);
    assert.deepEqual(await reasons('birt_rename_binding', { id: 9, name: 'A', newName: 'B' }), []);
    assert.deepEqual(await reasons('birt_rename_binding', { id: 9, name: 'A', newName: 'B"] + x["' }), ['script']);
  });
});
