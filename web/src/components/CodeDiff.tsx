import { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor';

interface Props {
  original: string;
  modified: string;
  language: string;
  theme: string;
}

/** Read-only comparison of two versions of a script. */
export function CodeDiff({ original, modified, language, theme }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = monaco.editor.createDiffEditor(ref.current!, {
      theme,
      readOnly: true,
      renderSideBySide: false,
      minimap: { enabled: false },
      fontSize: 12,
      automaticLayout: true,
    });
    const models = { original: monaco.editor.createModel(original, language), modified: monaco.editor.createModel(modified, language) };
    editor.setModel(models);
    return () => {
      editor.dispose();
      models.original.dispose();
      models.modified.dispose();
    };
  }, [original, modified, language, theme]);

  return <div ref={ref} className="flex-1 min-h-0" />;
}
