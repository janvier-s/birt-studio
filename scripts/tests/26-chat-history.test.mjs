import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { byPeriod, forget, prune, remember, searchHistory, togglePin } from '../../web/src/lib/chat-history.ts';

const say = (id, content, role = 'user') => ({ id, role, content });
const chat = (id, updated, text = id) => ({ id, title: text, report: 'Facture', updated, messages: [say(`${id}-1`, text)] });

describe('History of the AI chat', () => {
  test('a conversation is added, then replaced, with its first request as title', () => {
    const one = remember([], { id: 'a', report: 'Facture', updated: 1, messages: [say('1', 'Dates  en\nfrançais')] });
    assert.equal(one[0].title, 'Dates en français');
    const two = remember(one, { id: 'a', report: 'Autre', updated: 9, messages: [say('1', 'Dates'), { ...say('2', 'Fait', 'assistant'), status: '...', approvals: [] }] });
    assert.equal(two.length, 1);
    assert.deepEqual([two[0].title, two[0].report, two[0].updated], ['Dates en français', 'Facture', 9]);
    assert.deepEqual(two[0].messages[1], say('2', 'Fait', 'assistant'));
  });

  test('an empty one is not kept, and reading an old one does not make it recent', () => {
    assert.deepEqual(remember([], { id: 'a', report: '', updated: 1, messages: [] }), []);
    const old = [chat('a', 5)];
    assert.equal(remember(old, { ...old[0], updated: 99 })[0].updated, 5);
  });

  test('the oldest leave first, the pinned ones last', () => {
    const list = [chat('old', 1), chat('mid', 2), chat('new', 3)];
    const size = JSON.stringify(list[0]).length * 2 + 30;
    assert.deepEqual(prune(list, size).map((c) => c.id), ['new', 'mid']);
    assert.deepEqual(prune(togglePin(list, 'old'), size).map((c) => c.id), ['new', 'old']);
  });

  test('search ignores accents and reads the messages', () => {
    const list = [chat('a', 1, 'Mettre les dates en français'), chat('b', 2, 'Logo')];
    assert.deepEqual(searchHistory(list, 'FRANCAIS dates').map((c) => c.id), ['a']);
    assert.equal(searchHistory(list, '  ').length, 2);
    assert.equal(forget(list, 'a').length, 1);
  });

  test('grouped by day, the pinned ones apart', () => {
    const now = new Date(2026, 11, 25, 10);
    const at = (d, h) => new Date(2026, 11, d, h).getTime();
    const list = [chat('t', at(25, 0)), chat('y', at(24, 23)), chat('o', at(20, 9)), { ...chat('p', at(1, 1)), pinned: true }];
    assert.deepEqual(byPeriod(list, now).map(([p, l]) => [p, l[0].id]), [['pinned', 'p'], ['today', 't'], ['yesterday', 'y'], ['older', 'o']]);
  });
});
