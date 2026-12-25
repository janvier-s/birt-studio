import { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor';
import { EDITOR_OPTIONS } from '../monacoSetup';
import type { codeOptions } from '../lib/code-options';

interface Props {
  original: string;
  modified: string;
  language: string;
  theme: string;
  options: ReturnType<typeof codeOptions>;
}

/** Read-only comparison of two versions of a script. */
export function CodeDiff({ original, modified, language, theme, options }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = monaco.editor.createDiffEditor(ref.current!, {
      ...EDITOR_OPTIONS,
      ...options,
      theme,
      readOnly: true,
      renderSideBySide: false,
      diffWordWrap: options.wordWrap,
    });
    const models = { original: monaco.editor.createModel(original, language), modified: monaco.editor.createModel(modified, language) };
    editor.setModel(models);
    return () => {
      editor.dispose();
      models.original.dispose();
      models.modified.dispose();
    };
  }, [original, modified, language, theme, options]);

  return <div ref={ref} className="flex-1 min-h-0" />;
}
