// Where the terminals are: tabs, each one a tree of splits. A terminal is known by its id, the same on the server.
export type Direction = 'row' | 'column';
export type Tree = string | { dir: Direction; share: number; a: Tree; b: Tree };
export interface Tab {
  tree: Tree;
  /** The terminal that gets the keys, the split and the close button */
  focus: string;
}
export interface Layout {
  tabs: Tab[];
  active: number;
}
/** Parts of the panel, from 0 to 1 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAX_TERMINALS = 8;
export const NO_LAYOUT: Layout = { tabs: [], active: 0 };

export const idsOf = (tree: Tree): string[] => (typeof tree === 'string' ? [tree] : [...idsOf(tree.a), ...idsOf(tree.b)]);
export const allIds = (layout: Layout) => layout.tabs.flatMap((tab) => idsOf(tab.tree));

/** The number in each name. It stays the same when another terminal closes: new ids carry it. */
export function numbers(layout: Layout): Map<string, number> {
  const all = allIds(layout);
  const found = new Map<string, number>();
  for (const id of all) {
    const n = Number(/^t(\d+)-/.exec(id)?.[1]);
    if (n && ![...found.values()].includes(n)) found.set(id, n);
  }
  for (const id of all) if (!found.has(id)) found.set(id, free(found));
  return found;
}
function free(taken: Map<string, number>) {
  let n = 1;
  while ([...taken.values()].includes(n)) n++;
  return n;
}
export const nextId = (layout: Layout) => `t${free(numbers(layout))}-${crypto.randomUUID().slice(0, 8)}`;

/** How the terminals of a tab are placed */
export function arrangement(tree: Tree): 'one' | 'sideBySide' | 'stacked' | 'mixed' {
  if (typeof tree === 'string') return 'one';
  const kind = tree.dir === 'row' ? 'sideBySide' : 'stacked';
  return [tree.a, tree.b].every((part) => ['one', kind].includes(arrangement(part))) ? kind : 'mixed';
}

const swap = (tabs: Tab[], at: number, tab: Tab) => tabs.map((old, i) => (i === at ? tab : old));

function replace(tree: Tree, id: string, by: Tree): Tree {
  if (typeof tree === 'string') return tree === id ? by : tree;
  return { ...tree, a: replace(tree.a, id, by), b: replace(tree.b, id, by) };
}

function without(tree: Tree, id: string): Tree | null {
  if (typeof tree === 'string') return tree === id ? null : tree;
  const [a, b] = [without(tree.a, id), without(tree.b, id)];
  return a && b ? { ...tree, a, b } : a ?? b;
}

export const addTab = (layout: Layout, id: string): Layout => ({ tabs: [...layout.tabs, { tree: id, focus: id }], active: layout.tabs.length });

/** The new terminal takes half of the one in use */
export function split(layout: Layout, dir: Direction, id: string): Layout {
  const tab = layout.tabs[layout.active];
  if (!tab) return addTab(layout, id);
  const tree = replace(tab.tree, tab.focus, { dir, share: 0.5, a: tab.focus, b: id });
  return { ...layout, tabs: swap(layout.tabs, layout.active, { tree, focus: id }) };
}

export function remove(layout: Layout, id: string): Layout {
  const at = layout.tabs.findIndex((tab) => idsOf(tab.tree).includes(id));
  if (at < 0) return layout;
  const tab = layout.tabs[at];
  const tree = without(tab.tree, id);
  if (tree) {
    const before = idsOf(tab.tree);
    const left = idsOf(tree);
    const focus = tab.focus === id ? left[Math.max(0, before.indexOf(id) - 1)] : tab.focus;
    return { ...layout, tabs: swap(layout.tabs, at, { tree, focus }) };
  }
  const tabs = layout.tabs.filter((_, i) => i !== at);
  return { tabs, active: Math.max(0, layout.active > at || layout.active === tabs.length ? layout.active - 1 : layout.active) };
}

export function focus(layout: Layout, id: string): Layout {
  const at = layout.tabs.findIndex((tab) => idsOf(tab.tree).includes(id));
  if (at < 0 || (layout.active === at && layout.tabs[at].focus === id)) return layout;
  return { tabs: swap(layout.tabs, at, { ...layout.tabs[at], focus: id }), active: at };
}

export interface Divider {
  /** The way to the split in the tree: "a" and "b" */
  path: string;
  dir: Direction;
  /** The place of the whole split: the pointer is measured in it */
  box: Box;
  share: number;
}

/** Where each terminal goes, and the lines between them */
export function place(tree: Tree, box: Box = { x: 0, y: 0, w: 1, h: 1 }, path = ''): { boxes: Record<string, Box>; dividers: Divider[] } {
  if (typeof tree === 'string') return { boxes: { [tree]: box }, dividers: [] };
  const { dir, share } = tree;
  const [boxA, boxB] =
    dir === 'row'
      ? [{ ...box, w: box.w * share }, { ...box, x: box.x + box.w * share, w: box.w * (1 - share) }]
      : [{ ...box, h: box.h * share }, { ...box, y: box.y + box.h * share, h: box.h * (1 - share) }];
  const [a, b] = [place(tree.a, boxA, `${path}a`), place(tree.b, boxB, `${path}b`)];
  return { boxes: { ...a.boxes, ...b.boxes }, dividers: [{ path, dir, box, share }, ...a.dividers, ...b.dividers] };
}

function setShare(tree: Tree, path: string, share: number): Tree {
  if (typeof tree === 'string') return tree;
  if (!path) return { ...tree, share: Math.min(0.9, Math.max(0.1, share)) };
  const side = path[0] as 'a' | 'b';
  return { ...tree, [side]: setShare(tree[side], path.slice(1), share) };
}
export const resize = (layout: Layout, path: string, share: number): Layout => ({
  ...layout,
  tabs: layout.tabs.map((tab, i) => (i === layout.active ? { ...tab, tree: setShare(tab.tree, path, share) } : tab)),
});

function isTree(value: unknown): value is Tree {
  if (typeof value === 'string') return /^[\w-]{1,40}$/.test(value);
  const node = value as Exclude<Tree, string> | null;
  return !!node && typeof node === 'object' && (node.dir === 'row' || node.dir === 'column') && node.share >= 0.1 && node.share <= 0.9 && isTree(node.a) && isTree(node.b);
}

/** The saved places of the terminals that still run. One without a place gets a tab. */
export function restore(raw: string | null, running: readonly string[]): Layout {
  let layout = NO_LAYOUT;
  try {
    const saved = JSON.parse(raw ?? '') as Layout;
    const ids = saved.tabs.flatMap((tab) => (isTree(tab.tree) && idsOf(tab.tree).includes(tab.focus) ? idsOf(tab.tree) : ['']));
    if (ids.every(Boolean) && new Set(ids).size === ids.length && saved.tabs[saved.active]) layout = { tabs: saved.tabs, active: saved.active };
  } catch {
    // Nothing saved, or not by this version
  }
  for (const id of allIds(layout)) if (!running.includes(id)) layout = remove(layout, id);
  const { active } = layout;
  for (const id of running) if (!allIds(layout).includes(id)) layout = addTab(layout, id);
  return { ...layout, active };
}
