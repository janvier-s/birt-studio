// The parameter form with groups, and the words and the connection of a long render
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { patientFetch } from '../../server/patient-fetch.mjs';
import { byGroup } from '../../web/src/lib/preview.ts';
import { renderStages, stageOf } from '../../web/src/lib/render-stages.ts';
import { waitText } from '../../web/src/lib/render-wait.ts';

test('parameters stay in order, those of a group together under its name', () => {
  const g = { id: 7, name: 'g', label: 'Client', cascading: true };
  const list = [{ name: 'a' }, { name: 'b', group: g }, { name: 'c', group: g }, { name: 'd' }];
  assert.deepEqual(byGroup(list).map((x) => [x.id, x.label, x.params.map((p) => p.name).join('')]), [[null, '', 'a'], [7, 'Client', 'bc'], [null, '', 'd']]);
  assert.deepEqual(byGroup([]), []);
});

test('a long wait says only what the engine told', () => {
  const words = { waiting: 'W', data: 'D', layout: 'L', page: 'page {n}', dataPage: 'D {n}', output: 'O', other: '?' };
  const say = (phase, page = null) => waitText({ running: true, seconds: 30, phase, page }, words);
  assert.deepEqual([say('data'), say('data', 12), say('layout'), say('layout', 340), say(null), waitText(null, words)], ['D', 'D 12', 'L', 'page 340', '?', '?']);
});

test('the patient connection keeps the status, the headers and the bytes, and fails when nobody answers', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/empty') return res.writeHead(204).end();
    const parts = [];
    req.on('data', (part) => parts.push(part));
    req.on('end', () => {
      res.writeHead(409, { 'Content-Type': 'application/pdf', 'X-Render-Ms': '12' });
      res.end(Buffer.concat([Buffer.from([0, 255]), ...parts]));
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const res = await patientFetch(url, { method: 'POST', body: Buffer.from('é') });
  assert.deepEqual([res.status, res.ok, res.headers.get('x-render-ms')], [409, false, '12']);
  assert.deepEqual([...Buffer.from(await res.arrayBuffer())], [0, 255, 0xc3, 0xa9]);
  const empty = await patientFetch(url + '/empty');
  assert.equal(empty.status, 204);
  assert.equal(empty.body, null);
  await new Promise((done) => server.close(done));
  await assert.rejects(patientFetch(url));
});

test('the stages follow the engine, and an end marks the stage where it happened', () => {
  const say = (at, end) => renderStages(at, end).map((stage) => stage.status).join(' ');
  assert.deepEqual([null, 'waiting', 'open', 'run', 'data', 'layout', 'output'].map(stageOf), [0, 0, 0, 1, 1, 1, 2]);
  assert.equal(say(0), 'running queued queued');
  assert.equal(say(1), 'done running queued');
  assert.equal(say(1, 'failed'), 'done failed skipped');
  assert.equal(say(2, 'stopped'), 'done done stopped');
});
