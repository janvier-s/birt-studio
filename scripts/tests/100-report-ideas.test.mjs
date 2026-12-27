// The ideas made for the open report: from its tables, its formats and the last check, without any AI.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import path from 'node:path';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { reportIdeas, REPORT_IDEAS_TEXTS } from '../../web/src/lib/report-ideas.ts';

const column = (name, dataType = 'string', more = {}) => ({ name, dataType, expression: `dataSetRow["${name}"]`, ...more });
const sum = (of) => ({ name: `sum_${of}`, dataType: 'decimal', aggregateFunction: 'SUM', expression: `row["${of}"]` });
const field = (id, resultSetColumn) => ({ id, type: 'Data', name: `F${id}`, resultSetColumn });
const table = (id, dataSet, columns, more = {}) => ({
  id, type: 'Table', name: `T${id}`, dataSet, boundDataColumns: columns,
  slots: [{ name: 'detail', children: columns.map((c, i) => field(id * 100 + i, c.name)) }], ...more,
});
const report = (body, more = {}) => ({ id: 1, body, dataSets: [], xml: '', ...more });
const ideas = (r, more = {}) => reportIdeas(r, { help: false, selectedId: null, diagnostics: null, lang: 'en', ...more });
const titles = (...args) => ideas(...args).map((i) => i.title);
const T = REPORT_IDEAS_TEXTS.en;
const finding = (n, severity = 'error') => ({ id: `f${n}`, severity, category: 'image', messageEn: `Problem ${n}`, messageFr: `Problème ${n}`, fixPromptEn: `Fix ${n}`, fixPromptFr: `Corrige ${n}` });
const found = (...findings) => ({ isAxelor: false, counts: {}, findings });

test('an empty report has no idea of its own', () => {
  assert.deepEqual(ideas(report([])), []);
  assert.deepEqual(ideas(report([]), { help: true }), []);
});

test('a total is offered once per report, for an amount that has none', () => {
  const sales = table(5, 'Sales', [column('product'), column('unit_price', 'decimal'), column('amount', 'decimal')]);
  const [total] = ideas(report([sales]));
  assert.equal(total.title, T.total);
  assert.match(total.prompt, /column amount.*/);
  assert.match(total.prompt, /"Sales" \(#5\)/);
  assert.deepEqual(titles(report([table(5, 'Sales', [column('amount', 'decimal'), sum('amount')])])), []);
  assert.deepEqual(titles(report([table(5, 'Sales', [column('unit_price', 'decimal'), column('quantity', 'integer'), column('discharge', 'decimal')])])), []);
  assert.deepEqual(titles(report([table(5, 'Sales', [column('amount')])])), [], 'a text cannot be added up');
  assert.deepEqual(titles(report([{ ...sales, slots: [] }])), [], 'a column that is not on the page');
});

test('names stuck together, as in old databases', () => {
  const one = (name) => titles(report([table(5, 'Sales', [column(name, 'decimal')])]));
  for (const name of ['TOTALREVENUE', 'SUBTOTAL', 'orderAmount', 'MONTANTHT']) assert.deepEqual(one(name), [T.total], name);
  for (const name of ['BUYPRICE', 'PRICEEACH', 'CASES', 'discharge', 'weight']) assert.deepEqual(one(name), [], name);
});

test('groups: a category without a group, with its subtotal', () => {
  const columns = [column('customerName'), column('amount', 'decimal'), sum('amount')];
  const [group] = ideas(report([table(5, 'Sales', columns)]));
  assert.equal(group.title, T.group);
  assert.match(group.prompt, /by customerName, with a subtotal of amount/);
  assert.deepEqual(titles(report([table(5, 'Sales', columns, { tableGroups: [{ id: 9, name: 'g' }] })])), []);
});

test('the table of the selected element comes first', () => {
  const r = report([table(5, 'Sales', [column('amount', 'decimal')]), table(6, 'Costs', [column('amount', 'decimal')])]);
  assert.match(ideas(r)[0].prompt, /#5/);
  assert.match(ideas(r, { selectedId: 600 })[0].prompt, /#6/);
});

test('the last check comes before the rest, without its infos', () => {
  const r = report([table(5, 'Sales', [column('amount', 'decimal')])]);
  assert.deepEqual(ideas(r, { diagnostics: found(finding(1), finding(2, 'info')) })[0], { title: T.fixOne, prompt: 'Fix 1' });
  const [many] = ideas(r, { diagnostics: found(...[1, 2, 3, 4, 5, 6, 7].map((n) => finding(n))) });
  assert.equal(many.title, T.fixMany(7));
  assert.match(many.prompt, /Problem 5\nThen the 2 others/);
  assert.deepEqual(titles(r, { diagnostics: found(finding(1, 'info')) }), [T.total]);
});

test('formats, queries that wait for a value, and names', () => {
  const data = (name, pattern) => `<data id="1"><structure name="numberFormat"><property name="pattern">${pattern}</property></structure><property name="resultSetColumn">${name}</property></data>`;
  const body = [table(5, 'Sales', [column('amount', 'decimal'), column('price', 'decimal'), column('quantity', 'decimal'), sum('amount')])];
  assert.deepEqual(titles(report(body, { xml: data('amount', '0.00') + data('price', '#,##0.00') })), [T.amounts]);
  assert.deepEqual(titles(report(body, { xml: data('amount', '0.00') + data('quantity', '0') })), [], 'a quantity is not an amount');
  assert.deepEqual(titles(report([], { dataSets: [{ id: 2, type: 'DataSet', name: 'Q', missingInputs: 1 }] })), [T.query]);
  const labels = (n) => Array.from({ length: n }, (_, id) => ({ id, type: 'Label' }));
  assert.deepEqual(titles(report(labels(9))), []);
  assert.deepEqual(titles(report(labels(10))), [T.names]);
});

test('three ideas at most, and only questions in Understand', () => {
  const r = report([table(5, 'Sales', [column('region'), column('amount', 'decimal')])], { dataSets: [{ id: 2, name: 'Sales', queryText: 'select 1', missingInputs: 1 }] });
  assert.equal(ideas(r, { diagnostics: found(finding(1)) }).length, 3);
  assert.deepEqual(titles(r, { help: true, diagnostics: found(finding(1)) }), [T.why, T.origin('amount'), T.dataSet('Sales')]);
});

describe('on the templates of the app', () => {
  let stack;
  before(async () => { stack = await startTestStack(); });
  after(() => stack?.stop());
  test('they already have their totals and groups, and one format for the amounts, so none of this is offered', async () => {
    for (const name of ['facture', 'commande', 'liste']) {
      const answer = await (await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: path.join(ROOT_DIR, 'server', 'templates', `${name}.rptdesign`) } })).json();
      const res = answer.report ?? answer;
      assert.ok(res.body, name);
      for (const lang of ['fr', 'en']) {
        const own = ideas(res, { lang });
        const words = REPORT_IDEAS_TEXTS[lang];
        assert.ok(own.every((i) => ![words.total, words.group, words.dates, words.amounts].includes(i.title)), `${name}: ${JSON.stringify(own)}`);
        assert.ok(ideas(res, { lang, help: true }).length >= 1, name);
      }
    }
  });
});
