import { useEffect, useRef } from 'react';
import * as monaco from '../lib/monaco';
import { EDITOR_OPTIONS } from '../monacoSetup';
import type { codeOptions } from '../lib/code-options';

interface Props {
  original: string;
  modified: string;
  language: string;
  theme: string;
  options: ReturnType<typeof codeOptions>;
  /** Folds what is the same, for a long text. The words for it: the editor only has them in English */
  folded?: Record<string, string>;
}

/**
 * The comparisons that are closed, ready for the next one. Never disposed: the other editors would lose their list of
 * suggestions, which Monaco makes with the services of the last editor created.
 */
const idle: { place: HTMLElement; editor: monaco.editor.IStandaloneDiffEditor }[] = [];

function takeEditor() {
  const kept = idle.pop();
  if (kept) return kept;
  const place = document.createElement('div');
  place.style.height = '100%';
  return { place, editor: monaco.editor.createDiffEditor(place, { ...EDITOR_OPTIONS, readOnly: true, renderSideBySide: false }) };
}

/** Read-only comparison of two versions of a text. */
export function CodeDiff({ original, modified, language, theme, options, folded }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const taken = takeEditor();
    const { place, editor } = taken;
    ref.current!.append(place);
    monaco.editor.setTheme(theme);
    editor.updateOptions({ ...options, diffWordWrap: options.wordWrap, hideUnchangedRegions: { enabled: !!folded } });
    const models = { original: monaco.editor.createModel(original, language), modified: monaco.editor.createModel(modified, language) };
    editor.setModel(models);
    editor.layout();
    const words = new MutationObserver(() => {
      for (const el of place.querySelectorAll<HTMLElement>('.diff-hidden-lines span, .diff-hidden-lines [title]')) {
        const count = /^(\d+) hidden lines$/.exec(el.textContent ?? '')?.[1];
        if (count && !el.childElementCount) el.textContent = folded!.lines.replace('{n}', count);
        const said = folded![el.title];
        if (said && said !== el.title) el.title = said;
      }
    });
    if (folded) words.observe(place, { childList: true, subtree: true });
    return () => {
      words.disconnect();
      editor.setModel(null);
      models.original.dispose();
      models.modified.dispose();
      place.remove();
      idle.push(taken);
    };
  }, [original, modified, language, theme, options, folded]);

  return <div ref={ref} className="flex-1 min-h-0" />;
}
