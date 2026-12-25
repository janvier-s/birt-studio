// Keeps the open edit form of a list entry (a hide rule, an action, a format) pointed at the right entry while the
// report changes under it, and tells when a value is worth committing.

export interface StructEditState {
  index: number;
  /** The entry as the report had it when the form last synced */
  base: Record<string, string>;
  /** The form values, including the text being typed */
  item: Record<string, string>;
  /** The number of entries when editing started: a different count means the list was added to or removed from */
  count: number;
}

/**
 * An in-place edit of the same entry (the count is unchanged) is followed, keeping the fields the user is still
 * typing. A removal or an insertion changes the count and would shift the indexes, so the form is closed rather than
 * left editing the wrong entry.
 */
export function reconcileStructEdit(
  items: Record<string, string>[],
  editing: StructEditState | null,
): StructEditState | null {
  if (!editing) return null;
  if (items.length !== editing.count) return null;
  const current = items[editing.index];
  if (!current) return null;
  if (JSON.stringify(current) === JSON.stringify(editing.base)) return editing;
  // Followed in place: adopt the entry as the report now has it, but keep the fields changed in the form
  const typed = Object.fromEntries(
    Object.entries(editing.item).filter(([key, val]) => val !== (editing.base[key] ?? '')),
  );
  return { index: editing.index, base: current, item: { ...current, ...typed }, count: editing.count };
}

/** A value is worth committing only when it differs from the one the report already has. */
export function hasChanged(draft: string, current: string): boolean {
  return draft !== current;
}
