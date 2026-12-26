// Asks the spelling worker, remembers its answers, and keeps the words that the user added.
import SpellWorker from '../spell.worker?worker';
import type { SpellLang, SpellRequest } from '../spell.worker';
import { getSetting } from './settings';

const KEY = 'birt-studio-dictionary';
const listeners = new Set<() => void>();
export const subscribeWords = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

function readWords(): Set<string> {
  try {
    const words = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(words) ? words.filter((w) => typeof w === 'string') : []);
  } catch {
    return new Set();
  }
}
/** Also right with a capital, at the start of a sentence */
const ownForms = (word: string) => [word, word[0].toLowerCase() + word.slice(1)];
export const isOwnWord = (word: string, own = readWords()) => ownForms(word).some((w) => own.has(w));

function changeWords(change: (words: Set<string>) => void) {
  const words = readWords();
  change(words);
  try {
    localStorage.setItem(KEY, JSON.stringify([...words]));
  } catch {
    // No storage: the word stays underlined
  }
  listeners.forEach((listener) => listener());
}
export const addWord = (word: string) => changeWords((words) => words.add(word));
export const removeWord = (word: string) => changeWords((words) => ownForms(word).forEach((w) => words.delete(w)));

const LANGS: Record<string, SpellLang[]> = { off: [], fr: ['fr'], en: ['en'], both: ['fr', 'en'] };
export const spellLangs = () => LANGS[getSetting('codeSpelling')] ?? [];

let worker: Worker | null = null;
let lastId = 0;
const waiting = new Map<number, (result: string[] | null) => void>();
type Question = { words: string[] } | { suggest: string };
/** null: the dictionary did not load */
function ask(langs: SpellLang[], question: Question): Promise<string[] | null> {
  if (!worker) {
    worker = new SpellWorker();
    worker.onmessage = ({ data }) => {
      waiting.get(data.id)?.(data.result ?? null);
      waiting.delete(data.id);
    };
    worker.onerror = () => {
      waiting.forEach((done) => done(null));
      waiting.clear();
    };
  }
  return new Promise((done) => {
    const id = ++lastId;
    waiting.set(id, done);
    worker!.postMessage({ id, langs, ...question } satisfies SpellRequest);
  });
}

const known = new Map<string, boolean>();
/** Those of the words that no chosen dictionary has, without the user's own */
export async function wrongWords(words: string[]): Promise<Set<string>> {
  const langs = spellLangs();
  if (!langs.length) return new Set();
  const key = (word: string) => `${langs.join()} ${word}`;
  const all = [...new Set(words)];
  const fresh = all.filter((word) => !known.has(key(word)));
  if (fresh.length) {
    const wrong = await ask(langs, { words: fresh });
    if (!wrong) return new Set();
    const set = new Set(wrong);
    for (const word of fresh) known.set(key(word), !set.has(word));
  }
  const own = readWords();
  return new Set(all.filter((word) => !known.get(key(word)) && !isOwnWord(word, own)));
}

export const suggestionsFor = async (word: string) => (await ask(spellLangs(), { suggest: word })) ?? [];
