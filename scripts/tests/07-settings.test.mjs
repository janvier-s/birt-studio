import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import path from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ROOT_DIR } from './_harness.mjs';
import {
  favoriteKey,
  installedFirst,
  orderAgents,
  setAgentShown,
  sortModels,
  splitFavorites,
  toggleFavorite,
  visibleAgents,
} from '../../web/src/lib/ai-models.ts';
import {
  SETTINGS,
  addFolder,
  clampFontSize,
  getSetting,
  moveEntry,
  removeFolder,
  reportFolders,
  resetSettings,
  resolveTheme,
  setSetting,
  subscribeSettings,
  useSetting,
} from '../../web/src/lib/settings.ts';

const store = new Map();
let blocked = false;
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => {
    if (blocked) throw new Error('QuotaExceededError');
    store.set(k, String(v));
  },
  removeItem: (k) => void store.delete(k),
};

// Vite's `?raw` imports, for Node
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!specifier.endsWith('?raw')) return nextResolve(specifier, context);
    return { url: new URL(specifier, context.parentURL).href, shortCircuit: true };
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('?raw')) return nextLoad(url, context);
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8');
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true };
  },
});

beforeEach(() => {
  blocked = false;
  resetSettings();
  store.clear();
});

describe('settings', () => {
  test('defaults with an empty storage', () => {
    assert.equal(getSetting('startup'), 'last');
    assert.deepEqual(getSetting('folders'), []);
    assert.equal(getSetting('dataPreviewMode'), 'auto');
    assert.equal(getSetting('theme'), 'system');
    assert.equal(getSetting('codeFontSize'), 13);
    assert.equal(getSetting('aiModelSort'), 'recommended');
    assert.ok(['fr', 'en'].includes(getSetting('lang')));
  });

  test('the empty startup screen is an explicit choice', () => {
    setSetting('startup', 'empty');
    assert.equal(getSetting('startup'), 'empty');
  });

  test('keys and values of the previous version are unchanged', () => {
    for (const { key } of Object.values(SETTINGS)) assert.match(key, /^birt-studio-/);
    store.set('birt-studio-theme', 'dark');
    store.set('birt-studio-lang', 'fr');
    assert.equal(getSetting('theme'), 'dark');
    assert.equal(getSetting('lang'), 'fr');
  });

  test('a damaged value in each key gives the default', () => {
    for (const [name, def] of Object.entries(SETTINGS)) {
      for (const bad of ['{oops', '999', '{"a":1}', '']) {
        store.set(def.key, bad);
        assert.deepEqual(getSetting(name), def.fallback(), `${name} = ${bad}`);
      }
    }
    store.set('birt-studio-folders', '["/a", 3, "", "/a"]');
    assert.deepEqual(getSetting('folders'), ['/a']);
  });

  test('writes, keeps the same object, refuses invalid values and tells the listeners', () => {
    let calls = 0;
    const stop = subscribeSettings(() => calls++);
    setSetting('folders', ['/a', '/b']);
    assert.equal(store.get('birt-studio-folders'), '["/a","/b"]');
    assert.equal(getSetting('folders'), getSetting('folders'));
    setSetting('codeFontSize', 42);
    setSetting('theme', 'pink');
    assert.equal(getSetting('codeFontSize'), 13);
    assert.equal(calls, 1);
    stop();
    setSetting('theme', 'light');
    assert.equal(calls, 1);
  });

  test('a refused storage still applies the change', () => {
    blocked = true;
    setSetting('theme', 'dark');
    assert.equal(getSetting('theme'), 'dark');
  });

  test('reset removes the settings only', () => {
    for (const k of ['birt-studio-recent', 'birt-studio-panels-v1', 'birt-studio-ai-model:claude']) store.set(k, 'x');
    setSetting('theme', 'dark');
    setSetting('aiFavorites', ['claude:opus']);
    resetSettings();
    assert.deepEqual([...store.keys()], ['birt-studio-recent', 'birt-studio-panels-v1', 'birt-studio-ai-model:claude']);
    assert.equal(getSetting('theme'), 'system');
  });

  test('useSetting reads the stored value', () => {
    const require = createRequire(path.join(ROOT_DIR, 'web/package.json'));
    const React = require('react');
    const { renderToString } = require('react-dom/server');
    setSetting('codeFontSize', 15);
    const Show = () => React.createElement('b', null, useSetting('codeFontSize')[0]);
    assert.equal(renderToString(React.createElement(Show)), '<b>15</b>');
  });

  test('theme, font size and folders', () => {
    assert.equal(resolveTheme('system', true), 'dark');
    assert.equal(resolveTheme('system', false), 'light');
    assert.equal(resolveTheme('light', true), 'light');
    assert.deepEqual([9, 25, 13.6, NaN].map(clampFontSize), [10, 24, 14, 13]);
    assert.deepEqual(reportFolders([], '/d'), ['/d']);
    assert.deepEqual(reportFolders([], undefined), []);
    assert.deepEqual(reportFolders(['/a'], '/d'), ['/a']);
    assert.deepEqual(addFolder(['/a'], ' /b/ '), ['/a', '/b']);
    assert.deepEqual(addFolder(['/a'], '/a/'), ['/a']);
    assert.deepEqual(addFolder([], '/'), ['/']);
    assert.deepEqual(removeFolder(['/a', '/b'], '/a'), ['/b']);
    assert.deepEqual(moveEntry(['a', 'b', 'c'], 'c', -1), ['a', 'c', 'b']);
    assert.deepEqual(moveEntry(['a', 'b'], 'a', -1), ['a', 'b']);
  });
});

describe('AI menu helpers', () => {
  const agents = [
    { id: 'claude', available: true },
    { id: 'codex', available: false },
    { id: 'opencode', available: true },
  ];
  const ids = (list) => list.map((a) => a.id);

  test('order and hidden agents', () => {
    assert.deepEqual(ids(orderAgents(agents, ['opencode', 'gone'])), ['opencode', 'claude', 'codex']);
    assert.deepEqual(ids(installedFirst(orderAgents(agents, ['codex']))), ['claude', 'opencode', 'codex']);
    assert.deepEqual(ids(visibleAgents(agents, ['claude', 'codex'], 'claude')), ['claude', 'opencode']);
    assert.deepEqual(setAgentShown([], 'codex', false, 'claude'), ['codex']);
    assert.deepEqual(setAgentShown(['codex'], 'codex', true), []);
    assert.deepEqual(setAgentShown([], 'claude', false, 'claude'), []);
  });

  test('favourites and sorting', () => {
    const models = [{ id: 'z/10', label: 'Model 10' }, { id: 'a/2', label: 'model 2' }];
    const favorites = toggleFavorite(['opencode:gone'], 'opencode', 'a/2');
    assert.deepEqual(favorites, ['opencode:gone', favoriteKey('opencode', 'a/2')]);
    assert.deepEqual(ids(splitFavorites(models, 'opencode', favorites).favorites), ['a/2']);
    assert.deepEqual(ids(splitFavorites(models, 'opencode', favorites).others), ['z/10']);
    assert.deepEqual(splitFavorites(models, 'claude', favorites).favorites, []);
    assert.deepEqual(toggleFavorite(favorites, 'opencode', 'a/2'), ['opencode:gone']);
    assert.deepEqual(ids(sortModels(models, 'name')), ['a/2', 'z/10']);
    assert.deepEqual(ids(sortModels(models, 'recommended')), ['z/10', 'a/2']);
  });
});

describe('about', () => {
  const words = { modified: 'modifié', unknown: 'inconnu' };

  test('licence, credits, source link and copied lines', async () => {
    const about = await import('../../web/src/lib/about.ts');
    assert.match(about.LICENSE_TEXT, /GNU AFFERO GENERAL PUBLIC LICENSE/);
    assert.match(about.NOTICE_TEXT, /^BIRT Studio/);
    assert.equal(about.sourceUrl('26c696a'), `${about.REPOSITORY_URL}/tree/26c696a`);
    assert.equal(about.sourceUrl(''), about.REPOSITORY_URL);
    assert.equal(about.commitLabel(words, '', true), 'inconnu');
    assert.equal(
      about.aboutText(words, '4.26.0', { version: '0.1.0', commit: '26c696a', dirty: true }),
      'BIRT Studio 0.1.0\nCommit 26c696a (modifié)\nBIRT 4.26.0',
    );
  });
});
