import { useEffect, type RefObject } from 'react';
import { judgedWords } from '../lib/code-hints';
import { useSetting } from '../lib/settings';
import { subscribeWords, wrongWords } from '../lib/spelling';

const NAME = 'visual-misspelled';

/**
 * Underlines the unknown words of the texts marked `data-spelled`, with the dictionaries of the code panel.
 * The browser paints over the page: no element is added, so that sizes and lines stay those of the BIRT.
 */
export function CanvasSpelling({ page }: { page: RefObject<HTMLElement | null> }) {
  const [on] = useSetting('visualSpelling');
  const [languages] = useSetting('codeSpelling');
  useEffect(() => {
    const root = page.current;
    // An older browser: no underline, nothing else changes
    if (!root || on !== 'on' || languages === 'off' || typeof Highlight === 'undefined' || !CSS.highlights) return;
    let round = 0;
    let timer: number | undefined;
    const update = async () => {
      const now = ++round;
      const words: { node: Text; start: number; end: number; word: string }[] = [];
      for (const el of root.querySelectorAll('[data-spelled]')) {
        const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = texts.nextNode() as Text | null; node; node = texts.nextNode() as Text | null) {
          for (const w of judgedWords(node.data)) words.push({ node, ...w });
        }
      }
      const wrong = await wrongWords(words.map((w) => w.word));
      if (now !== round) return;
      const ranges = words
        .filter((w) => wrong.has(w.word) && w.node.isConnected && w.node.data.slice(w.start, w.end) === w.word)
        .slice(0, 2000)
        .map((w) => new StaticRange({ startContainer: w.node, startOffset: w.start, endContainer: w.node, endOffset: w.end }));
      CSS.highlights.set(NAME, new Highlight(...ranges));
    };
    const soon = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => void update(), 300);
    };
    soon();
    const watch = new MutationObserver(soon);
    watch.observe(root, { childList: true, subtree: true, characterData: true });
    const words = subscribeWords(soon);
    return () => {
      round = -1;
      clearTimeout(timer);
      watch.disconnect();
      words();
      CSS.highlights.delete(NAME);
    };
  }, [page, on, languages]);
  return null;
}
