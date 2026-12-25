import { useEffect, useRef, useState } from 'react';
import type { editor as Monaco } from 'monaco-editor';
import type { Messages } from '../i18n';
import { FindBar } from './ui/find-bar';

const WORD_SEPARATORS = '`~!@#$%^&*()-=+[{]}\\|;:\'",.<>/?';
/** Past this many, the count says "and more" */
const LIMIT = 5000;

/** Find and replace in the code editor, in the same bar as the search of the PDF. */
export function CodeFind({ editor, replacing, onReplacing, onClose, t }: {
  editor: Monaco.IStandaloneCodeEditor;
  replacing: boolean;
  onReplacing: (open: boolean) => void;
  onClose: () => void;
  t: Messages;
}) {
  // Starts from the selected text, when it is on one line
  const [query, setQuery] = useState(() => {
    const at = editor.getSelection();
    return at && !at.isEmpty() && at.startLineNumber === at.endLineNumber ? (editor.getModel()?.getValueInRange(at) ?? '') : '';
  });
  const [text, setText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [word, setWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const [matches, setMatches] = useState<Monaco.FindMatch[]>([]);
  const [index, setIndex] = useState(0);
  const marks = useRef<Monaco.IEditorDecorationsCollection | null>(null);

  const search = (limit = LIMIT) => (query && editor.getModel()?.findMatches(query, false, regex, matchCase, word ? WORD_SEPARATORS : null, false, limit)) || [];

  function show(found: Monaco.FindMatch[], i: number) {
    setIndex(i);
    if (!found[i]) return;
    editor.setSelection(found[i].range);
    editor.revealRangeInCenterIfOutsideViewport(found[i].range);
  }

  /** Reads the text again, and goes to the first match from the cursor */
  function refresh(move: boolean) {
    const found = search();
    setMatches(found);
    const from = editor.getSelection()?.getStartPosition();
    const next = found.findIndex((m) => from && !m.range.getStartPosition().isBefore(from));
    if (move) show(found, Math.max(0, next));
    else setIndex((i) => Math.min(i, Math.max(0, found.length - 1)));
  }

  useEffect(() => refresh(true), [query, matchCase, word, regex, editor]);
  useEffect(() => {
    const listener = editor.onDidChangeModelContent(() => refresh(false));
    return () => listener.dispose();
  });

  useEffect(() => {
    marks.current = editor.createDecorationsCollection();
    return () => marks.current?.clear();
  }, [editor]);
  useEffect(() => {
    marks.current?.set(matches.map((m, i) => ({ range: m.range, options: { inlineClassName: i === index ? 'code-found-current' : 'code-found' } })));
  }, [matches, index]);

  const step = (forward: boolean) => matches.length && show(matches, (index + (forward ? 1 : -1) + matches.length) % matches.length);

  function replacement(found: Monaco.FindMatch) {
    const old = editor.getModel()!.getValueInRange(found.range);
    // With a regular expression, $1 stands for its first group
    return regex ? old.replace(new RegExp(query, matchCase ? 'm' : 'im'), text) : text;
  }
  function replace(list: Monaco.FindMatch[]) {
    if (!list.length) return;
    editor.pushUndoStop();
    editor.executeEdits('find', list.map((m) => ({ range: m.range, text: replacement(m) })));
    editor.pushUndoStop();
  }

  return (
    <FindBar
      t={t}
      label={t.codeFind}
      value={query}
      onValueChange={setQuery}
      status={query ? `${matches.length ? index + 1 : 0}/${matches.length}${matches.length === LIMIT ? '+' : ''}` : ''}
      stepDisabled={!matches.length}
      onStep={step}
      onClose={onClose}
      toggles={[
        { label: t.findCase, glyph: <span aria-hidden className="text-detail">Aa</span>, pressed: matchCase, onToggle: () => setMatchCase((v) => !v) },
        { label: t.findWord, glyph: <span aria-hidden className="text-detail underline">ab</span>, pressed: word, onToggle: () => setWord((v) => !v) },
        { label: t.findRegex, glyph: <span aria-hidden className="font-mono text-detail">.*</span>, pressed: regex, onToggle: () => setRegex((v) => !v) },
      ]}
      replace={{
        open: replacing,
        onOpenChange: onReplacing,
        value: text,
        onValueChange: setText,
        onReplace: () => {
          const current = matches[index];
          if (!current) return;
          replace([current]);
          // The text just written may match too: go on after it
          const found = search();
          setMatches(found);
          show(found, found.length ? index % found.length : 0);
        },
        onReplaceAll: () => replace(search(1_000_000)),
      }}
    />
  );
}
