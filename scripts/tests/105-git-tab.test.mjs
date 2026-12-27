import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});

const { getMessages } = await import('../../web/src/i18n.ts');
const { problemText } = await import('../../web/src/lib/versions.ts');
const { suggestMessage } = await import('../../web/src/lib/commit-message.ts');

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

test('each refusal has its sentence, in both languages', () => {
  const codes = ['MERGING', 'NO_BRANCH', 'IGNORED', 'UNCHANGED', 'NO_IDENTITY', 'NO_GIT', 'EMPTY_MESSAGE', 'ASK_PROGRAMS', 'ASK_SECRETS', 'REFUSED', 'TOO_SLOW',
    'ALREADY_GIT', 'BAD_FOLDER', 'NO_REPOSITORY', 'FILE_CHANGED', 'UNSAVED', 'REPORT_CHANGED', 'FORCED', 'CASE_RENAMED', 'NOT_A_REPORT', 'GONE', 'GIT_FAILED'];
  const [en, fr] = ['en', 'fr'].map(getMessages);
  for (const code of codes) {
    for (const t of [en, fr]) assert.notEqual(problemText(t, code), t.versions.problemOther, code);
    assert.notEqual(problemText(en, code), problemText(fr, code), code);
  }
});
