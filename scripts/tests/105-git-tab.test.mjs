import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});

const { getMessages } = await import('../../web/src/i18n.ts');
const { problemText } = await import('../../web/src/lib/versions.ts');
const { suggestForMany, suggestMessage } = await import('../../web/src/lib/commit-message.ts');

const none = { count: 0, items: [] };
const part = (...items) => ({ count: items.length, items });
const summary = (more) => ({ added: none, removed: none, changed: none, moved: none, ...more });
const both = (value, name = 'facture.rptdesign') => ['en', 'fr'].map((lang) => suggestMessage(value, name, lang, getMessages(lang)));

describe('The suggested message', () => {
  test('says what changed', () => {
    const label = part({ type: 'Label', name: 'Total TTC', was: 'Total' });
    assert.deepEqual(both(summary({ changed: label })), ['Changed: label “Total” → “Total TTC”', 'Modifié : label «\u00a0Total\u00a0» → «\u00a0Total TTC\u00a0»']);
    assert.deepEqual(both(summary({ changed: label, removed: part({ type: 'Cell', name: '' }) })), ['Changed: label “Total” → “Total TTC”; Removed: cell', 'Modifié : label «\u00a0Total\u00a0» → «\u00a0Total TTC\u00a0» ; Supprimé : cellule']);
  });
  test('a new file, a change of the code only, a very large report', () => {
    assert.deepEqual(both(null), ['Add facture.rptdesign', 'Ajout de facture.rptdesign']);
    assert.deepEqual(both(summary()), ['Small differences in the code only', 'Petites différences dans le code seulement']);
    assert.deepEqual(both({ sizes: [1e7, 2e7] }), ['Update facture.rptdesign', 'Modification de facture.rptdesign']);
  });
  test('is one line of 72 characters at most, cut at a word', () => {
    const long = part(...Array.from({ length: 12 }, (_, i) => ({ type: 'Label', name: `Line\n${i} of the invoice` })));
    for (const text of [...both(summary({ added: long })), ...both(null, `${'a'.repeat(100)}.rptdesign`)]) {
      assert.ok(text.length <= 72 && text.endsWith('...') && !text.includes('\n'), text);
    }
    assert.match(both(summary({ added: long }))[0], /^Added: label “Line 0 of the invoice”, label “Line 1 of the invoice”,? ?\S*\.\.\.$/);
  });
});

describe('The suggested message for several files', () => {
  const file = (path, more) => ({ path, state: 'changed', kind: 'report', usedBy: [], mark: 'x', blocked: null, summary: null, ...more });
  const many = (...files) => ['en', 'fr'].map((lang) => suggestForMany(files, lang, getMessages(lang)));
  const named = (n) => Array.from({ length: n }, (_, i) => file(`invoices/${['Invoice', 'Order', 'Quote'][i] ?? `R${i}`}.rptdesign`));
  test('one report: as before, also with the files it uses', () => {
    const label = summary({ changed: part({ type: 'Label', name: 'Total' }) });
    const logo = file('invoices/logo.png', { kind: 'used', state: 'new' });
    assert.deepEqual(many(file('a/facture.rptdesign', { summary: label }), logo), both(label));
    assert.deepEqual(many(file('a/facture.rptdesign', { state: 'new' }), logo), ['Add facture.rptdesign', 'Ajout de facture.rptdesign']);
    assert.deepEqual(many(file('a/facture.rptdesign')), ['Update facture.rptdesign', 'Modification de facture.rptdesign']);
    assert.deepEqual(many(file('a/facture.rptdesign', { state: 'deleted' })), ['Remove facture.rptdesign', 'Suppression de facture.rptdesign']);
    assert.deepEqual(many(file('a/facture.rptdesign', { state: 'renamed', from: 'a/old.rptdesign' })), ['Rename old.rptdesign to facture.rptdesign', 'Renommage de old.rptdesign en facture.rptdesign']);
    assert.deepEqual(many(file('a/logo.png', { kind: 'used' })), ['Update logo.png', 'Modification de logo.png']);
  });
  test('two, three and nine reports', () => {
    assert.deepEqual(many(...named(2)), ['Update Invoice and Order', 'Mise à jour de Invoice et Order']);
    assert.deepEqual(many(...named(3)), ['Update Invoice, Order and 1 more', 'Mise à jour de Invoice, Order et 1 autre']);
    assert.deepEqual(many(...named(9)), ['Update Invoice, Order and 7 more', 'Mise à jour de Invoice, Order et 7 autres']);
    assert.deepEqual(many(), ['', '']);
  });
  test('72 characters at most, and how many is always said', () => {
    const long = Array.from({ length: 4 }, (_, i) => file(`${`Very long name of a report ${i} `.repeat(2).trim()}.rptdesign`));
    for (const text of many(...long)) assert.ok(text.length <= 72 && /(3 more|3 autres)$/.test(text), text);
    for (const text of many(file(`${'a'.repeat(90)}.rptdesign`), file('b.rptdesign'))) assert.ok(text.length <= 72 && /(1 more|1 autre)$/.test(text), text);
  });
});

test('each refusal has its sentence, in both languages', () => {
  const codes = ['MERGING', 'NO_BRANCH', 'IGNORED', 'UNCHANGED', 'NO_IDENTITY', 'NO_GIT', 'EMPTY_MESSAGE', 'ASK_PROGRAMS', 'ASK_SECRETS', 'REFUSED', 'TOO_SLOW',
    'ALREADY_GIT', 'BAD_FOLDER', 'NO_REPOSITORY', 'FILE_CHANGED', 'UNSAVED', 'REPORT_CHANGED', 'FORCED', 'CASE_RENAMED', 'IS_FOLDER', 'NOT_A_REPORT', 'GONE', 'GIT_FAILED', 'NOT_IN_LIST', 'NOTHING_CHOSEN'];
  const [en, fr] = ['en', 'fr'].map(getMessages);
  for (const code of codes) {
    for (const t of [en, fr]) assert.notEqual(problemText(t, code), t.versions.problemOther, code);
    assert.notEqual(problemText(en, code), problemText(fr, code), code);
  }
});

test('why the team will not get a file: one sentence for each reason, in both languages', () => {
  const texts = ['en', 'fr'].flatMap((lang) => ['outside', 'ignored', 'nested'].map((reason) => getMessages(lang).versions.outside[reason]));
  assert.equal(new Set(texts).size, 6);
  for (const text of texts) assert.ok(text.includes('{file}') && text.includes('{names}'), text);
});
