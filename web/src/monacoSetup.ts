import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import scriptWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

// Bundle Monaco locally so XML/JS/SQL loads 100% offline with zero CDN dependency
(self as unknown as { MonacoEnvironment?: { getWorker: (id: string, label: string) => Worker } }).MonacoEnvironment = {
  getWorker(_id, label) {
    // JavaScript autocomplete runs in its own worker
    return label === 'javascript' || label === 'typescript' ? new scriptWorker() : new editorWorker();
  },
};

const { typescript } = monaco.languages;
// Reports run in BIRT, not in a browser: do not offer window or document
typescript.javascriptDefaults.setCompilerOptions({
  ...typescript.javascriptDefaults.getCompilerOptions(),
  target: typescript.ScriptTarget.ES2015,
  lib: ['es2015'],
});
// Only real syntax errors. BIRT wraps each script in a function, so a top-level return is valid.
typescript.javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, diagnosticCodesToIgnore: [1108] });

loader.config({ monaco });
