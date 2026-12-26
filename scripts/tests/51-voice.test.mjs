// Dictation: the sound stays on this computer, a model is checked before it is used. The program and the models are false ones.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import { MAX_SOUND, MODELS, SOURCE, cleanText, createVoice, findEngine, soundLength } from '../../server/voice.mjs';
import { clock, insertText, loudness, MAX_SECONDS, readyModel, spokenLanguage, wavOf } from '../../web/src/lib/voice.ts';
import { VOICE_TEXT } from '../../web/src/lib/voice-text.ts';

const second = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 10) * 0.3);
const wav = Buffer.from(wavOf(second));
const refused = (code) => (err) => err.code === code;

describe('The sound and the text', () => {
  test('the page makes the sound that the server accepts, and nothing else passes', () => {
    assert.equal(soundLength(wav), 1);
    assert.ok(44 + MAX_SECONDS * 32000 < MAX_SOUND);
    const stereo = Buffer.from(wav);
    stereo.writeUInt16LE(2, 22);
    for (const bad of [Buffer.alloc(0), Buffer.from('RIFF'), stereo, Buffer.from('#!/bin/sh'.repeat(20)), Buffer.alloc(MAX_SOUND + 1)]) assert.throws(() => soundLength(bad), refused('sound'));
  });

  test('a silence is not a message', () => {
    assert.ok(loudness(second) > 0.2);
    assert.ok(loudness(new Float32Array(16000)) === 0);
    for (const text of ['', ' [BLANK_AUDIO]', '(musique)', '*soupir*', "Sous-titres réalisés par la communauté d'Amara.org", 'Sous-titrage ST\' 501', 'Thanks for watching!', '...']) assert.equal(cleanText(text), '', text);
    assert.equal(cleanText('\n Ajoute une colonne\n total.\n'), 'Ajoute une colonne total.');
    assert.equal(cleanText('Thank you, change the title'), 'Thank you, change the title');
  });

  test('the words go where the caret is, with their spaces', () => {
    assert.deepEqual(insertText('', 0, 0, 'Bonjour'), { value: 'Bonjour', caret: 7 });
    assert.deepEqual(insertText('Mets le titre', 13, 13, 'en gras'), { value: 'Mets le titre en gras', caret: 21 });
    assert.deepEqual(insertText('Mets  en gras', 5, 5, 'le titre'), { value: 'Mets le titre en gras', caret: 13 });
    assert.deepEqual(insertText('a OLD.', 2, 5, 'new'), { value: 'a new.', caret: 5 });
    assert.equal(clock(65), '1:05');
  });

  test('the language and the model', () => {
    assert.equal(spokenLanguage('app', 'fr'), 'fr');
    assert.equal(spokenLanguage('en', 'fr'), 'en');
    const models = [{ id: 'base', state: 'ready' }, { id: 'small', state: 'loading' }, { id: 'turbo', state: 'absent' }];
    assert.equal(readyModel(models, 'small'), 'base');
    assert.equal(readyModel(models.slice(1), 'small'), null);
  });

  test('both languages say the same things, and the speech recognition of the browser is never used', () => {
    const keys = (x) => (x && typeof x === 'object' ? Object.entries(x).map(([k, v]) => [k, keys(v)]) : 0);
    assert.deepEqual(keys(VOICE_TEXT.fr), keys(VOICE_TEXT.en));
    assert.ok(!/\u2014|rapport/i.test(JSON.stringify(VOICE_TEXT)));
    for (const file of ['lib/voice.ts', 'components/Voice.tsx', 'components/AiChatPanel.tsx']) {
      assert.ok(!/SpeechRecognition/.test(readFileSync(new URL(`../../web/src/${file}`, import.meta.url), 'utf8')));
    }
  });
});

const model = Buffer.from('a very small model'.repeat(100));
const models = { base: { file: 'base.bin', size: model.length, sha256: createHash('sha256').update(model).digest('hex') } };
/** Stands for whisper-cli: says what it was asked, then the test text */
const FAKE = `#!/bin/sh
[ -n "$ANTHROPIC_API_KEY" ] && echo "LEAK"
for a in "$@"; do case "$p" in -f) f="$a";; esac; p="$a"; done
echo "$@" > "$(dirname "$0")/asked"
ls -l "$f" >> "$(dirname "$0")/asked"
[ -f "$(dirname "$0")/slow" ] && exec sleep 30
[ -f "$(dirname "$0")/broken" ] && echo "out of memory" >&2 && exit 3
echo " Ajoute une colonne."
`;

describe('The models and the program', () => {
  let dir;
  let server;
  let source;
  let answer = (res) => res.end(model);
  const asked = [];
  before(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'birt-voice-'));
    writeFileSync(path.join(dir, 'whisper-cli'), FAKE, { mode: 0o755 });
    server = http.createServer((req, res) => { asked.push({ url: req.url, headers: req.headers }); answer(res); });
    await new Promise((resolve) => server.listen(4319, '127.0.0.1', resolve));
    source = 'http://127.0.0.1:4319';
  });
  after(() => {
    server.close();
    server.closeAllConnections();
    rmSync(dir, { recursive: true, force: true });
  });
  const make = (name, more = {}) => createVoice(path.join(dir, name), { source, models, engine: () => path.join(dir, 'whisper-cli'), ...more });

  test('every model has a fixed address, a size and a checksum', () => {
    assert.match(SOURCE, /^https:\/\/huggingface\.co\/ggerganov\/whisper\.cpp\/resolve\/[0-9a-f]{40}$/);
    assert.deepEqual(Object.keys(MODELS), ['base', 'small', 'turbo']);
    for (const m of Object.values(MODELS)) assert.ok(m.size > 1e7 && /^[0-9a-f]{64}$/.test(m.sha256) && /^ggml-[\w.-]+\.bin$/.test(m.file));
  });

  test('nothing is downloaded before the user asks, and the request says nothing of the user', async () => {
    const voice = make('one');
    assert.deepEqual(voice.state().models.map((m) => m.state), ['absent']);
    assert.equal(asked.length, 0);
    await voice.download('base');
    assert.equal(voice.state().models[0].state, 'ready');
    assert.equal(asked.length, 1);
    assert.equal(asked[0].url, '/base.bin');
    assert.ok(!/birt|referer|cookie/i.test(JSON.stringify(asked[0].headers)));
    assert.equal(statSync(path.join(dir, 'one', 'models', 'base.bin')).mode & 0o777, 0o600);
    voice.remove('base');
    assert.equal(voice.state().models[0].state, 'absent');
  });

  test('a file that is not the expected one is deleted', async () => {
    const wrong = Buffer.from(model);
    wrong[5] ^= 1;
    const cases = [[(res) => res.end(wrong), 'checksum'], [(res) => res.end(Buffer.concat([model, model])), 'checksum'], [(res) => res.end(model.subarray(0, 50)), 'checksum'], [(res) => { res.statusCode = 404; res.end('no'); }, 'network'], [(res) => res.destroy(), 'network']];
    for (const [i, [say, problem]] of cases.entries()) {
      answer = say;
      const voice = make(`bad${i}`);
      await voice.download('base');
      assert.deepEqual([voice.state().models[0].state, voice.state().models[0].problem], ['absent', problem], String(i));
      const at = path.join(dir, `bad${i}`, 'models');
      assert.deepEqual(existsSync(at) ? readdirSync(at) : [], []);
    }
    answer = (res) => res.end(model);
  });

  test('a download can be stopped, and shows how far it is', async () => {
    answer = (res) => { res.write(model.subarray(0, 100)); };
    const voice = make('stopped');
    const job = voice.download('base');
    while (!voice.state().models[0].done) await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual([voice.state().models[0].state, voice.state().models[0].done], ['loading', 100]);
    voice.stop('base');
    await job;
    assert.deepEqual([voice.state().models[0].state, voice.state().models[0].problem], ['absent', undefined]);
    assert.deepEqual(readdirSync(path.join(dir, 'stopped', 'models')), []);
    answer = (res) => res.end(model);
  });

  test('the sound is written down by the local program, then deleted', async () => {
    const voice = make('text');
    await assert.rejects(voice.write(wav, { model: 'base', lang: 'fr' }), refused('model'));
    await voice.download('base');
    process.env.ANTHROPIC_API_KEY = 'x';
    assert.equal(await voice.write(wav, { model: 'base', lang: 'fr' }), 'Ajoute une colonne.');
    delete process.env.ANTHROPIC_API_KEY;
    const said = readFileSync(path.join(dir, 'asked'), 'utf8');
    assert.match(said, /-l fr .*-nt -np/);
    assert.match(said, /^-rw-------/m);
    const file = /-f (\S+)/.exec(said)[1];
    assert.ok(!existsSync(path.dirname(file)), 'the sound is gone');
    for (const lang of ['de', '--help', undefined]) await assert.rejects(voice.write(wav, { model: 'base', lang }), refused('language'));
    for (const bad of ['../../x', '__proto__', undefined]) await assert.rejects(voice.write(wav, { model: bad, lang: 'fr' }), refused('model'));
    await assert.rejects(make('text', { engine: () => null }).write(wav, { model: 'base', lang: 'fr' }), refused('engine'));
  });

  test('one at a time, stopped when the page leaves, and free again after a failure', async () => {
    const voice = make('text');
    writeFileSync(path.join(dir, 'slow'), '');
    const gone = new AbortController();
    const long = voice.write(wav, { model: 'base', lang: 'fr', signal: gone.signal });
    await assert.rejects(voice.write(wav, { model: 'base', lang: 'fr' }), refused('busy'));
    gone.abort();
    await assert.rejects(long, refused('stopped'));
    rmSync(path.join(dir, 'slow'));
    writeFileSync(path.join(dir, 'broken'), '');
    await assert.rejects(voice.write(wav, { model: 'base', lang: 'fr' }), (e) => e.code === 'failed' && /out of memory/.test(e.message));
    rmSync(path.join(dir, 'broken'));
    assert.equal(await voice.write(wav, { model: 'base', lang: 'en' }), 'Ajoute une colonne.');
  });

  test('the program is found on each system', () => {
    const own = path.join(dir, 'own');
    mkdirSync(own);
    writeFileSync(path.join(own, 'whisper-cli.exe'), '');
    assert.equal(findEngine(own, { Path: '' }, 'win32'), path.join(own, 'whisper-cli.exe'));
    assert.equal(findEngine(path.join(dir, 'none'), { PATH: dir }, 'linux'), path.join(dir, 'whisper-cli'));
    assert.equal(findEngine(own, { PATH: dir, BIRT_WHISPER: '/none' }, 'linux'), null);
  });
});

describe('Through BIRT Studio', () => {
  let stack;
  before(async () => { stack = await startTestStack({ daemonPort: 4313, bridgePort: 4312, bridgeEnv: { BIRT_WHISPER: '/usr/bin/false', BIRT_VOICE_SOURCE: 'http://127.0.0.1:9' } }); });
  after(() => stack?.stop());

  test('only the page of the user can ask', async () => {
    const res = await stack.bridgeFetch('/api/voice');
    const state = await res.json();
    assert.deepEqual([res.status, state.engine, state.models.length], [200, true, 3]);
    assert.equal((await fetch(`${stack.bridgeUrl}/api/voice`)).status, 401);
    assert.equal((await stack.bridgeFetch('/api/voice/download', { method: 'POST', json: { model: 'base' }, headers: { Origin: 'https://evil.example' } })).status, 403);
  });
  test('clear codes for the page', async () => {
    const post = async (at, body) => {
      const res = await fetch(`${stack.bridgeUrl}${at}`, { method: 'POST', headers: stack.bridgeAuth(), body });
      return [res.status, (await res.json()).code];
    };
    assert.deepEqual(await post('/api/voice/text?model=base&lang=fr', wav), [409, 'model']);
    assert.deepEqual(await post('/api/voice/text?model=base&lang=fr', 'hello'), [400, 'sound']);
    assert.deepEqual(await post('/api/voice/text?model=base&lang=fr', Buffer.alloc(MAX_SOUND + 10)), [413, 'size']);
    assert.deepEqual(await post('/api/voice/remove', '{"model":"../x"}'), [400, 'model']);
    const { items } = await (await stack.bridgeFetch('/api/settings/storage')).json();
    assert.ok(items.some((i) => i.name === 'voice'));
  });
});
