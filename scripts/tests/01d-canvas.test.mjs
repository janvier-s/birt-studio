import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { AXELOR_INVOICE_REPORT, findNode, startTestStack } from './_harness.mjs';
import {
  columnPercents,
  expandColumns,
  filterFiles,
  orderTableBands,
  pageSizePx,
  parseTextContent,
  resizeWidth,
  summarizeExpression,
} from '../../web/src/lib/canvas.ts';

describe('Canvas helpers', () => {
  test('summarizeExpression turns Axelor expressions into short labels', () => {
    const cases = [
      ['row["translation"]', 'translation'],
      [' row._outer["product_name"]', 'product_name'],
      ['Formatter.format(row["ex_tax_total"], row["number_of_decimals"] == 0? "#,##0" : "#,##0.")', 'fmt(ex_tax_total)'],
      ['if(row["translation"] != null) {row["translation"]} else {row._outer["unitname"]}', 'translation | unitname'],
      ['row["translation"]+\' \'+row._outer._outer["invoice_date"]', 'translation + invoice_date'],
      ['if(row["GroupExTaxTotal"] != 0) {Formatter.format(row["GroupExTaxTotal"], "#")}', 'fmt(GroupExTaxTotal)'],
      ['1 + 1', '1 + 1'],
    ];
    for (const [expr, label] of cases) assert.equal(summarizeExpression(expr), label, expr);
  });

  test('parseTextContent splits VALUE-OF from literal text', () => {
    assert.deepEqual(
      parseTextContent('<VALUE-OF>row["translation"]</VALUE-OF> :&nbsp;<VALUE-OF format="^">" "</VALUE-OF><B>x</B>'),
      [
        { kind: 'expr', label: 'translation', raw: 'row["translation"]' },
        { kind: 'text', value: ' : x' },
      ],
    );
  });

  test('parseTextContent shows the translation key when it is known', () => {
    assert.equal(parseTextContent('<VALUE-OF>row["translation"]</VALUE-OF>', 'Invoice.productCode')[0].label, 'productCode');
  });

  test('columnPercents keeps real proportions across units', () => {
    assert.deepEqual(columnPercents(['1in', '2.54cm', '2in']), [25, 25, 50]);
    assert.deepEqual(columnPercents(['80%', '20%']), [80, 20]);
    assert.equal(columnPercents(['1in', null]), null);
  });

  test('expandColumns repeats columns with repeat > 1', () => {
    assert.deepEqual(expandColumns([{ id: 1, repeat: 2 }, { id: 2 }]).map((c) => c.id), [1, 1, 2]);
  });

  test('resizeWidth keeps the declared unit and ignores zoom', () => {
    assert.equal(resizeWidth('2in', 100, 150, 0.5), '3in');
    assert.equal(resizeWidth('20%', 100, 50, 1), '10%');
    assert.equal(resizeWidth(null, 100, 150, 0.5), '300px');
  });

  test('pageSizePx follows page type and orientation', () => {
    assert.deepEqual(pageSizePx('a4', 'auto'), { width: 794, height: 1123 });
    assert.deepEqual(pageSizePx('a4', 'landscape'), { width: 1123, height: 794 });
    assert.deepEqual(pageSizePx('us-letter', 'portrait'), { width: 816, height: 1056 });
  });

  test('orderTableBands places groups around the detail band', () => {
    const row = (id) => ({ id });
    const group = (h, f) => ({ slots: [{ name: 'header', children: [row(h)] }, { name: 'footer', children: [row(f)] }] });
    const slots = [
      { name: 'header', children: [row(1)] },
      { name: 'groups', children: [group(2, 6), group(3, 5)] },
      { name: 'detail', children: [row(4)] },
      { name: 'footer', children: [row(7)] },
      { name: 'columns', children: [row(99)] },
    ];
    assert.deepEqual(orderTableBands(slots).flatMap((b) => b.rows.map((r) => r.id)), [1, 2, 3, 4, 5, 6, 7]);
  });

  test('filterFiles matches every word, ignoring case and accents', () => {
    const files = [{ name: 'Invoice.rptdesign', relPath: 'reports/Invoice.rptdesign' }, { name: 'Échéance.rptdesign', relPath: 'x/Échéance.rptdesign' }];
    assert.deepEqual(filterFiles(files, 'inv rep').map((f) => f.name), ['Invoice.rptdesign']);
    assert.deepEqual(filterFiles(files, 'echeance').map((f) => f.name), ['Échéance.rptdesign']);
    assert.equal(filterFiles(files, ' ').length, 2);
  });
});

describe('Canvas metadata on Axelor Invoice', { skip: !existsSync(AXELOR_INVOICE_REPORT) }, () => {
  let stack;
  let report;
  before(async () => {
    stack = await startTestStack({ daemonPort: 4195, bridgePort: 4194 });
    report = await (await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: AXELOR_INVOICE_REPORT } })).json();
  });
  after(async () => { if (stack) await stack.stop(); });

  test('visibility rules are summarised', () => {
    const node = findNode(report.body, (n) => n.hasVisibility && n.type === 'Column');
    assert.match(node.visibilitySummary, /^all: .+/);
  });

  test('translated headers expose their translation key', () => {
    const table = findNode(report.body, (n) => n.name === 'InvoiceLineTable1');
    const header = findNode(table.slots.find((s) => s.name === 'header').children, (n) => n.type === 'Text');
    assert.match(header.bindingHint, /^[A-Z]\w+\.\w+/);
  });
});
