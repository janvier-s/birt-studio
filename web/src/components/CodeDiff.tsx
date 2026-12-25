import { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor';
import { EDITOR_OPTIONS } from '../monacoSetup';

interface Props {
  original: string;
  modified: string;
  language: string;
  theme: string;
  wrap: boolean;
}

/** Read-only comparison of two versions of a script. */
export function CodeDiff({ original, modified, language, theme, wrap }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = monaco.editor.createDiffEditor(ref.current!, {
      ...EDITOR_OPTIONS,
      theme,
      readOnly: true,
      renderSideBySide: false,
      wordWrap: wrap ? 'on' : 'off',
      diffWordWrap: wrap ? 'on' : 'off',
    });
    const models = { original: monaco.editor.createModel(original, language), modified: monaco.editor.createModel(modified, language) };
    editor.setModel(models);
    return () => {
      editor.dispose();
      models.original.dispose();
      models.modified.dispose();
    };
  }, [original, modified, language, theme, wrap]);

  return <div ref={ref} className="flex-1 min-h-0" />;
}
