// Several elements selected at once. The first one is the main one: its properties are shown.

export interface Selection {
  main: number;
  ids: number[];
}

/** Cmd+click or Ctrl+click: adds the element, or takes it out. The last one stays. */
export function toggled({ main, ids }: Selection, id: number): Selection {
  if (!ids.includes(id)) return { main, ids: [...ids, id] };
  const left = ids.filter((one) => one !== id);
  return left.length ? { main: left.includes(main) ? main : left[0], ids: left } : { main, ids };
}

/** Shift+click: every row from the main element to this one, in the order on screen */
export function ranged(main: number, id: number, rows: number[]): Selection {
  const [from, to] = [rows.indexOf(main), rows.indexOf(id)];
  if (from < 0 || to < 0) return { main: id, ids: [id] };
  const between = rows.slice(Math.min(from, to), Math.max(from, to) + 1);
  return { main, ids: [main, ...between.filter((one) => one !== main)] };
}
