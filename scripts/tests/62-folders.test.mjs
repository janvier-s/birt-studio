// "Parcourir" in the save as window: the folders of this computer, by name only.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { folderRoutes, listFolders, wholePath } from '../../server/folders.mjs';

describe('folders of the save as window', () => {
  let root;
  before(() => {
    root = mkdtempSync(path.join(tmpdir(), 'birt-folders-'));
    for (const dir of ['Rapport 10', 'Rapport 2', '.cache', 'Été/2026']) mkdirSync(path.join(root, dir), { recursive: true });
    writeFileSync(path.join(root, 'facture.rptdesign'), '');
    symlinkSync(path.join(root, 'Été'), path.join(root, 'lien'), 'junction');
    symlinkSync(path.join(root, 'nowhere'), path.join(root, 'broken'), 'junction');
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  test('lists folders only, in natural order, without hidden ones or broken links', async () => {
    const list = await listFolders(root);
    assert.equal(list.dir, root);
    assert.equal(list.parent, path.dirname(root));
    assert.deepEqual(list.folders.map((f) => f.name), ['Été', 'lien', 'Rapport 2', 'Rapport 10']);
    assert.equal(list.folders[0].path, path.join(root, 'Été'));
  });

  test('a folder being typed gives the closest one that exists', async () => {
    assert.equal((await listFolders(path.join(root, 'Été', '20'))).dir, path.join(root, 'Été'));
    assert.equal((await listFolders(path.join(root, 'facture.rptdesign'))).dir, root);
  });

  test('empty, "~" and relative paths start from the home folder', async () => {
    assert.equal(wholePath('~/BIRT', root), path.join(root, 'BIRT'));
    assert.equal(wholePath('BIRT', root), null);
    for (const typed of ['', '~', 'BIRT']) assert.equal((await listFolders(typed, root)).dir, root);
  });

  test('the top of the disk has no parent', async () => {
    assert.equal((await listFolders(path.parse(root).root)).parent, null);
  });

  test('answers its own address only, and only to read', async () => {
    const sent = [];
    const handle = folderRoutes({ sendJson: (_res, status, body) => sent.push([status, body]) });
    const ask = (method, address) => handle({ method }, {}, new URL(address, 'http://127.0.0.1'));
    assert.equal(await ask('GET', '/api/fonts'), false);
    assert.equal(await ask('GET', `/api/folders?dir=${encodeURIComponent(root)}`), true);
    assert.equal(await ask('POST', '/api/folders'), true);
    assert.deepEqual(sent.map(([status]) => status), [200, 405]);
    assert.equal(sent[0][1].dir, root);
  });
});
