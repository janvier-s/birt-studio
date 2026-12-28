/** Lines `start` to `end` (not included) of the old text became `lines` */
interface Change {
  start: number;
  end: number;
  lines: string[];
}

/** Both sides changed the same lines. `line` is where they are in `theirs`, from 1 */
export interface Clash {
  line: number;
  mine: string;
  theirs: string;
}

/** Past this many lines added or removed, a rewritten part counts as one change */
const MOST = 1500;

/** What changed from one text to the other: the shortest way (Myers) */
function changes(from: string[], to: string[]): Change[] {
  let start = 0;
  while (start < from.length && start < to.length && from[start] === to[start]) start++;
  let [n, m] = [from.length, to.length];
  while (n > start && m > start && from[n - 1] === to[m - 1]) n--, m--;
  if (n === start && m === start) return [];
  const whole = [{ start, end: n, lines: to.slice(start, m) }];
  if (n === start || m === start) return whole;

  // For each number of steps, how far each diagonal reaches
  const reached: Map<number, number>[] = [];
  let far = new Map([[1, start]]);
  const down = (d: number, k: number, v: Map<number, number>) => k === -d || (k !== d && v.get(k - 1)! < v.get(k + 1)!);
  for (let d = 0, done = false; !done; d++) {
    if (d > MOST) return whole;
    reached.push(far);
    const next = new Map<number, number>();
    for (let k = -d; k <= d && !done; k += 2) {
      let x = down(d, k, far) ? far.get(k + 1)! : far.get(k - 1)! + 1;
      while (x < n && x - k < m && from[x] === to[x - k]) x++;
      next.set(k, x);
      done = x >= n && x - k >= m;
    }
    far = next;
  }

  const found: Change[] = [];
  let [x, y] = [n, m];
  for (let d = reached.length - 1; d > 0; d--) {
    const v = reached[d];
    const k = x - y;
    const added = down(d, k, v);
    const x0 = v.get(added ? k + 1 : k - 1)!;
    const y0 = x0 - (added ? k + 1 : k - 1);
    const [end, lines] = added ? [x0, [to[y0]]] : [x0 + 1, []];
    const last = found[0];
    // The step just after this one, with nothing kept between them
    if (last && last.start === end && y === y0 + lines.length && x === end) found[0] = { start: x0, end: last.end, lines: [...lines, ...last.lines] };
    else found.unshift({ start: x0, end, lines });
    [x, y] = [x0, y0];
  }
  return found;
}

/** Lines added next to lines the other side changed touch them: their order is not known */
const touch = (a: Change, b: Change) =>
  (a.start < b.end && b.start < a.end) || ((a.start === a.end || b.start === b.end) && a.start <= b.end && b.start <= a.end);

/**
 * Two texts made from the same one, put together. Where both changed the same lines, `mine` has my lines and `theirs`
 * the others; everywhere else the two are equal and hold both changes.
 */
export function mergeText(base: string, mine: string, theirs: string): { mine: string; theirs: string; clashes: Clash[] } {
  const old = base.split('\n');
  const left = [changes(old, mine.split('\n')), changes(old, theirs.split('\n'))];
  const out: [string[], string[]] = [[], []];
  const clashes: Clash[] = [];
  let at = 0;
  // How many lines `theirs` has more than the old text, up to here
  let shift = 0;
  while (left[0].length || left[1].length) {
    const side = !left[1].length || (left[0].length && left[0][0].start <= left[1][0].start) ? 0 : 1;
    const first = left[side].shift()!;
    const taken: [Change[], Change[]] = [[], []];
    taken[side].push(first);
    // The part grows as long as a change of either side touches one of the other
    for (let grown = true; grown; ) {
      grown = false;
      for (const i of [0, 1] as const) {
        while (left[i].length && taken[1 - i].some((other) => touch(left[i][0], other))) {
          taken[i].push(left[i].shift()!);
          grown = true;
        }
      }
    }
    const both = [...taken[0], ...taken[1]];
    const start = Math.min(...both.map((c) => c.start));
    const end = Math.max(...both.map((c) => c.end));
    const [my, their] = taken.map((list) => {
      const lines: string[] = [];
      let from = start;
      for (const c of list) {
        for (; from < c.start; from++) lines.push(old[from]);
        for (const line of c.lines) lines.push(line);
        from = c.end;
      }
      for (; from < end; from++) lines.push(old[from]);
      return lines;
    });
    const same = my.length === their.length && my.every((line, i) => line === their[i]);
    const clash = !same && taken[0].length > 0 && taken[1].length > 0;
    if (clash) clashes.push({ line: start + shift + 1, mine: my.join('\n'), theirs: their.join('\n') });
    for (const i of [0, 1] as const) {
      for (let line = at; line < start; line++) out[i].push(old[line]);
      for (const line of clash ? [my, their][i] : taken[0].length ? my : their) out[i].push(line);
    }
    if (taken[1].length) shift += their.length - (end - start);
    at = end;
  }
  const [a, b] = out.map((lines) => [...lines, ...old.slice(at)].join('\n'));
  return { mine: a, theirs: b, clashes };
}
