// Where a pasted or dropped picture goes, and which files of a paste are taken
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterItem, copiedFiles, dropPlace, isPictureFile, pastePlace } from '../../web/src/lib/picture-place.ts';

const node = (id, type, slots = {}, more = {}) => ({ id, type, ...more, slots: Object.entries(slots).map(([name, children]) => ({ name, children })) });
const report = {
  id: 1,
  masterPages: [node(2, 'SimpleMasterPage', { pageHeader: [node(3, 'Label')], pageFooter: [] })],
  body: [
    node(10, 'Label'),
    node(11, 'Image'),
    node(12, 'Table', { detail: [node(13, 'Row', { cells: [node(14, 'Cell', { content: [node(15, 'Data')] })] })] }),
    node(20, 'List', { detail: [node(21, 'Label')] }),
    node(30, 'ExtendedItem', { crosstab: [node(31, 'Cell', { content: [node(32, 'Data', {}, { fixed: true })] }, { fixed: true })] }),
  ],
};

test('a paste goes into the selected image, inside a container, or after the selected item', () => {
  const at = (id) => pastePlace(report, id);
  assert.deepEqual(at(11), { replace: 11 });
  assert.deepEqual(at(14), { parentId: 14 });
  assert.deepEqual(at(20), { parentId: 20 });
  assert.deepEqual(at(2), { parentId: 2 });
  assert.deepEqual(at(10), { parentId: 1, slotName: 'body', position: 1 });
  assert.deepEqual(at(15), { parentId: 14, slotName: 'content', position: 1 });
  assert.deepEqual(at(21), { parentId: 20, slotName: 'detail', position: 1 });
  // A row holds no picture, and a crosstab takes none
  assert.deepEqual(at(13), { parentId: 1, slotName: 'body', position: 3 });
  assert.deepEqual(at(32), { parentId: 1, slotName: 'body', position: 5 });
  // Nothing, the report, or something that is not on the page
  for (const id of [null, 1, 999]) assert.deepEqual(at(id), { parentId: 1 });
  assert.deepEqual(afterItem(report, 11), { parentId: 1, slotName: 'body', position: 2 });
});

test('a drop goes where its mark is', () => {
  const at = (id, below = false) => dropPlace(report, id, () => below);
  assert.deepEqual(at(11), { place: { replace: 11 }, mark: { targetId: 11, mode: 'inside' } });
  assert.deepEqual(at(10), { place: { parentId: 1, slotName: 'body', position: 0 }, mark: { targetId: 10, mode: 'before' } });
  assert.deepEqual(at(10, true), { place: { parentId: 1, slotName: 'body', position: 1 }, mark: { targetId: 10, mode: 'after' } });
  assert.deepEqual(at(14), { place: { parentId: 14, slotName: 'content' }, mark: { targetId: 14, mode: 'inside', slotName: 'content' } });
  assert.deepEqual(at(13).mark, { targetId: 12, mode: 'before' });
  assert.deepEqual(at(32, true).mark, { targetId: 30, mode: 'after' });
  assert.deepEqual(at(3), { place: { parentId: 2, slotName: 'pageHeader' }, mark: { targetId: 2, mode: 'inside', slotName: 'pageHeader' } });
  assert.deepEqual(at(null), { place: { parentId: 1 }, mark: { targetId: 30, mode: 'after' } });
  assert.deepEqual(dropPlace({ ...report, body: [] }, null, () => true).mark, { targetId: 1, mode: 'inside' });
});

test('text copied with a picture of it stays text, and the name of a file is not a text', () => {
  const file = { name: 'logo.png', type: 'image/png' };
  const taken = (text) => copiedFiles({ files: [file], getData: () => text }).length;
  assert.equal(taken(''), 1);
  assert.equal(taken('logo.png'), 1);
  assert.equal(taken('/Users/me/logo.png'), 1);
  assert.equal(taken('A1\tB1'), 0);
});

test('other files are not read', () => {
  assert.ok(isPictureFile({ name: 'logo', type: 'image/webp' }), 'the engine says what is wrong with it');
  assert.ok(isPictureFile({ name: 'LOGO.PNG', type: '' }));
  assert.ok(!isPictureFile({ name: 'invoice.pdf', type: 'application/pdf' }));
  assert.ok(!isPictureFile({ name: 'folder', type: '' }));
});
