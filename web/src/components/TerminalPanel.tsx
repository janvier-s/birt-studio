import { afterMouseUp } from '../lib/mouse-selection';
import '@xterm/xterm/css/xterm.css';
import { useEffect, useRef, useState } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal, type ITheme } from '@xterm/xterm';
import { Columns2, LayoutDashboard, Lightbulb, MessageSquarePlus, Minus, Plus, Rows2, Settings2, SquareTerminal, Trash2, X } from 'lucide-react';
import type { Messages } from '../i18n';
import { useCodeTheme } from '../lib/look';
import { getSetting, useSetting } from '../lib/settings';
import { openShell, runningShells, type Shell, type ShellMessage } from '../lib/terminal';
import { MAX_TERMINALS, addTab, allIds, arrangement, focus, idsOf, nextId, numbers, place, remove, resize, restore, split, type Box, type Divider, type Layout } from '../lib/terminal-layout';
import { THEMES, type Mode, type Theme } from '../lib/themes';
import { cn } from '../lib/cn';
import { api } from '../api';
import { terminalRef, type ChatRef } from '../lib/chat-refs';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { hasCommand, onWindows, RUN_EVENT, takeCommand, typeInTerminal } from '../lib/run-in-terminal';
import { TERMINAL_EXAMPLES } from '../lib/terminal-examples';
import { Menu } from './ui/menu';
import { atPrompt, keysOf, type PendingCommand } from '../lib/terminal-command';

/** The colours of the code theme; those of GitHub stand in for BIRT Studio, which is close */
function shellTheme(name: string): ITheme {
  const mode: Mode = name.endsWith('-dark') ? 'dark' : 'light';
  const id = name.slice(0, name.lastIndexOf('-'));
  const own: Partial<Theme> = id !== 'birt' ? {} : mode === 'dark' ? { bg: '#0d0d0d', text: '#fafafa' } : { bg: '#ffffff', text: '#0a0a0a' };
  const p = { ...(THEMES[mode][id] ?? THEMES[mode].github), ...own };
  return {
    background: p.bg, foreground: p.text, cursor: p.text, cursorAccent: p.bg, selectionBackground: `${p.blue}55`,
    black: mode === 'dark' ? p.selected : p.text, red: p.red, green: p.green, yellow: p.orange, blue: p.blue, magenta: p.purple, cyan: p.cyan, white: mode === 'dark' ? p.text : p.muted,
    brightBlack: p.muted, brightRed: p.red, brightGreen: p.green, brightYellow: p.orange, brightBlue: p.blue, brightMagenta: p.purple, brightCyan: p.cyan, brightWhite: p.text,
  };
}

/** The fonts with symbols come last: they only draw the icons that many prompts use */
const families = (font: string) => [font, 'Menlo', 'Symbols Nerd Font Mono', 'Symbols Nerd Font', 'MesloLGS NF', 'JetBrainsMono Nerd Font', 'FiraCode Nerd Font', 'Hack Nerd Font'].map((f) => `"${f}"`).join(', ') + ', monospace';

const HEIGHT_KEY = 'birt-studio-terminal-height';
const savedHeight = () => Math.min(800, Math.max(120, Number(localStorage.getItem(HEIGHT_KEY)) || 260));

/** For a shell that does not say when it is ready, like the old bash of the Mac */
const PROMPT_WAIT = 1500;
const LAYOUT_KEY = 'birt-studio-terminal-layout';
const percent = (n: number) => `${n * 100}%`;

interface ViewProps {
  id: string;
  /** This one gets the keys */
  active: boolean;
  /** Its tab is open */
  shown: boolean;
  box: Box;
  dimmed: boolean;
  /** The panel closes a shell through this */
  shells: React.RefObject<Map<string, Shell>>;
  closed: React.RefObject<Set<string>>;
  /** Commands to type once a shell is there */
  typed: React.RefObject<Map<string, PendingCommand>>;
  onFocus: () => void;
  onAskAi: (ref: ChatRef) => void;
  onError: (message: string) => void;
  t: Messages;
}

/** One shell. It keeps its screen when the others move around it. */
function TerminalView({ id, active, shown, box, dimmed, shells, closed, typed: commands, onFocus, onAskAi, onError, t }: ViewProps) {
  const s = t.terminal;
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<Terminal | null>(null);
  const refit = useRef(() => {});
  const [selected, setSelected] = useState(false);
  const [adding, setAdding] = useState(false);
  const codeTheme = useCodeTheme();
  const [ownTheme] = useSetting('terminalTheme');
  const theme = ownTheme === 'app' ? codeTheme : ownTheme;
  const [font] = useSetting('terminalFont');
  const [fontSize] = useSetting('terminalFontSize');
  const [cursorStyle] = useSetting('terminalCursor');
  const [blink] = useSetting('terminalBlink');
  const [lines] = useSetting('terminalLines');
  const [fontWeight] = useSetting('terminalFontWeight');
  const [fontWeightBold] = useSetting('terminalBoldWeight');
  const [meta] = useSetting('terminalMeta');
  const look = { theme: shellTheme(theme), fontFamily: families(font), fontSize, cursorStyle, cursorBlink: blink === 'on', scrollback: Number(lines), fontWeight, fontWeightBold, macOptionIsMeta: meta === 'on' };

  useEffect(() => {
    const screen = new Terminal(look);
    const fit = new FitAddon();
    screen.loadAddon(fit);
    screen.open(host.current!);
    fit.fit();
    term.current = screen;
    refit.current = () => fit.fit();
    let live = true;
    let shell: Shell | null = null;
    /** What Enter does once the shell is gone */
    let again: (() => void) | null = null;

    function pause(text: string, clear: boolean) {
      shell = null;
      shells.current.delete(id);
      // Out of the full screen of a program that is gone
      screen.write(`\x1b[?1049l\x1b[?25h\x1b[0m\r\n\x1b[2m${text}\x1b[0m\r\n`);
      again = () => {
        if (clear) screen.reset();
        connect();
      };
    }
    function connect() {
      again = null;
      /** Typed once the shell waits for a command: while it starts, the text would show twice */
      let waiting: PendingCommand | undefined;
      let ready = false;
      const typeWaiting = () => {
        if (!live || !ready || !waiting || !shell) return;
        shell.write(keysOf(waiting));
        waiting = undefined;
      };
      const onMessage = (message: ShellMessage) => {
        if (!live) return;
        if ('data' in message) {
          screen.write(message.data);
          if (!ready && atPrompt(message.data)) {
            ready = true;
            typeWaiting();
          }
        }
        else if ('moved' in message) pause(s.moved, true);
        else pause(s.ended, false);
      };
      openShell(id, { cols: screen.cols, rows: screen.rows }, onMessage).then(
        (opened) => {
          if (closed.current.has(id)) return opened.close();
          if (!live) return opened.leave();
          shell = opened;
          shells.current.set(id, opened);
          // A shell that was already running has the size of the last window
          opened.resize(screen.cols, screen.rows);
          const command = commands.current.get(id);
          commands.current.delete(id);
          if (command?.enter) opened.write(keysOf(command));
          else if (command) {
            waiting = command;
            typeWaiting();
            // zsh and fish say it themselves. Before, a question of their startup file would get the first letter
            if (!opened.signals) setTimeout(() => {
              ready = true;
              typeWaiting();
            }, PROMPT_WAIT);
          }
        },
        (e: Error & { status?: number }) => live && pause(e.status === 501 ? s.missing : e.status === 409 ? s.full : e.message, false),
      );
    }
    connect();
    const typed = screen.onData((data) => {
      if (shell) shell.write(data);
      else if (data === '\r') again?.();
    });
    // When the mouse is released, also outside: not at each letter
    const copy = () => {
      const text = getSetting('terminalCopy') === 'on' ? screen.getSelection() : '';
      if (text) void navigator.clipboard?.writeText(text).catch(() => {});
    };
    const box = host.current!;
    let cancelSelection: (() => void) | undefined;
    const picking = () => {
      cancelSelection?.();
      cancelSelection = afterMouseUp(copy);
    };
    box.addEventListener('mousedown', picking);
    const picked = screen.onSelectionChange(() => setSelected(Boolean(screen.getSelection().trim())));
    const resized = screen.onResize(({ cols, rows }) => shell?.resize(cols, rows));
    const watch = new ResizeObserver(() => fit.fit());
    watch.observe(host.current!);
    return () => {
      live = false;
      watch.disconnect();
      cancelSelection?.();
      box.removeEventListener('mousedown', picking);
      typed.dispose();
      picked.dispose();
      resized.dispose();
      if (!closed.current.has(id)) shell?.leave();
      shells.current.delete(id);
      screen.dispose();
      term.current = null;
    };
    // The look changes below, without a new screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!term.current) return;
    Object.assign(term.current.options, look);
    // The size of a letter may have changed: the observer only sees the box
    refit.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, font, fontSize, cursorStyle, blink, lines, fontWeight, fontWeightBold, meta]);

  useEffect(() => {
    if (active) term.current?.focus();
  }, [active]);

  /** Without its passwords first: if that fails, nothing goes to the chat */
  async function addToChat() {
    const text = term.current?.getSelection() ?? '';
    setAdding(true);
    try {
      const ref = terminalRef((await api.maskText(text)).text);
      if (ref) onAskAi(ref);
      term.current?.clearSelection();
      onError('');
    } catch (e) {
      onError(`${s.notAdded} ${(e as Error).message}`);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div
      role="group"
      aria-label={s.title}
      onFocus={onFocus}
      className={cn('absolute overflow-hidden py-1.5 pl-3', !shown && 'invisible', dimmed && 'opacity-70')}
      style={{ left: percent(box.x), top: percent(box.y), width: percent(box.w), height: percent(box.h), background: look.theme.background }}
    >
      <div ref={host} className="h-full" />
      {selected && (
        <Button variant="outline" size="sm" disabled={adding} onClick={() => void addToChat()} className="absolute right-4 top-2 z-10 bg-background shadow-sm">
          <MessageSquarePlus aria-hidden />{s.addToChat}
        </Button>
      )}
    </div>
  );
}

/** Follows the pointer from `e` on until it is released */
function drag(e: React.PointerEvent<HTMLElement>, onMove: (ev: PointerEvent) => void) {
  const bar = e.currentTarget;
  bar.setPointerCapture(e.pointerId);
  bar.addEventListener('pointermove', onMove);
  bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', onMove), { once: true });
}

/** Real shells in a drawer, split as the user likes. With more than one, a list on the right names them. Hiding the drawer leaves them running. */
export default function TerminalPanel({ onClose, onSettings, onAskAi, t }: { onClose: () => void; onSettings: () => void; onAskAi: (ref: ChatRef) => void; t: Messages }) {
  const s = t.terminal;
  const [layout, setLayout] = useState<Layout | null>(null);
  const [error, setError] = useState('');
  const [height, setHeight] = useState(savedHeight);
  const shells = useRef(new Map<string, Shell>());
  const closed = useRef(new Set<string>());
  const commands = useRef(new Map<string, PendingCommand>());
  const [asked, setAsked] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const theme = useCodeTheme();

  useEffect(() => {
    let live = true;
    runningShells().then(
      (running) => {
        if (!live) return;
        const found = restore(localStorage.getItem(LAYOUT_KEY), running);
        setLayout(found.tabs.length || hasCommand() ? found : addTab(found, nextId(found)));
      },
      (e: Error) => live && setError(e.message),
    );
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (layout) localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  }, [layout]);
  useEffect(() => {
    const ask = () => setAsked((n) => n + 1);
    addEventListener(RUN_EVENT, ask);
    return () => removeEventListener(RUN_EVENT, ask);
  }, []);
  // A command asked for gets a shell of its own
  const ready = layout !== null;
  useEffect(() => {
    if (!layout) return;
    const command = takeCommand();
    if (!command) return;
    if (allIds(layout).length >= MAX_TERMINALS) return setError(s.full);
    const id = nextId(layout);
    commands.current.set(id, command);
    setLayout(addTab(layout, id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, asked]);
  useEffect(() => localStorage.setItem(HEIGHT_KEY, String(height)), [height]);

  function startResize(e: React.PointerEvent<HTMLElement>) {
    const [from, start] = [e.clientY, height];
    drag(e, (ev) => setHeight(Math.min(window.innerHeight - 200, Math.max(120, start + from - ev.clientY))));
  }
  function startDivider(e: React.PointerEvent<HTMLElement>, { path, dir, box }: Divider) {
    const all = area.current!.getBoundingClientRect();
    drag(e, (ev) => {
      const at = dir === 'row' ? (ev.clientX - all.left) / all.width : (ev.clientY - all.top) / all.height;
      const share = dir === 'row' ? (at - box.x) / box.w : (at - box.y) / box.h;
      setLayout((old) => old && resize(old, path, share));
    });
  }

  const tab = layout?.tabs[layout.active];
  const full = !layout || allIds(layout).length >= MAX_TERMINALS;
  function closeOne(id: string) {
    if (!layout) return;
    closed.current.add(id);
    setError('');
    shells.current.get(id)?.close();
    const next = remove(layout, id);
    setLayout(next);
    if (!next.tabs.length) {
      // Now: the panel leaves before its effect
      localStorage.removeItem(LAYOUT_KEY);
      onClose();
    }
  }
  const many = !!layout && allIds(layout).length > 1;
  const names = layout ? numbers(layout) : new Map<string, number>();
  const places = layout?.tabs.map((x) => place(x.tree)) ?? [];
  // Always in the same order: a view that moves in the page would lose its place in the text
  const views = layout?.tabs.flatMap((x, i) => idsOf(x.tree).map((id) => ({ id, i, x }))).sort((a, b) => (a.id < b.id ? -1 : 1)) ?? [];

  // The buttons and the list follow Oleafly (terminal panel), AGPL-3.0-or-later
  const buttons = (
    <>
      {!onWindows() && (
        <Menu
          trigger={<IconButton label={s.examples.title} disabled={full}><Lightbulb aria-hidden /></IconButton>}
          entries={TERMINAL_EXAMPLES.map(({ id, command }) => ({ id, label: s.examples[id], hint: command, onSelect: () => typeInTerminal(command) }))}
          // The new terminal keeps it
          focusAfter={() => {}}
        />
      )}
      <IconButton label={full && layout ? s.full : s.splitRight} disabled={full} onClick={() => setLayout(split(layout!, 'row', nextId(layout!)))}><Columns2 aria-hidden /></IconButton>
      <IconButton label={full && layout ? s.full : s.splitDown} disabled={full} onClick={() => setLayout(split(layout!, 'column', nextId(layout!)))}><Rows2 aria-hidden /></IconButton>
      <IconButton label={full && layout ? s.full : s.add} disabled={full} onClick={() => setLayout(addTab(layout!, nextId(layout!)))}><Plus aria-hidden /></IconButton>
      {!many && <IconButton label={s.close} disabled={!tab} onClick={() => closeOne(tab!.focus)}><Trash2 aria-hidden /></IconButton>}
      <IconButton label={s.settings} onClick={onSettings}><Settings2 aria-hidden /></IconButton>
      <IconButton label={s.minimize} onClick={onClose}><Minus aria-hidden /></IconButton>
    </>
  );

  return (
    <section aria-label={s.title} className="relative flex shrink-0 flex-col border-t border-border bg-background" style={{ height }}>
      <div onPointerDown={startResize} title={s.resize} className="absolute inset-x-0 -top-1 z-10 h-2 cursor-row-resize touch-none" />
      {!many && (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border px-2">
          <h2 className="px-1.5 text-dense font-medium">{s.title}</h2>
          <span className="flex-1" />
          <div className="flex shrink-0 items-center gap-0.5">{buttons}</div>
        </div>
      )}
      {error && <p role="alert" className="px-3 py-2 text-dense text-destructive">{error}</p>}
      <div className="flex min-h-0 flex-1">
      <div ref={area} className="relative min-w-0 flex-1 overflow-hidden" style={{ background: shellTheme(theme).background }}>
        {views.map(({ id, i, x }) => {
          const shown = i === layout!.active;
          return (
            <TerminalView
              key={id}
              id={id}
              shown={shown}
              active={shown && x.focus === id}
              dimmed={typeof x.tree !== 'string' && x.focus !== id}
              box={places[i].boxes[id]}
              shells={shells}
              closed={closed}
              typed={commands}
              onFocus={() => setLayout((old) => old && focus(old, id))}
              onAskAi={onAskAi}
              onError={setError}
              t={t}
            />
          );
        })}
        {layout && places[layout.active]?.dividers.map((d) => (
          <div
            key={d.path}
            role="separator"
            aria-orientation={d.dir === 'row' ? 'vertical' : 'horizontal'}
            title={s.resize}
            onPointerDown={(e) => startDivider(e, d)}
            className={cn('absolute z-10 touch-none bg-border after:absolute', d.dir === 'row' ? 'w-px cursor-col-resize after:inset-y-0 after:-inset-x-[4px]' : 'h-px cursor-row-resize after:inset-x-0 after:-inset-y-[4px]')}
            style={d.dir === 'row'
              ? { left: percent(d.box.x + d.box.w * d.share), top: percent(d.box.y), height: percent(d.box.h) }
              : { top: percent(d.box.y + d.box.h * d.share), left: percent(d.box.x), width: percent(d.box.w) }}
          />
        ))}
      </div>
      {layout && many && (
        <aside aria-label={s.list} className="flex w-52 shrink-0 flex-col border-l border-border">
          <div className="flex h-9 shrink-0 items-center justify-end gap-0.5 border-b border-border px-1.5">{buttons}</div>
          <div className="min-h-0 flex-1 overflow-auto p-1.5">
            {layout.tabs.map((x) => {
              const ids = idsOf(x.tree);
              const kind = arrangement(x.tree);
              const Icon = kind === 'stacked' ? Rows2 : kind === 'mixed' ? LayoutDashboard : Columns2;
              return (
                <div key={ids[0]} role="group" aria-label={kind === 'one' ? undefined : s[kind]}>
                  {kind !== 'one' && (
                    <p className="flex items-center gap-2 px-2 py-1 text-detail text-muted-foreground">
                      <Icon aria-hidden className="size-3.5" />{s[kind]}<span className="ml-auto tabular-nums">{ids.length}</span>
                    </p>
                  )}
                  {ids.map((id) => {
                    const name = s.name(names.get(id)!);
                    const current = x === tab && x.focus === id;
                    return (
                      <div key={id} className={cn('group flex h-7 items-center rounded-control text-dense', kind !== 'one' && 'pl-3', current ? 'bg-selected text-foreground' : 'text-muted-foreground hover:bg-fill hover:text-foreground')}>
                        <button type="button" aria-label={s.closeOne(name)} title={s.closeOne(name)} onClick={() => closeOne(id)} className="group/close grid size-7 shrink-0 place-items-center rounded-control hover:text-destructive">
                          <SquareTerminal aria-hidden className="size-3.5 group-hover:hidden group-focus-visible/close:hidden" />
                          <X aria-hidden className="hidden size-3.5 group-hover:block group-focus-visible/close:block" />
                        </button>
                        <button type="button" aria-current={current || undefined} onClick={() => setLayout(focus(layout, id))} className="h-full min-w-0 flex-1 truncate pr-2 text-left">{name}</button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </aside>
      )}
      </div>
    </section>
  );
}
