// "Hide when…": the choices of the form, the script written in the BIRT, and what BIRT really hides.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { HIDE_TESTS, readHideRule, writeHideRule } from '../../web/src/lib/hide-rule.ts';
import { HIDE_TEXT, hideSentence } from '../../web/src/lib/hide-text.ts';

const field = 'row["Prix"]';

describe('Hide rules in words', () => {
  test('what the form writes, it reads again', () => {
    for (const where of [field, 'params["Pays \\"x\\""].value', 'vars["n"]']) {
      for (const kind of HIDE_TESTS) {
        const compared = ['eq', 'ne', 'gt', 'ge', 'lt', 'le'].includes(kind);
        for (const value of compared ? ['0', '-1.5', 'Paris', "L'Île", 'a "b"'] : ['']) {
          const rule = { field: where, test: kind, value };
          assert.deepEqual(readHideRule(writeHideRule(rule)), rule, writeHideRule(rule));
        }
      }
    }
    assert.equal(writeHideRule({ field, test: 'eq', value: '' }), '', 'half a condition is not written');
    assert.equal(writeHideRule({ field: '', test: 'empty', value: '' }), '');
  });

  test('scripts written by hand are recognised, or left as they are', () => {
    assert.deepEqual(readHideRule("row['Prix']==null;"), { field: "row['Prix']", test: 'empty', value: '' });
    assert.deepEqual(readHideRule('params["Pays"].value == "FR"'), { field: 'params["Pays"].value', test: 'eq', value: 'FR' });
    assert.equal(readHideRule('true'), 'always');
    assert.equal(readHideRule(' '), 'never');
    for (const script of ['false', 'if (vars["n"] % 8 == 0) { true; }', 'row["a"] == 1 || row["b"] == 2', 'row["a"] > true', 'row["a"] == row["b"]', 'row["a"] == null || String(row["b"]).trim() == ""']) assert.equal(readHideRule(script), null, script);
  });

  test('the list says the rule in words', () => {
    const say = (format, valueExpr) => hideSentence({ format, valueExpr }, HIDE_TEXT.fr);
    assert.equal(say('all', 'true'), 'Toujours masqué partout');
    assert.equal(say('all', writeHideRule({ field, test: 'empty', value: '' })), 'Masqué partout quand Prix est vide');
    assert.equal(say('pdf', `${field} > 10`), 'Masqué en PDF quand Prix est plus grand que 10');
    assert.equal(say('all', 'maFonction()'), 'Masqué partout selon un script');
    assert.equal(say('all', ''), 'Sans condition : ne masque rien');
  });
});

describe('Hide rules in BIRT', () => {
  // The rows: nothing, an empty text, a word, zero, a number
  const rows = { nul: 'null', vide: '""', mot: '"Paris"', zero: '0', dix: '10' };
  const rules = {
    empty: ['', ['nul', 'vide']], filled: ['', ['mot', 'zero', 'dix']], eq: ['Paris', ['mot']], ne: ['Paris', ['nul', 'vide', 'zero', 'dix']], gt: ['5', ['dix']], ge: ['10', ['dix']],
  };
  let stack;
  let dir;
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-hide-'));
    stack = await startTestStack({ daemonPort: 4303, bridgePort: 4302 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const post = (url, json) => stack.bridgeFetch(url, { method: 'POST', json });

  test('each test hides the right rows', async () => {
    const names = Object.keys(rows);
    const column = (name) => `<structure><property name="name">${name}</property><expression name="expression" type="javascript">dataSetRow["${name}"]</expression><property name="dataType">string</property></structure>`;
    const cells = Object.entries(rules)
      .map(([kind], i) => `<cell id="${50 + i * 2}"><data id="${51 + i * 2}"><property name="resultSetColumn">mark_${kind}</property></data></cell>`)
      .join('');
    const file = path.join(dir, 'h.rptdesign');
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
<data-sources><script-data-source name="S" id="5"/></data-sources>
<data-sets><script-data-set name="D" id="6">
<list-property name="resultSetHints">${['v', 'n'].map((name, i) => `<structure><property name="position">${i + 1}</property><property name="name">${name}</property><property name="dataType">string</property></structure>`).join('')}</list-property>
<property name="dataSource">S</property>
<method name="open"><![CDATA[i = 0; names = ${JSON.stringify(names)}; values = [${Object.values(rows).join(', ')}];]]></method>
<method name="fetch"><![CDATA[if (i >= names.length) return false; row["n"] = names[i]; row["v"] = values[i]; i++; return true;]]></method>
</script-data-set></data-sets>
<page-setup><simple-master-page name="P" id="2"/></page-setup>
<body><table id="20"><property name="dataSet">D</property>
<list-property name="boundDataColumns">${column('v')}${column('n')}${Object.keys(rules).map((kind) => `<structure><property name="name">mark_${kind}</property><expression name="expression" type="javascript">"${kind}-" + dataSetRow["n"] + ";"</expression><property name="dataType">string</property></structure>`).join('')}</list-property>
${'<column/>'.repeat(Object.keys(rules).length)}
<detail><row id="30">${cells}</row></detail></table></body></report>`);
    assert.equal((await post('/api/open', { path: file })).status, 200);
    assert.equal((await post('/api/trust', {})).status, 200);
    for (const [i, [kind, [value]]] of Object.entries(rules).entries()) {
      const valueExpr = writeHideRule({ field: 'row["v"]', test: kind, value });
      const res = await post(`/api/element/${51 + i * 2}/structure`, { name: 'visibility', action: 'add', item: { format: 'all', valueExpr } });
      assert.equal(res.status, 200, await res.text());
    }
    const html = await (await post('/api/render', { format: 'HTML' })).text();
    for (const [kind, [, hidden]] of Object.entries(rules)) {
      assert.deepEqual(names.filter((name) => !html.includes(`${kind}-${name};`)), hidden, kind);
    }
  });
});
