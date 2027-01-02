// What an answer of the AI changed in the report: in words, before and after, and the way back.
import { createHash } from 'node:crypto';
import { compareElements, propertiesChanged } from './version-summary.mjs';

const MAX_ITEMS = 60;
const MAX_PROPERTIES = 12;
const MAX_TURNS = 20;

/** The name Git gives to a text, as the page computes it (web/src/lib/versions.ts) */
export function blobOf(text) {
  const data = Buffer.from(text);
  return createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
}

/**
 * One line for each element: { what, id, type, name, extension?, slot?, properties? }. `other`: the text is not the same but no
 * element is; `sizes`: too large to be read.
 */
export function describeChanges(before, after) {
  if (before === after) return { items: [], more: 0 };
  const found = compareElements(before, after);
  if (found.sizes) return { items: [], more: 0, sizes: found.sizes };
  const { old, now, added, removed, changed, moved } = found;
  const about = (what, e) => ({ what, id: Number(e.id), type: e.type, name: e.name || e.label, ...(e.extension && { extension: e.extension }), ...slotOf(e) });
  // A row or a cell has no name: the part of the table tells it apart
  const slotOf = (e) => {
    if (e.type !== 'Row' && e.type !== 'Cell') return {};
    const slot = e.slot ?? (now.get(e.parent) ?? old.get(e.parent))?.slot;
    return slot ? { slot } : {};
  };
  const items = [
    ...changed.map((e) => {
      const properties = propertiesChanged(old.get(e.id), e);
      const more = properties.length - MAX_PROPERTIES;
      return { ...about('changed', e), properties: properties.slice(0, MAX_PROPERTIES), ...(more > 0 && { more }) };
    }),
    ...added.map((e) => about('added', e)),
    ...removed.map((e) => about('removed', e)),
    ...moved.map((e) => about('moved', e)),
  ];
  return { items: items.slice(0, MAX_ITEMS), more: Math.max(0, items.length - MAX_ITEMS), ...(!items.length && { other: true }) };
}

const refuse = (code, message) => Object.assign(new Error(message), { code });

/**
 * The last answers that changed the report. `alone(work)`: with no other change of the report meanwhile (ai-gate.mjs);
 * `report()`: as it is now; `apply(path, xml, baseRevision)`: puts a text in its place, as an edit that can be undone.
 */
export function createTurnChanges({ alone, report, apply }) {
  const turns = new Map(); // turnId -> runs

  /** The card for the page, or null when the report is as it was. */
  function add(turnId, runs) {
    const real = runs.filter((run) => run.before !== run.after);
    if (!real.length) return null;
    // The AI undid its own work
    if (real.length === 1 || real.every((run, i) => !i || run.before === real[i - 1].after)) {
      if (real[0].before === real.at(-1).after && real[0].path === real.at(-1).path) return null;
    }
    turns.set(turnId, real);
    while (turns.size > MAX_TURNS) turns.delete(turns.keys().next().value);
    const parts = real.map((run) => describeChanges(run.before, run.after));
    return {
      turnId,
      path: real[0].path,
      before: blobOf(real[0].before),
      after: blobOf(real.at(-1).after),
      // Someone else changed the report between two changes of the AI, or it was saved under another name
      mixed: real.length > 1 || Boolean(real[0].savedAs),
      items: parts.flatMap((part) => part.items),
      more: parts.reduce((sum, part) => sum + part.more, 0),
      ...(parts.some((part) => part.sizes) && { large: true }),
      ...(parts.some((part) => part.other) && { other: true }),
    };
  }

  function runsOf(turnId) {
    const runs = turns.get(turnId);
    if (!runs) throw refuse('GONE', 'BIRT Studio no longer keeps the changes of this answer.');
    return runs;
  }

  /**
   * Puts the report back as it was before the answer. Only when it is still exactly as the answer left it: anything else
   * would take away the work of the user, or of a later answer.
   */
  const revert = (turnId) => alone(async () => {
    const runs = runsOf(turnId);
    if (runs.length > 1 || runs[0].savedAs) throw refuse('MIXED', 'The report was also changed by someone else during this answer.');
    const [{ path, before, after }] = runs;
    const now = await report();
    if (now.path !== path) throw refuse('OTHER_REPORT', 'Another report is open now.');
    if (now.xml !== after) throw refuse('CHANGED_SINCE', 'The report changed after this answer.');
    return apply(path, before, now.revision);
  });

  const comparison = (turnId) => runsOf(turnId).map(({ before, after }) => ({ before, after }));

  return { add, revert, comparison };
}
