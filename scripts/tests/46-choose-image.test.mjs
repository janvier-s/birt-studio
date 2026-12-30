// "Choose an image...": the picture goes into the report, and the image shows it, in one undo step
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4YGCAFTEMLQkARmxIAeJ265UAAAAASUVORK5CYII=';
const PICTURES = {
  'image/png': ['red.png', PNG],
  'image/gif': ['red.gif', 'R0lGODdhCAAIAJEAAAAAAMAwMP///wAAACH5BAQAAAAALAAAAAAIAAgAAAIHjI+py+1dAAA7'],
  'image/bmp': ['red.bmp', 'Qk32AAAAAAAAADYAAAAoAAAACAAAAPj///8BABgAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDAMDDA'],
  'image/jpeg': ['red.jpg', '/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAACKADAAQAAAABAAAACAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgACAAIAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMADw8PDw8PGg8PGiQaGhokMSQkJCQxPjExMTExPks+Pj4+Pj5LS0tLS0tLS1paWlpaWmlpaWlpdnZ2dnZ2dnZ2dv/bAEMBEhMTHhweNBwcNHtURVR7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e3t7e//dAAQAAf/aAAwDAQACEQMRAD8Ay6KKK5D6A//Z'],
  'image/svg+xml': ['red.svg', Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="red"/></svg>').toString('base64')],
};
const REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label id="5"><text-property name="text">Here</text-property></label>
    <image id="6"><property name="source">file</property><expression name="uri" type="constant">missing.png</expression></image></body></report>`;

describe('Choose an image', () => {
  let stack;
  let dir;
  let n = 0;
  const post = async (route, json) => {
    const res = await stack.bridgeFetch(route, { method: 'POST', json: json ?? {} });
    const text = await res.text();
    return { status: res.status, text, headers: res.headers, json: () => JSON.parse(text) };
  };
  const choose = (id, name, data) => post(`/api/element/${id}/structure`, { name: 'images', action: 'add', item: { name, data } });
  const valueOf = (answer, name) => answer.json().element.properties.find((p) => p.name === name)?.value;
  const embedded = (xml) => [...xml.matchAll(/<property name="name">([^<]*)<\/property>\s*<property name="type">([^<]*)</g)].map((m) => [m[1], m[2]]);
  async function open() {
    const file = path.join(dir, `r${++n}.rptdesign`);
    writeFileSync(file, REPORT);
    const res = await post('/api/open', { path: file });
    assert.equal(res.status, 200);
    return res.json().xml;
  }
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-image-')));
    stack = await startTestStack({ daemonPort: 4296, bridgePort: 4297 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('a new image shows the chosen file, and one undo takes it back', async () => {
    await open();
    const added = (await post('/api/element/add', { parentId: 1, type: 'Image' })).json();
    const chosen = await choose(added.newId, 'red.png', PNG);
    assert.equal(chosen.status, 200, chosen.text.slice(0, 200));
    assert.deepEqual([valueOf(chosen, 'source'), valueOf(chosen, 'imageName')], ['embed', 'red.png']);
    assert.deepEqual(embedded(chosen.json().report.xml), [['red.png', 'image/png']]);
    const shown = await stack.bridgeFetch(`/api/image/${added.newId}`);
    assert.equal(Buffer.from(await shown.arrayBuffer()).toString('base64'), PNG);
    const undone = (await post('/api/undo')).json();
    assert.equal((undone.report ?? undone).xml, added.report.xml);
  });

  test('an image that had an address loses it, and undo gives it back', async () => {
    const before = await open();
    const chosen = await choose(6, 'red.png', PNG);
    assert.equal(chosen.status, 200, chosen.text.slice(0, 200));
    assert.doesNotMatch(chosen.json().report.xml, /missing\.png/);
    const undone = (await post('/api/undo')).json();
    assert.equal((undone.report ?? undone).xml, before);
  });

  for (const [type, [name, data]] of Object.entries(PICTURES)) {
    test(`${type} is kept with its type and printed`, async () => {
      await open();
      const chosen = await choose(6, name, data);
      assert.equal(chosen.status, 200, chosen.text.slice(0, 200));
      assert.deepEqual(embedded(chosen.json().report.xml), [[name, type]]);
      for (const format of ['HTML', 'PDF']) {
        const res = await post('/api/render', { format });
        assert.equal(res.status, 200, res.text.slice(0, 200));
        assert.equal(decodeURIComponent(res.headers.get('x-render-problems') ?? ''), '', format);
        if (format === 'HTML') assert.ok(res.text.includes(`data:${type}`), 'the picture is not in the page');
      }
    });
  }

  test('the same file is kept once, another one with the same name gets its own', async () => {
    await open();
    const image = (await post('/api/element/add', { parentId: 1, type: 'Image' })).json().newId;
    await choose(6, 'red.png', PNG);
    assert.equal(valueOf(await choose(image, 'red.png', PNG), 'imageName'), 'red.png');
    const other = await choose(image, 'red.png', PICTURES['image/gif'][1]);
    assert.equal(valueOf(other, 'imageName'), 'red-2.png');
    // The type is the one of the content, not the one of the file name
    assert.deepEqual(embedded(other.json().report.xml), [['red.png', 'image/png'], ['red-2.png', 'image/gif']]);
  });

  test('a file that BIRT cannot print is refused, and nothing changes', async () => {
    const before = await open();
    const refused = await choose(6, 'notes.png', Buffer.from('not a picture').toString('base64'));
    assert.equal(refused.status, 409);
    assert.deepEqual([refused.json().code, refused.json().detail], ['IMAGE_TYPE', 'notes.png']);
    assert.equal((await (await stack.bridgeFetch('/api/report')).json()).xml, before);
  });

  test('a pasted picture is added with its image, where asked, in one undo step', async () => {
    const before = await open();
    const added = await post('/api/element/add', { parentId: 1, type: 'Image', position: 1, picture: { name: 'red.png', data: PNG } });
    assert.equal(added.status, 200, added.text.slice(0, 200));
    const { newId, report } = added.json();
    assert.deepEqual(report.body.map((n) => n.id), [5, newId, 6]);
    assert.equal(report.body[1].imageName, 'red.png');
    assert.deepEqual(embedded(report.xml), [['red.png', 'image/png']]);
    const undone = (await post('/api/undo')).json();
    assert.equal((undone.report ?? undone).xml, before);
  });

  test('a pasted file that BIRT cannot print adds nothing at all', async () => {
    const before = await open();
    const refused = await post('/api/element/add', { parentId: 1, type: 'Image', picture: { name: 'notes.png', data: Buffer.from('no').toString('base64') } });
    assert.equal(refused.status, 409);
    assert.equal(refused.json().code, 'IMAGE_TYPE');
    assert.equal((await (await stack.bridgeFetch('/api/report')).json()).xml, before);
  });
});
