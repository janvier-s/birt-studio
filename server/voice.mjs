// Speech to text for the AI chat, on this computer only: whisper.cpp (https://github.com/ggml-org/whisper.cpp, MIT) reads
// the sound with a Whisper model. The only thing that uses the network is the download of a model, when the user clicks.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** A fixed version of the files: what is downloaded is always what was checked */
const REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1';
export const SOURCE = `https://huggingface.co/ggerganov/whisper.cpp/resolve/${REVISION}`;
/** The page about these files, for the user */
export const SOURCE_PAGE = 'https://huggingface.co/ggerganov/whisper.cpp';
export const MODELS = {
  base: { file: 'ggml-base-q5_1.bin', size: 59707625, sha256: '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898' },
  small: { file: 'ggml-small-q5_1.bin', size: 190085487, sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb' },
  turbo: { file: 'ggml-large-v3-turbo-q5_0.bin', size: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' },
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

export function createVoice(folder, { source = process.env.BIRT_VOICE_SOURCE || SOURCE, models = MODELS, engine = () => findEngine(path.join(folder, 'engine')) } = {}) {
  const loading = new Map(); // model -> { done, stop }
  const failed = new Map(); // model -> code
  let writing = false;
  const modelOf = (id) => {
    if (typeof id !== 'string' || !Object.hasOwn(models, id)) throw new VoiceError('model');
    return models[id];
  };
  const fileOf = (id) => path.join(folder, 'models', modelOf(id).file);
  const isReady = (id) => statSync(fileOf(id), { throwIfNoEntry: false })?.size === models[id].size;

  function state() {
    return {
      engine: Boolean(engine()),
      engineFolder: path.join(folder, 'engine'),
      source: SOURCE_PAGE,
      models: Object.entries(models).map(([id, { size, sha256 }]) => ({
        id, size, sha256,
        state: loading.has(id) ? 'loading' : isReady(id) ? 'ready' : 'absent',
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
    const job = { done: 0, stop: () => abort.abort(new VoiceError('stopped')) };
    loading.set(id, job);
    failed.delete(id);
    return fetchModel(model, fileOf(id), job, abort)
      .catch((err) => {
        const code = abort.signal.reason?.code ?? err.code;
        if (code !== 'stopped') failed.set(id, ['checksum', 'disk', 'stalled'].includes(code) ? code : 'network');
      })
      .finally(() => loading.delete(id));
  }

  async function fetchModel(model, file, job, abort) {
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
      const res = await fetch(`${source}/${model.file}`, { signal: abort.signal });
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
        job.done += chunk.length;
        if (job.done > model.size) throw new VoiceError('checksum');
        hash.update(chunk);
        disk(() => { for (let at = 0; at < chunk.length;) at += writeSync(out, chunk, at); });
      }
      if (job.done !== model.size || hash.digest('hex') !== model.sha256) throw new VoiceError('checksum');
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
    rmSync(fileOf(id), { force: true });
  }

  /** The text of a sound. The sound is in a private file for that time only. */
  async function write(wav, { model, lang, signal }) {
    if (!LANGUAGES.includes(lang)) throw new VoiceError('language');
    soundLength(wav);
    const bin = engine();
    if (!bin) throw new VoiceError('engine', 409);
    if (!isReady(model)) throw new VoiceError('model', 409);
    if (writing) throw new VoiceError('busy', 409);
    writing = true;
    const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-studio-voice-')); // Readable by the user only
    try {
      const file = path.join(dir, 'voice.wav');
      writeFileSync(file, wav, { mode: 0o600 });
      const threads = Math.max(1, Math.min(8, Math.floor(os.availableParallelism() / 2)));
      return cleanText(await runEngine(bin, ['-m', fileOf(model), '-f', file, '-l', lang, '-t', String(threads), '-nt', '-np', '-sns'], signal));
    } finally {
      writing = false;
      rmSync(dir, { recursive: true, force: true });
    }
  }

  return { state, download, stop, remove, write };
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
