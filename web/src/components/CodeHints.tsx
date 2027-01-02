import { useEffect, useRef, useState } from 'react';
import * as monaco from '../lib/monaco';
import type { CodeHintText } from '../lib/code-hint-text';
import { fill } from '../lib/code-hint-text';
import { endLabels, NOT_IN_BIRT, wordsIn } from '../lib/code-hints';
import { unknownNamesInScript, unknownNamesInXml } from '../lib/script-names';
import { addWord, isOwnWord, removeWord, spellLangs, subscribeWords, suggestionsFor, wrongWords } from '../lib/spelling';
import { useSetting } from '../lib/settings';

export interface CodeProblem {
  line: number;
  message: string;
}

interface Props {
  editor: monaco.editor.IStandaloneCodeEditor;
  /** The mistake that the panel found in the text on screen */
  problem: CodeProblem | null;
  /** The BIRT, whose other scripts may define a name used in the script on screen */
  xml: string;
  t: CodeHintText;
}

/** A word that BIRT refuses in a script, outside of texts and comments */
function refusedWord(model: monaco.editor.ITextModel, t: CodeHintText): CodeProblem | null {
  const text = model.getValue();
  if (![...NOT_IN_BIRT].some((word) => text.includes(word))) return null;
  const lines = model.getLinesContent();
  for (const [i, tokens] of monaco.editor.tokenize(text, 'javascript').entries()) {
    for (const [n, token] of tokens.entries()) {
      const word = lines[i].slice(token.offset, tokens[n + 1]?.offset).trim();
      // `row.class` is a name
      if (token.type.startsWith('keyword') && NOT_IN_BIRT.has(word) && !lines[i].slice(0, token.offset).trimEnd().endsWith('.')) return { line: i + 1, message: fill(t.notInBirt, { word }) };
    }
  }
  return null;
}

/** The notes beside the code: the mistake at the end of its line, names after closing tags, and words to correct */
export function CodeHints({ editor, problem, xml, t }: Props) {
  const [lens] = useSetting('codeErrorLens');
  const [ends] = useSetting('codeEndLabels');
  const [spelling] = useSetting('codeSpelling');
  const [refused, setRefused] = useState<CodeProblem | null>(null);
  const shown = problem ?? refused;

  useEffect(() => {
    const marks = editor.createDecorationsCollection();
    const spelled = editor.createDecorationsCollection();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let round = 0;
    const update = async () => {
      const model = editor.getModel();
      if (!model || model.isDisposed()) return;
      const now = ++round;
      if (model.getLanguageId() !== 'xml') {
        setRefused(model.getLanguageId() === 'javascript' ? refusedWord(model, t) : null);
        return;
      }
      const text = model.getValue();
      const version = model.getVersionId();
      marks.set(
        (ends === 'on' ? endLabels(text) : []).map(({ offset, label }) => ({
          range: monaco.Range.fromPositions(model.getPositionAt(offset)),
          options: { showIfCollapsed: true, after: { content: `\u00a0\u00a0${label.slice(0, 60)}`, inlineClassName: 'code-end-label', cursorStops: monaco.editor.InjectedTextCursorStops.None } },
        })),
      );
      if (spelling === 'off') return;
      const words = wordsIn(text);
      const wrong = await wrongWords(words.map((w) => w.word));
      if (now !== round || model.isDisposed() || model.getVersionId() !== version) return;
      spelled.set(
        words
          .filter((w) => wrong.has(w.word))
          .slice(0, 2000)
          .map((w) => ({ range: monaco.Range.fromPositions(model.getPositionAt(w.start), model.getPositionAt(w.end)), options: { inlineClassName: 'code-misspelled', stickiness: 1 } })),
      );
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void update(), 300);
    };
    void update();
    const listeners = [editor.onDidChangeModelContent(soon), editor.onDidChangeModel(soon)];
    const words = subscribeWords(() => void update());
    return () => {
      round = -1;
      clearTimeout(timer);
      listeners.forEach((l) => l.dispose());
      words();
      marks.clear();
      spelled.clear();
    };
  }, [editor, ends, spelling, t]);

  const xmlRef = useRef(xml);
  xmlRef.current = xml;
  useEffect(() => {
    if (lens !== 'on') return;
    const marks = editor.createDecorationsCollection();
    const update = () => {
      const model = editor.getModel();
      if (!model || model.isDisposed() || !['xml', 'javascript'].includes(model.getLanguageId())) return marks.clear();
      const text = model.getValue();
      const found = model.getLanguageId() === 'xml' ? unknownNamesInXml(text) : unknownNamesInScript(text, xmlRef.current);
      const lines = new Map<number, string[]>();
      const ranges = found.slice(0, 200).map(({ name, start, end }) => {
        const range = monaco.Range.fromPositions(model.getPositionAt(start), model.getPositionAt(end));
        lines.set(range.startLineNumber, [...(lines.get(range.startLineNumber) ?? []), name]);
        return { range, options: { inlineClassName: 'code-unknown', stickiness: 1 } };
      });
      marks.set([
        ...ranges,
        ...[...lines].map(([line, names]) => {
          const end = model.getLineMaxColumn(line);
          const note = fill(names.length > 1 ? t.unknownNames : t.unknownName, { names: names.join(', ') });
          return {
            range: new monaco.Range(line, end, line, end),
            options: { showIfCollapsed: true, after: { content: `\u00a0\u00a0\u00a0${note}`, inlineClassName: 'code-unknown-text', cursorStops: monaco.editor.InjectedTextCursorStops.None } },
          };
        }),
      ]);
    };
    // A name being typed is unknown until its last letter
    let timer = setTimeout(update, 300);
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(update, 1000);
    };
    const listeners = [editor.onDidChangeModelContent(soon), editor.onDidChangeModel(soon)];
    return () => {
      clearTimeout(timer);
      listeners.forEach((l) => l.dispose());
      marks.clear();
    };
  }, [editor, lens, t]);

  // Half a word is always a mistake: the note waits until the typing stops
  const line = shown?.line;
  const message = shown?.message;
  useEffect(() => {
    if (lens !== 'on' || !line || !message) return;
    const marks = editor.createDecorationsCollection();
    const timer = setTimeout(() => {
      const model = editor.getModel();
      if (!model || line > model.getLineCount()) return;
      const end = model.getLineMaxColumn(line);
      marks.set([
        { range: new monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: 'code-error-line' } },
        {
          range: new monaco.Range(line, end, line, end),
          options: { showIfCollapsed: true, after: { content: `\u00a0\u00a0\u00a0${message}`, inlineClassName: 'code-error-text', cursorStops: monaco.editor.InjectedTextCursorStops.None } },
        },
      ]);
    }, 600);
    return () => {
      clearTimeout(timer);
      marks.clear();
    };
  }, [editor, lens, line, message]);

  return null;
}

export interface SpellingMenu {
  word: string;
  own: boolean;
  /** null: not there yet */
  suggestions: string[] | null;
  replace: (by: string) => void;
  toggle: () => void;
}

/** For the right-click menu: the word at the cursor when it is underlined, or added by the user */
export function useSpellingMenu(editor: monaco.editor.IStandaloneCodeEditor, open: boolean): SpellingMenu | null {
  const [menu, setMenu] = useState<SpellingMenu | null>(null);
  const round = useRef(0);
  useEffect(() => {
    const now = ++round.current;
    setMenu(null);
    const model = editor.getModel();
    const at = editor.getPosition();
    if (!open || !model || !at || model.getLanguageId() !== 'xml' || !spellLangs().length) return;
    const offset = model.getOffsetAt(at);
    const found = wordsIn(model.getValue()).find((w) => w.start <= offset && offset <= w.end);
    if (!found) return;
    const { word, start, end } = found;
    const range = monaco.Range.fromPositions(model.getPositionAt(start), model.getPositionAt(end));
    const own = isOwnWord(word);
    const base = {
      word,
      own,
      toggle: () => (own ? removeWord(word) : addWord(word)),
      replace: (by: string) => {
        editor.pushUndoStop();
        editor.executeEdits('spelling', [{ range, text: by }]);
        editor.pushUndoStop();
        editor.focus();
      },
    };
    if (own) return setMenu({ ...base, suggestions: [] });
    void (async () => {
      if (!(await wrongWords([word])).size || now !== round.current) return;
      setMenu({ ...base, suggestions: null });
      const suggestions = await suggestionsFor(word);
      if (now === round.current) setMenu({ ...base, suggestions });
    })();
  }, [editor, open]);
  return menu;
}
