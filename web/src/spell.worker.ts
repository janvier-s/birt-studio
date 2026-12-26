// The spelling checker, away from the page: Hunspell, with the dictionaries that come with the app.
// Its core only: the loader around it fails in a bundle, and needs an old nanoid
import startHunspell from '../node_modules/hunspell-asm/dist/esm/lib/browser/hunspell.js';
import frAff from '../node_modules/dictionary-fr/index.aff?url';
import frDic from '../node_modules/dictionary-fr/index.dic?url';
import enAff from '../node_modules/dictionary-en/index.aff?url';
import enDic from '../node_modules/dictionary-en/index.dic?url';

export type SpellLang = 'fr' | 'en';
export type SpellRequest = { id: number; langs: SpellLang[] } & ({ words: string[] } | { suggest: string });

const FILES = { fr: [frAff, frDic], en: [enAff, enDic] };

interface Hunspell {
  spell: (word: string) => boolean;
  suggest: (word: string) => string[];
}

let core: Promise<any> | null = null;
/** The core has a `then` of its own that never settles an `await`: it travels in a box */
const startCore = () =>
  new Promise<{ core: any }>((done, failed) => {
    const module = startHunspell({ onAbort: (reason: unknown) => failed(new Error(String(reason))) });
    module.then((ready: any) => {
      delete ready.then;
      done({ core: ready });
    });
  }).then((box) => box.core);

const dictionaries: Partial<Record<SpellLang, Promise<Hunspell>>> = {};

async function load(lang: SpellLang): Promise<Hunspell> {
  const [m, aff, dic] = await Promise.all([
    (core ??= startCore()),
    ...FILES[lang].map(async (url) => {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
      return new Uint8Array(await answer.arrayBuffer());
    }),
  ]);
  m.FS.writeFile(`/${lang}.aff`, aff, { encoding: 'binary' });
  m.FS.writeFile(`/${lang}.dic`, dic, { encoding: 'binary' });
  const call = (name: string, count: number, returns: 'number' | null = 'number') => m.cwrap(name, returns, Array(count).fill('number')) as (...values: number[]) => number;
  const withText = <T,>(text: string, use: (pointer: number) => T): T => {
    const pointer = m.allocateUTF8(text.normalize());
    try {
      return use(pointer);
    } finally {
      m._free(pointer);
    }
  };
  const [create, spell, suggest, freeList] = [call('Hunspell_create', 2), call('Hunspell_spell', 2), call('Hunspell_suggest', 3), call('Hunspell_free_list', 3, null)];
  const handle = withText(`/${lang}.aff`, (a) => withText(`/${lang}.dic`, (d) => create(a, d)));
  return {
    spell: (word) => withText(word, (pointer) => !!spell(handle, pointer)),
    suggest: (word) => {
      const list = m._malloc(4);
      const count = withText(word, (pointer) => suggest(handle, list, pointer));
      const first = m.getValue(list, '*');
      const words = Array.from({ length: Math.max(0, count) }, (_, i) => m.UTF8ToString(m.getValue(first + i * 4, '*')) as string);
      freeList(handle, list, count);
      m._free(list);
      return words;
    },
  };
}

/** Five at most. The word merely cut in two comes last: it is seldom what was meant. */
function suggestions(all: Hunspell[], word: string): string[] {
  const words = [...new Set(all.flatMap((d) => d.suggest(word).slice(0, 5)))];
  const cut = (w: string) => w.replace(/[\s-]/g, '') === word;
  const whole = words.filter((w) => !cut(w));
  return (whole.length ? whole : words).slice(0, 5);
}

self.onmessage = async ({ data }: MessageEvent<SpellRequest>) => {
  try {
    const all = await Promise.all(data.langs.map((lang) => (dictionaries[lang] ??= load(lang))));
    const right = (word: string) => all.some((d) => d.spell(word));
    const result = 'words' in data
      ? data.words.filter((word) => !right(word) && !(word.includes('-') && word.split('-').every((part) => part.length < 3 || right(part))))
      : suggestions(all, data.suggest);
    self.postMessage({ id: data.id, result });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
