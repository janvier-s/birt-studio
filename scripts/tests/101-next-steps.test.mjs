// The buttons under an answer: tags written by the AI, taken out of its text by the server.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
// First: it gives the tests a settings folder of their own
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { nextReader } from '../../server/ai-next.mjs';
import { buildPrompt } from '../../server/ai-plan.mjs';

function read(...chunks) {
  const said = [];
  const found = [];
  const reader = nextReader((text) => said.push(text), (steps) => found.push(steps));
  chunks.forEach(reader.push);
  reader.end();
  return { text: said.join(''), said, steps: found[0] ?? null, times: found.length };
}

describe('tags of an answer', () => {
  const answer = 'Le total est ajouté.\n[[next:Sous-total|Ajoute un sous-total par client.]]\n[[next:act:Corriger|Corrige la formule.]]';
  const steps = [{ title: 'Sous-total', prompt: 'Ajoute un sous-total par client.' }, { title: 'Corriger', prompt: 'Corrige la formule.', act: true }];

  test('they leave the text and come once, wherever the answer is cut', () => {
    for (let at = 0; at <= answer.length; at++) {
      const got = read(answer.slice(0, at), answer.slice(at));
      assert.equal(got.text.trim(), 'Le total est ajouté.', `cut at ${at}`);
      assert.deepEqual(got.steps, steps, `cut at ${at}`);
      assert.equal(got.times, 1);
    }
    assert.deepEqual(read(...answer).steps, steps, 'letter by letter');
  });

  test('the text does not wait, and other tags and brackets stay', () => {
    assert.deepEqual(read('Un ', 'mot').said, ['Un ', 'mot']);
    for (const text of ['Cliquez sur [[ui:render]].', 'row["a"][[0]]', 'fin [', 'fin [[ne']) assert.deepEqual(read(text), { text, said: read(text).said, steps: null, times: 0 });
  });

  test('two at most, no double, nothing empty, no half', () => {
    assert.equal(read('[[next:A|a]][[next:B|b]][[next:C|c]]').steps.length, 2);
    assert.equal(read('[[next:A|a]][[next:A|b]]').steps.length, 1);
    assert.equal(read('ok [[next:|]] [[next: | x]]').steps, null);
    assert.deepEqual(read('[[next:Vérifier]]').steps, [{ title: 'Vérifier', prompt: 'Vérifier' }]);
    assert.deepEqual(read('ok [[next:Ajou'), { text: 'ok ', said: ['ok '], steps: null, times: 0 });
  });

  test('a tag that never ends is text again, and long ones are cut', () => {
    const text = `[[next:${'x'.repeat(900)}`;
    assert.equal(read(text, ' suite').text, `${text} suite`);
    const [step] = read(`[[next:${'t'.repeat(100)}|${'p'.repeat(500)}]]`).steps;
    assert.equal(step.title.length, 60);
    assert.equal(step.prompt.length, 400);
    assert.deepEqual(read('[[next:A\n b|c\n\u0007d]]').steps, [{ title: 'A b', prompt: 'c d' }]);
  });
});

test('the AI is only told about them when the setting is on, and never in Developer mode', () => {
  const prompt = (mode, nextSteps, more = {}) => buildPrompt({ mode, lang: 'fr', message: 'x', root: ROOT_DIR, nextSteps, ...more });
  for (const mode of ['report', 'help']) {
    assert.match(prompt(mode, true), /\[\[next:Short title\|Full request\]\]/);
    assert.doesNotMatch(prompt(mode, false), /NEXT STEPS|^false$/m);
  }
  assert.match(prompt('help', true), /\[\[next:act:/);
  assert.doesNotMatch(prompt('report', true), /\[\[next:act:/);
  assert.doesNotMatch(prompt('app', true), /NEXT STEPS/);
});

describe('through the server', () => {
  let stack;
  before(async () => {
    stack = await startTestStack({ bridgeEnv: { BIRT_CLI_OPENCODE: path.join(ROOT_DIR, 'scripts', 'tests', '_fake-opencode.mjs'), FAKE_OPENCODE_MODELS: 'opencode-go/deepseek-v4.1-flash' } });
  });
  after(() => stack?.stop());

  test('the page gets the buttons apart from the text, and none when the setting is off', async () => {
    const ask = async (nextSteps) => {
      const res = await stack.bridgeFetch('/api/chat', { method: 'POST', json: { provider: 'opencode', model: 'opencode-go/deepseek-v4.1-flash', message: 'CASE_NEXT', lang: 'fr', mode: 'help', nextSteps } });
      assert.equal(res.status, 200);
      const all = await res.text();
      const of = (type) => [...all.matchAll(new RegExp(`event: ${type}\\ndata: (.*)`, 'g'))].map((m) => JSON.parse(m[1]));
      return { text: of('chunk').map((c) => c.text).join('').trim(), next: of('next-steps') };
    };
    assert.deepEqual(await ask(true), { text: 'Voici.', next: [{ steps: [{ title: 'Sous-total', prompt: 'Ajoute un sous-total.' }] }] });
    assert.deepEqual((await ask(false)).next, []);
  });

  test('the settings show the rule only when it is sent', async () => {
    const rules = async (nextSteps) => (await (await stack.bridgeFetch(`/api/settings/context?mode=report&lang=fr&nextSteps=${nextSteps}`)).json()).parts.find((p) => p.id === 'rules').text;
    assert.match(await rules('on'), /NEXT STEPS/);
    assert.doesNotMatch(await rules('off'), /NEXT STEPS/);
  });
});
