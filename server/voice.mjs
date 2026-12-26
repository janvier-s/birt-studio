// Speech to text for the AI chat, on this computer only. TinyASR comes with the app (server/tinyasr); whisper.cpp
// (https://github.com/ggml-org/whisper.cpp, MIT) is for those who installed it and want the larger model.
// The only thing that uses the network is the download of a model, when the user clicks.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';

/** Fixed versions of the files: what is downloaded is always what was checked */
const TINY = 'https://raw.githubusercontent.com/dkaraush/tinyasr/39021c5372df3d311c9968583c60331e03ab097b/models';
const WHISPER = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1';
/** `engine`: what reads the model. `page`: about these files, for the user. */
export const MODELS = {
  tiny: {
    engine: 'tinyasr',
    page: 'https://github.com/dkaraush/tinyasr',
    files: [
      { from: TINY, file: 'fr-de.tzf.gz', size: 32274593, sha256: 'bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226' },
      { from: TINY, file: 'en-es-it-pt.tzf.gz', size: 32201841, sha256: '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20' },
      { from: TINY, file: 'tinylid.bin.gz', size: 3878012, sha256: '3c5a84e8ef21c8245f07a9fe1f3ea2c0bf1366b2a2db7ecc26668d491ecf8e79' },
    ],
  },
  turbo: {
    engine: 'whisper',
    page: 'https://huggingface.co/ggerganov/whisper.cpp',
    files: [{ from: WHISPER, file: 'ggml-large-v3-turbo-q5_0.bin', size: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' }],
  },
};
/** Words of this work, that a recogniser would otherwise take for more common ones */
const WORDS = {
  fr: 'colonne, ligne, tableau, cellule, saut de page, jeu de données, source de données, paramètre, requête, script, en-tête, pied de page, numéro de page, sous-total, bordure, marge, police, graphique, décimales, TVA, hors taxes, logo, PDF, BIRT',
  en: 'column, row, table, cell, page break, data set, data source, parameter, query, script, header, footer, page number, subtotal, border, margin, font, chart, decimals, VAT, logo, PDF, BIRT',
};
export const LANGUAGES = ['fr', 'en', 'auto'];
const RATE = 16000;
/** The page stops by itself a little before */
export const MAX_SECONDS = 310;
export const MAX_SOUND = 44 + MAX_SECONDS * RATE * 2;
const STALLED_MS = 60000;
const WRITING_MS = 180000;

/** `code` is shown by the page in the language of the user */
export class VoiceError extends Error {
  constructor(code, status = 400, message = code) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const isFile = (file) => Boolean(statSync(file, { throwIfNoEntry: false })?.isFile());

/** The program of whisper.cpp, installed by the user. `own`: a folder where it can also be put, for Windows. */
export function findEngine(own, env = process.env, platform = process.platform) {
  if (env.BIRT_WHISPER) return isFile(env.BIRT_WHISPER) ? env.BIRT_WHISPER : null;
  const folders = [
    own,
    ...(env.PATH || env.Path || '').split(path.delimiter),
    // An app started outside a terminal does not have them in its PATH
    ...(platform === 'win32' ? [] : [path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin']),
  ];
  const name = platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  for (const folder of folders) {
    if (folder && path.isAbsolute(folder) && isFile(path.join(folder, name))) return path.join(folder, name);
  }
  return null;
}

/** Seconds of sound. Only what the page makes: PCM, 16 bits, one channel, 16 kHz. */
export function soundLength(wav) {
  const ok = wav.length > 44 && wav.length <= MAX_SOUND && wav.toString('latin1', 0, 4) === 'RIFF' && wav.toString('latin1', 8, 16) === 'WAVEfmt '
    && wav.readUInt16LE(20) === 1 && wav.readUInt16LE(22) === 1 && wav.readUInt32LE(24) === RATE && wav.readUInt16LE(34) === 16;
  if (!ok) throw new VoiceError('sound');
  return (wav.length - 44) / 2 / RATE;
}

/** What Whisper writes for a noise, or invents for a silence: the credits of the films it learnt from */
const NOISE = /[[(*♪][^\])*♪]{0,60}[\])*♪]/g;
const INVENTED = /^(sous-titr\w+ .{0,60}|.{0,40}amara\.org.{0,20}|merci d'avoir regardé.{0,40}|thanks for watching.{0,10}|you)[.!]*$/i;
export function cleanText(text) {
  const clean = text.replace(NOISE, ' ').replace(/\s+/g, ' ').trim();
  return INVENTED.test(clean) || !/[\p{L}\p{N}]/u.test(clean) ? '' : clean;
}

export function createVoice(folder, { source = process.env.BIRT_VOICE_SOURCE, models = MODELS, engine = () => findEngine(path.join(folder, 'engine')) } = {}) {
  const loading = new Map(); // model -> { done, stop }
  const failed = new Map(); // model -> code
  let writing = false;
  const modelOf = (id) => {
    if (typeof id !== 'string' || !Object.hasOwn(models, id)) throw new VoiceError('model');
    return models[id];
  };
  const pathOf = ({ file }) => path.join(folder, 'models', file);
  const isHere = (part) => statSync(pathOf(part), { throwIfNoEntry: false })?.size === part.size;
  const isReady = (id) => modelOf(id).files.every(isHere);
  const sizeOf = (files) => files.reduce((sum, { size }) => sum + size, 0);

  function state() {
    const whisper = Boolean(engine());
    return {
      whisper,
      engineFolder: path.join(folder, 'engine'),
      models: Object.entries(models).map(([id, model]) => ({
        id,
        page: model.page,
        size: sizeOf(model.files),
        state: loading.has(id) ? 'loading' : isReady(id) ? 'ready' : 'absent',
        needsWhisper: model.engine === 'whisper' && !whisper,
        ...(loading.has(id) && { done: loading.get(id).done }),
        ...(failed.has(id) && { problem: failed.get(id) }),
      })),
    };
  }

  /** Answers at once: the page follows it with `state`. The promise is for the tests. */
  function download(id) {
    const model = modelOf(id);
    if (loading.has(id) || isReady(id)) return Promise.resolve();
    const abort = new AbortController();
    const here = model.files.filter(isHere);
    const job = { done: sizeOf(here), stop: () => abort.abort(new VoiceError('stopped')) };
    loading.set(id, job);
    failed.delete(id);
    return (async () => {
      for (const part of model.files) if (!here.includes(part)) await fetchFile(part, job, abort);
    })()
      .catch((err) => {
        const code = abort.signal.reason?.code ?? err.code;
        if (code !== 'stopped') failed.set(id, ['checksum', 'disk', 'stalled'].includes(code) ? code : 'network');
      })
      .finally(() => loading.delete(id));
  }

  async function fetchFile(wanted, job, abort) {
    const file = pathOf(wanted);
    let got = 0;
    const part = `${file}.${process.pid}.part`;
    let out;
    let timer;
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(new VoiceError('stalled')), STALLED_MS);
    };
    try {
      alive();
      // Nothing about the user or the app goes with this request
      const res = await fetch(`${source ?? wanted.from}/${wanted.file}`, { signal: abort.signal });
      if (!res.ok || !res.body) throw new VoiceError('network');
      const hash = createHash('sha256');
      const disk = (work) => {
        try {
          return work();
        } catch (err) {
          throw new VoiceError('disk', 500, err.message);
        }
      };
      disk(() => mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }));
      out = disk(() => openSync(part, 'w', 0o600));
      for await (const chunk of res.body) {
        alive();
        got += chunk.length;
        job.done += chunk.length;
        if (got > wanted.size) throw new VoiceError('checksum');
        hash.update(chunk);
        disk(() => { for (let at = 0; at < chunk.length;) at += writeSync(out, chunk, at); });
      }
      if (got !== wanted.size || hash.digest('hex') !== wanted.sha256) throw new VoiceError('checksum');
      abort.signal.throwIfAborted();
      closeSync(out);
      out = undefined;
      disk(() => renameSync(part, file));
    } finally {
      clearTimeout(timer);
      if (out !== undefined) closeSync(out);
      rmSync(part, { force: true });
    }
  }

  const stop = (id) => {
    modelOf(id);
    loading.get(id)?.stop();
  };
  function remove(id) {
    stop(id);
    failed.delete(id);
    for (const part of models[id].files) rmSync(pathOf(part), { force: true });
  }

  /** The text of a sound */
  async function write(wav, { model, lang, signal }) {
    if (!LANGUAGES.includes(lang)) throw new VoiceError('language');
    soundLength(wav);
    const { engine: reader, files } = modelOf(model);
    const bin = reader === 'whisper' && engine();
    if (reader === 'whisper' && !bin) throw new VoiceError('engine', 409);
    if (!isReady(model)) throw new VoiceError('model', 409);
    if (writing) throw new VoiceError('busy', 409);
    writing = true;
    try {
      return cleanText(await (bin ? withWhisper(bin, pathOf(files[0]), wav, lang, signal) : withTiny(files.map(pathOf), wav, lang, signal)));
    } finally {
      writing = false;
    }
  }

  return { state, download, stop, remove, write };
}

/** In its own thread: BIRT Studio goes on answering, and a dictation can be stopped. The sound never touches the disk. */
function withTiny([fr, en, detector], wav, lang, signal) {
  return new Promise((resolve, reject) => {
    const sound = Uint8Array.from(wav.subarray(44, 44 + ((wav.length - 44) & ~1))).buffer;
    const worker = new Worker(new URL('./tinyasr/worker.mjs', import.meta.url), { workerData: { sound, lang, packs: { fr, en }, detector, words: WORDS }, transferList: [sound], env: {} });
    const end = (settle, value) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      settle(value);
      void worker.terminate();
    };
    const stop = () => end(reject, new VoiceError('stopped', 500));
    const timer = setTimeout(() => end(reject, new VoiceError('failed', 500, 'timeout')), WRITING_MS);
    signal?.addEventListener('abort', stop);
    worker.on('message', (text) => end(resolve, text));
    worker.on('error', (err) => end(reject, new VoiceError('failed', 500, err.message)));
    worker.on('exit', (code) => end(reject, new VoiceError('failed', 500, `tinyasr: ${code}`)));
    if (signal?.aborted) stop();
  });
}

/** The sound is in a private file for that time only */
async function withWhisper(bin, model, wav, lang, signal) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-studio-voice-')); // Readable by the user only
  try {
    const file = path.join(dir, 'voice.wav');
    writeFileSync(file, wav, { mode: 0o600 });
    const threads = Math.max(1, Math.min(8, Math.floor(os.availableParallelism() / 2)));
    return await runEngine(bin, ['-m', model, '-f', file, '-l', lang, '-t', String(threads), '-nt', '-np', '-sns'], signal);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runEngine(bin, args, signal) {
  return new Promise((resolve, reject) => {
    const env = Object.fromEntries(['PATH', 'Path', 'HOME', 'USERPROFILE', 'SystemRoot', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LD_LIBRARY_PATH'].flatMap((k) => (process.env[k] === undefined ? [] : [[k, process.env[k]]])));
    const child = spawn(bin, args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { out += text; });
    child.stderr.setEncoding('utf8').on('data', (text) => { err = (err + text).slice(-2000); });
    const kill = () => child.kill('SIGKILL');
    const timer = setTimeout(kill, WRITING_MS);
    signal?.addEventListener('abort', kill);
    if (signal?.aborted) kill();
    const end = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', kill);
    };
    child.on('error', (e) => { end(); reject(new VoiceError('failed', 500, e.message)); });
    child.on('close', (code) => {
      end();
      if (code === 0) resolve(out);
      else reject(new VoiceError(signal?.aborted ? 'stopped' : 'failed', 500, err.trim().split('\n').at(-1) || `whisper-cli: ${code}`));
    });
  });
}

/** The routes of /api/voice. `readBody(req, max)`, `sendJson(res, status, body)`: those of the bridge. */
export async function handleVoice(voice, { req, res, url, readBody, sendJson }) {
  const what = url.pathname.slice('/api/voice'.length);
  try {
    if (req.method === 'GET' && what === '') return sendJson(res, 200, { ok: true, ...voice.state() });
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    if (what === '/text') {
      const gone = new AbortController();
      res.on('close', () => { if (!res.writableFinished) gone.abort(); });
      const wav = await readBody(req, MAX_SOUND);
      const text = await voice.write(wav, { model: url.searchParams.get('model'), lang: url.searchParams.get('lang'), signal: gone.signal });
      return sendJson(res, 200, { ok: true, text });
    }
    const { model } = JSON.parse((await readBody(req, 1000)).toString('utf8') || '{}');
    if (what === '/download') void voice.download(model);
    else if (what === '/stop') voice.stop(model);
    else if (what === '/remove') voice.remove(model);
    else return sendJson(res, 404, { ok: false, error: 'Unknown action' });
    return sendJson(res, 200, { ok: true, ...voice.state() });
  } catch (err) {
    if (!res.destroyed) return sendJson(res, err.status || 400, { ok: false, code: err.code, error: err.message });
  }
}
