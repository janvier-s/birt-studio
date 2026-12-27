import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildPrompt } from '../../server/ai-plan.mjs';
import { parseBlocks, parseInline } from '../../web/src/lib/markdown.ts';

describe('Answers of the AI', () => {
  test('text, lists and code are told apart', () => {
    assert.deepEqual(parseBlocks('Bonjour\n\n1. Un\n2. Deux\n   suite\n\n```bash\nls -la\n\ncd x\n```\nFin'), [
      { type: 'text', text: 'Bonjour' },
      { type: 'list', ordered: true, start: 1, items: ['Un', 'Deux\nsuite'] },
      { type: 'code', lang: 'bash', text: 'ls -la\n\ncd x' },
      { type: 'text', text: 'Fin' },
    ]);
  });
  test('a code block without its end is a code block, marked as cut: its command may be too', () => {
    assert.deepEqual(parseBlocks('```bash\nrm -rf "/a/b'), [{ type: 'code', lang: 'bash', text: 'rm -rf "/a/b', cut: true }]);
  });
  test('a code block inside a list loses its indent only', () => {
    assert.deepEqual(parseBlocks('- a\n  ```sql\n  SELECT 1\n    FROM t\n  ```')[1], { type: 'code', lang: 'sql', text: 'SELECT 1\n  FROM t' });
  });
  test('only web links are links', () => {
    assert.equal(parseInline('[x](https://a.fr)')[0].type, 'link');
    for (const bad of ['[x](javascript:alert(1))', '[x](file:///etc/passwd)']) assert.deepEqual(parseInline(bad), [{ type: 'text', text: bad }]);
    assert.deepEqual(parseInline('a `b` **c**').map((p) => p.type), ['text', 'code', 'text', 'strong']);
  });
  test('the AI knows that it has no terminal, and where the user has one', () => {
    const args = { lang: 'fr', message: 'x', root: '/nowhere', port: 1 };
    for (const mode of ['report', 'help']) {
      assert.match(buildPrompt({ ...args, mode }), /You cannot run commands[^]*can turn on a Terminal/);
      assert.match(buildPrompt({ ...args, mode, terminal: true }), /has a Terminal panel/);
      assert.match(buildPrompt({ ...args, mode, terminal: true }), /one command on one line per block[^]*Lancer dans le terminal/);
      assert.match(buildPrompt({ ...args, lang: 'en', mode, terminal: true }), /Run in terminal/);
      assert.doesNotMatch(buildPrompt({ ...args, mode }), /Lancer dans le terminal/);
    }
    assert.doesNotMatch(buildPrompt({ ...args, mode: 'app' }), /You cannot run commands/);
  });
});
