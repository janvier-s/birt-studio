// Writes one sound down with TinyASR (https://github.com/dkaraush/tinyasr, GPL-3.0), then ends: its memory goes with it.
// workerData: { sound: ArrayBuffer (16 bits, one channel, 16 kHz), lang, packs: { fr, en }, detector, words }
import { readFileSync } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { gunzipSync } from 'node:zlib';

const here = (name) => new URL(name, import.meta.url);
const { exports: x } = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(here('tinyasr.wasm'))), { env: { now: () => performance.now() / 1000 } });

const memory = () => new Uint8Array(x.memory.buffer);
/** Copies bytes in. What is put stays there: the worker is short. */
function put(bytes) {
  const at = x.tinyasr_alloc(bytes.length);
  memory().set(bytes, at);
  return at;
}
const putText = (text) => put(Buffer.from(`${text}\0`));
function readText(at) {
  const all = memory();
  return Buffer.from(all.subarray(at, all.indexOf(0, at))).toString('utf8');
}
const PROBLEM = 512;
const problem = x.tinyasr_alloc(PROBLEM);
memory()[problem] = 0;
function must(handle, what) {
  if (!handle) throw new Error(readText(problem) || what);
  return handle;
}

const LANGS = ['fr', 'en'];
const { sound, packs, detector, words } = workerData;
let { lang } = workerData;
const samples = Float32Array.from(new Int16Array(sound), (v) => v / 32768);
const pcm = put(new Uint8Array(samples.buffer));
const vad = gunzipSync(readFileSync(here('silero_vad.onnx.gz')));
const vadAt = put(vad);

if (lang === 'auto') {
  const model = gunzipSync(readFileSync(detector));
  const finder = must(x.tinylid_load(put(model), model.length), 'language detector');
  x.tinylid_set_vad(finder, vadAt, vad.length);
  const found = putText(' '.repeat(31));
  // 0: no speech
  lang = x.tinylid_detect(finder, pcm, samples.length, putText(LANGS.join(',')), found, 32, 0) === 1 ? readText(found) : LANGS[0];
}
const pack = gunzipSync(readFileSync(packs[lang]));
const models = must(x.tinyasr_load(put(pack), pack.length, vadAt, vad.length, problem, PROBLEM), 'model');
// 0: the careful search of the library. It made one error less in ten than the quick one, for a little more time.
const file = must(x.tinyasr_file_new(models, putText(lang), 0, problem, PROBLEM), 'language');
if (words?.[lang]) x.tinyasr_file_set_context(file, 0, putText(words[lang]), 0, 0);
x.tinyasr_file_push(file, pcm, samples.length);
x.tinyasr_file_finish(file);
let text = '';
for (let piece; (piece = x.tinyasr_file_next(file));) {
  for (const word of JSON.parse(readText(piece))) text += `${text && !word.join ? ' ' : ''}${word.text}`;
}
parentPort.postMessage(text);
