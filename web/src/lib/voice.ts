// Dictation: the page records the microphone and gives the sound to BIRT Studio on this computer, which writes it down
// (server/voice.mjs). The speech recognition of the browser is not used: Chrome sends the sound to Google.

export type VoiceModelId = 'nano' | 'tiny' | 'turbo';
export interface VoiceModel {
  id: VoiceModelId;
  size: number;
  state: 'absent' | 'loading' | 'ready';
  /** Bytes already here */
  done?: number;
  problem?: string;
  /** It is read by whisper.cpp, which is not installed */
  needsWhisper: boolean;
  /** About its files */
  page: string;
}
export interface VoiceState {
  /** whisper.cpp is installed */
  whisper: boolean;
  /** Where the program can be put when it is not installed */
  engineFolder: string;
  models: VoiceModel[];
}

/** `code`: a key of `problems` in voice-text.ts */
export class VoiceProblem extends Error {
  readonly code: string;
  constructor(code: string, message = code) {
    super(message);
    this.code = code;
  }
}

export const isUsable = (m: Pick<VoiceModel, 'state' | 'needsWhisper'>) => m.state === 'ready' && !m.needsWhisper;
/** The one the user chose, or another that can be used */
export const readyModel = (models: readonly VoiceModel[], chosen: string): VoiceModelId | null =>
  (models.find((m) => m.id === chosen && isUsable(m)) ?? models.find(isUsable))?.id ?? null;

export const spokenLanguage = (setting: 'app' | 'fr' | 'en' | 'auto', app: 'fr' | 'en', model?: string) =>
  setting === 'app' || (model === 'nano' && setting === 'auto') ? app : setting;

const RATE = 16000;
export const MAX_SECONDS = 300;
/** Under this, there was only the noise of the room */
const QUIET = 0.004;

/** The loudest tenth of a second, from 0 to 1 */
export function loudness(samples: Float32Array, rate = RATE): number {
  const step = Math.max(1, Math.floor(rate / 10));
  let most = 0;
  for (let at = 0; at < samples.length; at += step) {
    let sum = 0;
    const end = Math.min(samples.length, at + step);
    for (let i = at; i < end; i++) sum += samples[i] ** 2;
    most = Math.max(most, Math.sqrt(sum / (end - at)));
  }
  return most;
}

/** 16 bits, one channel, 16 kHz: what the models read */
export function wavOf(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 0x7fff, true));
  return bytes;
}

/** The text at the caret, with the spaces it needs. `caret`: where the caret goes next. */
export function insertText(input: string, from: number, to: number, text: string): { value: string; caret: number } {
  const [before, after] = [input.slice(0, from), input.slice(to)];
  const start = before && !/[\s(«"'’[]$/.test(before) ? ' ' : '';
  const end = after && !/^[\s.,;:!?)»\]]/.test(after) ? ' ' : '';
  const value = `${before}${start}${text}${end}${after}`;
  return { value, caret: value.length - after.length };
}

export interface Recording {
  /** Loudness now, from 0 to 1, for the picture */
  level: () => number;
  /** Ends the recording and lets the microphone go. The sound, or a problem when nothing was said. */
  finish: () => Promise<Uint8Array<ArrayBuffer>>;
  cancel: () => void;
}

/** Opens the microphone. The browser asks the user the first time. */
export async function record(onEnd: () => void): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) throw new VoiceProblem('unsupported');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    const name = (e as Error)?.name;
    throw new VoiceProblem(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'noMicrophone' : 'failed', (e as Error)?.message);
  }
  const context = new AudioContext();
  const ear = context.createAnalyser();
  ear.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(ear);
  const wave = new Float32Array(ear.fftSize);
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  recorder.start(1000);
  // Unplugged, or too long: what was said is written
  const timer = setTimeout(onEnd, MAX_SECONDS * 1000);
  stream.getAudioTracks()[0].addEventListener('ended', onEnd);

  const release = () => {
    clearTimeout(timer);
    if (recorder.state !== 'inactive') recorder.stop();
    for (const track of stream.getTracks()) track.stop();
    if (context.state !== 'closed') void context.close();
  };
  return {
    level() {
      ear.getFloatTimeDomainData(wave);
      // Speech is around 0.05 to 0.2: spread over the whole height
      return Math.min(1, Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length) * 6);
    },
    cancel: release,
    async finish() {
      release();
      await stopped;
      const reader = new OfflineAudioContext(1, 1, RATE);
      const sound = await reader.decodeAudioData(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer()).catch(() => null);
      if (!sound || sound.duration < 0.3) throw new VoiceProblem('noSpeech');
      const samples = sound.getChannelData(0).subarray(0, MAX_SECONDS * RATE);
      if (loudness(samples) < QUIET) throw new VoiceProblem('noSpeech');
      return wavOf(samples);
    },
  };
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
