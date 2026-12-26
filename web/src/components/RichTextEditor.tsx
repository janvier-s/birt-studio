import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Bold, Italic, List, ListOrdered, Underline } from 'lucide-react';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { SegmentedControl } from './ui/segmented-control';
import { cn } from '../lib/cn';
import { chordOf, IS_MAC, keysText } from '../lib/keys';
import { actionFor, keysOf, useKeys } from '../lib/shortcuts';
import { withKeys } from './ui/menu';
import {
  copiedParts, describeValue, fromTree, openText, saveHtml, saveTokens, toHtml, toTree,
  type ContentType, type Refusal, type RefusalKind, type RichNode, type RichSource, type Token,
} from '../lib/rich-text';

export interface RichTextLabels {
  /** Name of the whole editor and of its text area */
  editor: string;
  /** The two views */
  view: string;
  simple: string;
  html: string;
  htmlField: string;
  bold: string;
  italic: string;
  underline: string;
  bulletList: string;
  numberedList: string;
  save: string;
  cancel: string;
  /** Why only the HTML is shown */
  htmlOnly: string;
  refusal: Record<RefusalKind, string>;
  /** Question before typed text is lost */
  loseChanges: string;
  discard: string;
  keepEditing: string;
}

interface Props {
  text: string;
  contentType: ContentType;
  labels: RichTextLabels;
  /** An untouched text comes back as it was given */
  onSave: (text: string, contentType: ContentType) => void;
  onCancel: () => void;
  className?: string;
}

type Command = 'bold' | 'italic' | 'underline' | 'insertUnorderedList' | 'insertOrderedList';

const COMMANDS: { command: Command; label: 'bold' | 'italic' | 'underline' | 'bulletList' | 'numberedList'; keys: string; icon: ReactNode }[] = [
  { command: 'bold', label: 'bold', keys: 'Cmd+B', icon: <Bold aria-hidden /> },
  { command: 'italic', label: 'italic', keys: 'Cmd+I', icon: <Italic aria-hidden /> },
  { command: 'underline', label: 'underline', keys: 'Cmd+U', icon: <Underline aria-hidden /> },
  { command: 'insertUnorderedList', label: 'bulletList', keys: 'Cmd+Shift+8', icon: <List aria-hidden /> },
  { command: 'insertOrderedList', label: 'numberedList', keys: 'Cmd+Shift+7', icon: <ListOrdered aria-hidden /> },
];

/** These have the keys of the page, which the user can change */
const FOLLOWS = new Set<Command>(['bold', 'italic', 'underline']);

const CLIP_TYPE = 'application/x-birt-studio-text';

/** What a browser may do in the text. Everything else, such as a drop or a strike-through, is refused. */
const INPUTS = /^(insertText|insertReplacementText|insertLineBreak|insertParagraph|insertCompositionText|insertFromComposition|insertOrderedList|insertUnorderedList|delete(?!ByDrag)\w*|history\w+|formatBold|formatItalic|formatUnderline)$/;

/** A value is shown as a button: for the browser it is one letter, with nothing to edit inside, that bold and lists take
 * along. Its source stays in `values`, so that only this editor can make one. */
const VALUE_TAG = 'INPUT';
const VALUE_CLASS =
  'mx-px inline-block max-w-full cursor-default select-none truncate rounded bg-fill px-1 align-baseline text-link data-[chosen]:bg-primary data-[chosen]:text-primary-foreground [u_&]:underline';

function valueToDom(source: string, values: string[]): HTMLElement {
  const { expression, label } = describeValue(source);
  const button = document.createElement('input');
  button.setAttribute('type', 'button');
  button.setAttribute('tabindex', '-1');
  button.setAttribute('class', VALUE_CLASS);
  button.setAttribute('value', `[${label}]`);
  button.setAttribute('title', expression);
  button.setAttribute('data-value', String(values.push(source) - 1));
  return button;
}

const valuesIn = (parent: ParentNode) => [...parent.querySelectorAll<HTMLInputElement>('input[data-value]')];

/** Only the tags of the simple editor come here: no attribute, and the text goes in as text */
function toDom(node: RichNode, values: string[]): Node {
  if ('text' in node) return document.createTextNode(node.text);
  if ('value' in node) return valueToDom(node.value, values);
  const element = document.createElement(node.tag);
  element.append(...node.children.map((child) => toDom(child, values)));
  return element;
}

function readDom(parent: Node, values: readonly string[]): RichNode[] {
  return [...parent.childNodes].flatMap((node): RichNode[] => {
    if (node.nodeType === Node.TEXT_NODE) return [{ text: node.nodeValue ?? '' }];
    if (node.nodeType !== Node.ELEMENT_NODE || /^(script|style)$/i.test(node.nodeName)) return [];
    if (node.nodeName === VALUE_TAG) {
      const value = values[Number((node as Element).getAttribute('data-value') ?? -1)];
      return value === undefined ? [] : [{ value }];
    }
    return [{ tag: node.nodeName.toLowerCase(), children: readDom(node, values) }];
  });
}

/** The HTML to insert for a copied part, in one step that can be undone. Made of nodes of this file only. */
function clipHtml(parts: readonly RichNode[], values: string[]): string {
  return parts
    .map((part) => {
      const node = toDom(part, values);
      return node instanceof Element ? node.outerHTML : node.nodeValue!.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    })
    .join('');
}

const MARKS = { bold: 'b, strong', italic: 'i, em', underline: 'u' } as const;
const isMark = (command: string): command is keyof typeof MARKS => command in MARKS;

/** The values chosen, when no letter is: the browser does not say if they are bold */
function onlyValues(box: HTMLElement): HTMLElement[] {
  const selection = getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return [];
  if (selection.getRangeAt(0).cloneContents().textContent) return [];
  return valuesIn(box).filter((value) => selection.containsNode(value));
}

const isOn = (command: Command, box: HTMLElement) => {
  const values = isMark(command) ? onlyValues(box) : [];
  return values.length ? values.every((value) => value.closest(MARKS[command as keyof typeof MARKS])) : document.queryCommandState(command);
};

/** At the end of the last words, inside them: a list made there keeps the place. An empty last line has no words:
 * then before the line break that only holds it open. */
function putCaretAtEnd(box: HTMLElement) {
  let last: Node = box;
  while (last.lastChild) last = last.lastChild;
  const range = document.createRange();
  if (last.nodeType === Node.TEXT_NODE) range.setStart(last, last.nodeValue!.length);
  else if (last.nodeName === VALUE_TAG) range.setStartAfter(last);
  else if (last.nodeName === 'BR') range.setStartBefore(last);
  else range.selectNodeContents(last);
  range.collapse(true);
  const selection = getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** A value counts as a letter */
function lettersBeforeCaret(box: HTMLElement): number {
  const { anchorNode, anchorOffset } = getSelection()!;
  if (!anchorNode || !box.contains(anchorNode)) return 0;
  const range = document.createRange();
  range.setStart(box, 0);
  range.setEnd(anchorNode, anchorOffset);
  const before = range.cloneContents();
  return before.textContent!.replaceAll('\n', '').length + valuesIn(before).length;
}

function putCaretAfter(box: HTMLElement, letters: number) {
  const nodes = document.createTreeWalker(box, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let left = letters;
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    if (node.nodeName === VALUE_TAG) {
      left -= 1;
      if (left === 0) {
        getSelection()!.collapse(node.parentNode, [...node.parentNode!.childNodes].indexOf(node as ChildNode) + 1);
        return;
      }
    }
    const text = node.nodeType === Node.TEXT_NODE ? node.nodeValue! : '';
    for (let at = 0; at < text.length; at += 1) {
      if (text[at] !== '\n') left -= 1;
      if (left === 0) {
        getSelection()!.collapse(node, at + 1);
        return;
      }
    }
  }
}

const inList = (box: HTMLElement) => {
  const at = getSelection()?.anchorNode;
  const element = at instanceof Element ? at : at?.parentElement;
  const item = element?.closest('li');
  return !!item && box.contains(item);
};

interface Start {
  source: RichSource;
  /** What the simple editor shows. null: only the HTML can be shown. */
  tokens: readonly Token[] | null;
}

/** Edits the text of a Text element: simple formatting, or its HTML. */
export function RichTextEditor({ text, contentType, labels, onSave, onCancel, className }: Props) {
  const [start, setStart] = useState<Start>(() => {
    const source = openText(text, contentType);
    return { source, tokens: source.tokens };
  });
  const { source, tokens } = start;
  const [view, setView] = useState<'simple' | 'html'>(tokens ? 'simple' : 'html');
  const [refusal, setRefusal] = useState<Refusal | null>(source.refusal);
  /** The HTML view started from this text */
  const [shown, setShown] = useState(text);
  const [draft, setDraft] = useState(text);
  const [asking, setAsking] = useState(false);
  const [active, setActive] = useState<Partial<Record<Command, boolean>>>({});
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  /** The sources of the values shown. It only grows: undo may bring back an old one. */
  const values = useRef<string[]>([]);
  /** What was copied here last. The clipboard only carries its number. */
  const copied = useRef({ id: '', parts: [] as RichNode[] });

  // React leaves the inside of the box alone: the browser edits it
  useLayoutEffect(() => {
    if (view === 'html') {
      field.current?.focus();
      return;
    }
    const el = box.current!;
    el.replaceChildren(...toTree(tokens ?? []).map((node) => toDom(node, values.current)));
    el.focus();
    putCaretAtEnd(el);
  }, [view, tokens]);

  useEffect(() => {
    if (view !== 'simple') return;
    const read = () => {
      const el = box.current;
      const selection = getSelection();
      const here = !!selection && el?.contains(selection.anchorNode);
      for (const value of el ? valuesIn(el) : []) value.toggleAttribute('data-chosen', here && !selection.isCollapsed && selection.containsNode(value));
      if (here) setActive(Object.fromEntries(COMMANDS.map(({ command }) => [command, isOn(command, el!)])));
    };
    document.addEventListener('selectionchange', read);
    return () => document.removeEventListener('selectionchange', read);
  }, [view]);

  const typed = () => fromTree(readDom(box.current!, values.current));
  const result = () => (view === 'simple' ? saveTokens(source, typed()) : saveHtml(source, draft, shown, tokens));

  function save() {
    const saved = result();
    onSave(saved.text, saved.contentType);
  }

  function leave() {
    const saved = result();
    if (saved.text === text && saved.contentType === contentType) onCancel();
    else setAsking(true);
  }

  function keepEditing() {
    setAsking(false);
    (box.current ?? field.current)?.focus();
  }

  function changeView(next: 'simple' | 'html') {
    if (next === view) return;
    if (next === 'html') {
      const now = typed();
      const html = toHtml(source, now);
      setStart({ source, tokens: now });
      setShown(html);
      setDraft(html);
      setRefusal(null);
      setView('html');
      return;
    }
    if (tokens && draft === shown) {
      setRefusal(null);
      setView('simple');
      return;
    }
    const saved = saveHtml(source, draft, shown, tokens);
    const read = openText(saved.text, saved.contentType);
    setRefusal(read.refusal);
    if (!read.tokens) return;
    setStart({ source: read, tokens: read.tokens });
    setView('simple');
  }

  function run(command: string, value?: string) {
    box.current?.focus();
    // Tags such as <b>, not styles
    document.execCommand('styleWithCSS', false, 'false');
    const before = command.endsWith('List') && getSelection()?.isCollapsed ? lettersBeforeCaret(box.current!) : null;
    const marks = isMark(command) && onlyValues(box.current!).length ? COMMANDS.map((c) => c.command).filter((c) => isMark(c) && isOn(c, box.current!)) : [];
    if (marks.includes(command as Command)) {
      // The browser cannot take bold off a value alone: all off, then the others back
      document.execCommand('removeFormat');
      for (const other of marks) if (other !== command) document.execCommand(other);
    } else document.execCommand(command, false, value);
    // Chrome puts the caret at the start of the new list item: back to its place in the words
    if (before !== null && before !== lettersBeforeCaret(box.current!)) putCaretAfter(box.current!, before);
  }

  const keysNow = useKeys();
  function onKeyDown(event: KeyboardEvent) {
    // The shortcuts of the page, such as Delete or undo, are not for the text
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    const mod = event.metaKey || event.ctrlKey;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (asking) keepEditing();
      else leave();
      return;
    }
    if (mod && !event.altKey && (event.key === 'Enter' || event.key.toLowerCase() === 's') || actionFor(event.nativeEvent, 'everywhere') === 'save') {
      event.preventDefault();
      if (!event.repeat) save();
      return;
    }
    if (view !== 'simple' || !box.current?.contains(event.target as Node)) return;
    if (event.key === 'Enter' && !mod && (event.shiftKey || !inList(box.current))) {
      // One line break, not the paragraph a browser would add
      event.preventDefault();
      run('insertLineBreak');
      return;
    }
    const chord = chordOf(event.nativeEvent);
    const found = COMMANDS.find(({ command, keys }) => (FOLLOWS.has(command) ? keysOf(command as 'bold') : keys) === chord);
    if (found) {
      event.preventDefault();
      run(found.command);
      return;
    }
    // The browser would still use the keys that the user moved
    if (COMMANDS.some(({ keys }) => keys === chord)) event.preventDefault();
    if (!mod || event.altKey) return;
    const letter = event.key.toLowerCase();
    if (letter === 'z' || (letter === 'y' && !IS_MAC)) {
      event.preventDefault();
      run(letter === 'y' || event.shiftKey ? 'redo' : 'undo');
    }
  }

  /** Values are kept for a paste in this editor. Elsewhere, they give their name. */
  function onCopy(event: ClipboardEvent) {
    const selection = getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return;
    const part = selection.getRangeAt(0).cloneContents();
    if (!valuesIn(part).length) return;
    event.preventDefault();
    const parts = copiedParts(readDom(part, values.current));
    const id = `${Date.now()}-${Math.random()}`;
    copied.current = { id, parts };
    const words = parts.map((p) => ('text' in p ? p.text : 'value' in p ? `[${describeValue(p.value).label}]` : '\n')).join('');
    event.clipboardData.setData('text/plain', words);
    event.clipboardData.setData(CLIP_TYPE, id);
    if (event.type === 'cut') run('delete');
  }

  /** Only the words are pasted: no style, image or script of another page */
  function onPaste(event: ClipboardEvent) {
    event.preventDefault();
    const id = event.clipboardData.getData(CLIP_TYPE);
    if (id && id === copied.current.id) {
      run('insertHTML', clipHtml(copied.current.parts, values.current));
      return;
    }
    event.clipboardData.getData('text/plain').split(/\r\n|\r|\n/).forEach((line, i) => {
      if (i) run('insertLineBreak');
      if (line) run('insertText', line);
    });
  }

  /** A click on a value chooses it whole */
  function onMouseDown(event: MouseEvent) {
    const value = event.target as Element;
    if (value.nodeName !== VALUE_TAG) return;
    // A button would take the focus out of the text
    event.preventDefault();
    box.current!.focus();
    const at = [...value.parentNode!.childNodes].indexOf(value);
    if (event.shiftKey) getSelection()!.extend(value.parentNode!, at + 1);
    else getSelection()!.setBaseAndExtent(value.parentNode!, at, value.parentNode!, at + 1);
  }

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = (event: InputEvent) => {
      if (!INPUTS.test(event.inputType)) event.preventDefault();
    };
    el.addEventListener('beforeinput', check);
    return () => el.removeEventListener('beforeinput', check);
  }, [view]);

  return (
    <div
      role="group"
      aria-label={labels.editor}
      onKeyDown={onKeyDown}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className={cn('flex min-w-72 cursor-auto flex-col gap-2 rounded-card border border-border bg-raised p-2 text-left font-sans text-dense font-normal text-foreground shadow-float', className)}
    >
      <div className="flex flex-wrap items-center gap-1">
        {COMMANDS.map(({ command, label, keys, icon }) => (
          <IconButton
            key={command}
            label={withKeys({ label: labels[label], shortcut: FOLLOWS.has(command) ? keysNow(command as 'bold') : keys })}
            pressed={view === 'simple' && !!active[command]}
            disabled={view !== 'simple'}
            // The selection stays in the text
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(command)}
          >
            {icon}
          </IconButton>
        ))}
        <SegmentedControl
          className="ml-auto"
          label={labels.view}
          value={view}
          onValueChange={changeView}
          options={[{ value: 'simple', label: labels.simple }, { value: 'html', label: labels.html }]}
        />
      </div>

      {refusal && (
        <InlineAlert tone="warning" title={labels.htmlOnly}>
          {labels.refusal[refusal.kind]} <code className="font-mono">{refusal.what}</code>
        </InlineAlert>
      )}

      {view === 'simple' ? (
        <div
          ref={box}
          role="textbox"
          aria-multiline
          aria-label={labels.editor}
          contentEditable
          suppressContentEditableWarning
          onPaste={onPaste}
          onCopy={onCopy}
          onCut={onCopy}
          onMouseDown={onMouseDown}
          className="max-h-80 min-h-20 select-text overflow-y-auto whitespace-pre-wrap break-words rounded-control border border-border bg-field px-2 py-1.5 text-ui focus:border-primary focus:outline-none [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
        />
      ) : (
        <textarea
          ref={field}
          value={draft}
          rows={6}
          spellCheck={false}
          aria-label={labels.htmlField}
          onChange={(e) => setDraft(e.target.value)}
          className="max-h-80 min-h-20 w-full rounded-control border border-border bg-field px-2 py-1.5 font-mono text-dense focus:border-primary focus:outline-none"
        />
      )}

      {asking ? (
        <InlineAlert
          tone="warning"
          title={labels.loseChanges}
          actions={
            <>
              <Button size="sm" variant="destructive" onClick={onCancel}>{labels.discard}</Button>
              <Button size="sm" autoFocus onClick={keepEditing}>{labels.keepEditing}</Button>
            </>
          }
        />
      ) : (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="ghost" onClick={leave}>{labels.cancel}</Button>
          <Button size="sm" variant="primary" onClick={save}>
            {labels.save} <kbd className="font-mono text-detail opacity-80">{keysText('Cmd+Enter')}</kbd>
          </Button>
        </div>
      )}
    </div>
  );
}
