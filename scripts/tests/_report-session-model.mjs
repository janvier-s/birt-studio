// The rules of docs/specs/REPORT_LIFECYCLE.md, as a pure function. A model for now: the app does not use it yet.
// Phase 2 moves it to web/src/lib/report-session.ts, and 111-report-session.test.mjs then tests that file.

/** `aside`: XML of this window that a change made elsewhere has replaced, until the user takes it back or drops it */
export const typed = (doc) => doc.drafts.length > 0 || doc.xmlTyped || doc.aside.length > 0;
export const dirty = (doc) => typed(doc) || doc.snapshot.needsSave;
/** What this window believes is open in the engine: an open or a close is refused when it is something else */
export const expected = ({ doc }) => (!doc || doc.owner === 'gone' ? null : doc.owner === 'here' ? doc.path : doc.owner.other);
/** The engine lost these unsaved edits, or may lose them: this window may have the only copy */
const onlyCopy = (doc) => doc.atRisk && doc.snapshot.needsSave;

export const START = { engine: 'starting', doc: null, task: null, ask: null, stale: false, follow: false, ids: 0, rev: 0, message: '' };

/** Another report: everything that belonged to the one before goes with it. `run`: the number of the start of the engine */
const fresh = (s, snapshot) => ({
  ...s, ids: s.ids + 1, engine: 'up', ask: null, message: '',
  doc: {
    visit: s.ids + 1, path: snapshot.path, run: snapshot.run, snapshot, owner: 'here', atRisk: false, restarted: false,
    drafts: [], xmlTyped: false, aside: [], typedSeq: 0, question: null,
  },
});
const put = (s, doc) => ({ ...s, doc: { ...s.doc, ...doc } });
/** The report may leave: nothing is only here, or it is the very text the user agreed to lose */
const mayGo = (doc, { agreed, xml }) => (!typed(doc) || doc.typedSeq === agreed) && (!onlyCopy(doc) || doc.snapshot.xml === xml);
/** One task at a time. Its answer is known by its number */
const begin = (s, task) => ({ ...s, ids: s.ids + 1, ask: null, message: '', task: { ...task, id: s.ids + 1 } });
/** To open or close. `xml` is the unsaved text of the engine that the user agreed to lose */
const leaving = (s, next, xml) => begin(s, { kind: 'leave', next, xml, agreed: s.doc?.typedSeq, expected: expected(s) });
/** Mine again: unsaved edits that the engine lost are offered back, as text */
const again = (s, snapshot) => {
  const { doc } = s;
  const lost = onlyCopy(doc) && doc.snapshot.xml !== snapshot.xml ? [doc.snapshot.xml] : [];
  return put(s, { snapshot, owner: 'here', atRisk: false, restarted: false, question: null, aside: [...doc.aside, ...lost] });
};

/** Two answers crossed: the first to come is the newer one */
const older = (snapshot, than) => than && snapshot.path === than.path && snapshot.run === than.run && snapshot.n < than.n;
/** Its new content. A late request can only drop the edits it was sent with: once the content changed, that risk is over */
const accept = (s, snapshot) => {
  const { atRisk, run, snapshot: old } = s.doc;
  if (older(snapshot, old)) return s;
  if (snapshot.run < run) return put(s, { snapshot }); // an edit made before the engine started again: still at risk
  return atRisk && old.xml !== snapshot.xml ? again(s, snapshot) : put(s, { snapshot, atRisk: atRisk && snapshot.needsSave });
};

/** What the engine says is only good if nothing moved since it was asked */
export function reduce(s, e) {
  // The engine started again: what it had, and did not save, is only here
  const run = e.run ?? e.snapshot?.run;
  const known = s.doc && run > s.doc.run ? put(s, { run, atRisk: true, restarted: true }) : s;
  const next = step(known, e);
  const moved = next.task !== s.task || next.doc?.snapshot !== s.doc?.snapshot || next.doc?.owner !== s.doc?.owner;
  return moved ? { ...next, rev: s.rev + 1 } : next;
}

function step(s, e) {
  const { doc, task, ask } = s;
  const late = { ...s, stale: true };
  const mine = task && e.id === task.id;
  const done = { ...s, task: null };
  switch (e.type) {
    case 'connect': return task || doc ? s : begin({ ...s, engine: 'starting' }, { kind: 'start' });
    case 'leave':
      if ((task && task.kind !== 'start') || typeof doc?.owner === 'object' || (e.next.close && !doc)) return s;
      // The button already said what is lost, about the report of that moment
      if (e.agreed) return e.visit === doc?.visit ? leaving(s, e.next, doc?.snapshot.xml) : s;
      return doc && dirty(doc) ? { ...done, ask: { kind: 'leave', next: e.next } } : leaving(s, e.next);
    case 'discard':
      if (task) return s;
      if (ask?.kind === 'leave') return leaving(s, ask.next, doc.snapshot.xml);
      if (ask?.kind === 'other') return begin(s, { kind: 'leave', next: { open: doc.path }, keep: true, xml: ask.xml, expected: ask.path });
      return s;
    case 'saveOther': // The other report is saved first, in the same task
      if (task || ask?.kind !== 'other') return s;
      return begin(s, { kind: 'leave', next: { open: doc.path }, keep: true, save: true, expected: ask.path });
    case 'cancel': return task ? s : { ...s, ask: null };
    case 'back':
      if (!doc || task || doc.owner === 'here') return s;
      return begin(s, { kind: 'leave', next: { open: doc.path }, keep: true, expected: expected(s) });
    case 'show': return task || typeof doc?.owner !== 'object' ? s : begin(s, { kind: 'show', agreed: doc.typedSeq, xml: doc.snapshot.xml });
    case 'save': {
      if (!doc || task || doc.owner !== 'here') return s;
      const { next, target, disk, version } = ask ?? {};
      return begin(s, { kind: 'save', next, target: e.target ?? target, disk, version: e.version ?? version });
    }
    case 'typed': return e.visit !== doc?.visit ? s : put(s, { ...e.change, typedSeq: doc.typedSeq + 1 });
    // Moved, not typed: what the user agreed to lose stays the same
    case 'aside': return e.visit !== doc?.visit ? s : put(s, { xmlTyped: false, aside: [...doc.aside, e.text] });
    case 'applied': return e.visit !== doc?.visit ? s : put(s, { drafts: doc.drafts.filter((draft) => draft !== e.draft) });
    case 'edited': return e.visit !== doc?.visit || e.snapshot.path !== doc.path ? late : accept(s, e.snapshot);
    case 'question': return e.visit !== doc?.visit ? s : put(s, { question: e.question });
    case 'opened': { // also what `show` read, and what a start found
      if (!mine) return late;
      const snapshot = older(e.snapshot, doc?.snapshot) ? doc.snapshot : e.snapshot;
      if (!doc) return fresh(done, snapshot);
      if (snapshot.path === doc.path && (task.keep || !mayGo(doc, task))) return again(done, snapshot);
      return mayGo(doc, task) ? fresh(done, snapshot) : put(done, { owner: { other: snapshot.path }, question: null });
    }
    case 'closed': // also a start that found nothing
      if (!mine) return late;
      return !doc || mayGo(doc, task) ? { ...done, engine: 'up', doc: null } : put(done, { owner: 'gone', question: null });
    case 'failed': { // `late`: the engine may still do it, so unsaved edits are not safe there any more
      if (!mine) return s;
      const kept = e.late && doc ? put(done, { atRisk: true }) : done;
      return { ...kept, engine: task.kind === 'start' ? (e.down ? 'down' : 'up') : s.engine, stale: !e.down, message: e.message };
    }
    case 'refused': { // The engine has another report, or other edits: `snapshot` is what it has now
      if (!mine) return late;
      const { snapshot: now } = e;
      if (!now) return !doc ? done : mayGo(doc, task) ? { ...done, doc: null } : put(done, { owner: 'gone', question: null });
      const wanted = now.path === task.next.open;
      if (!doc || (wanted && now.path !== doc.path && mayGo(doc, task))) {
        const found = fresh(done, now);
        return !wanted && now.needsSave ? { ...found, ask: { kind: 'leave', next: task.next } } : found;
      }
      if (now.path !== doc.path) {
        const taken = put(done, { owner: { other: now.path }, question: null });
        return task.keep && now.needsSave ? { ...taken, ask: { kind: 'other', path: now.path, xml: now.xml } } : taken;
      }
      if (task.keep) return again(done, now);
      const same = doc.restarted ? again(done, now) : put(accept(done, now), { owner: 'here' });
      return dirty(same.doc) ? { ...same, ask: { kind: 'leave', next: task.next } } : same;
    }
    case 'conflict': { // `overwrite` brings a revision of the file, `version` a choice to make: each keeps the other
      const { next, target, disk, version } = task ?? {};
      return mine ? { ...done, ask: { kind: e.kind, next, target, disk: e.disk ?? disk, version } } : s;
    }
    case 'saved': // A new name is still the same report. The next look says whether the engine had our edits
      return mine ? { ...put(done, { path: e.path }), stale: true } : late;
    case 'event': return { ...late, follow: s.follow || !!e.follow };
    case 'look': return { ...s, stale: false, follow: false };
    case 'unread': return { ...s, follow: s.follow || !!e.follow }; // No answer says nothing about the report
    case 'seen': { // What the engine has open now
      if (task || e.rev !== s.rev) return { ...late, follow: s.follow || !!e.follow };
      const { snapshot } = e;
      if (!doc) return snapshot && e.follow ? fresh(s, snapshot) : s;
      if (!snapshot) {
        if (doc.owner === 'gone') return s;
        return typed(doc) || onlyCopy(doc) || doc.restarted ? put({ ...s, ask: null }, { owner: 'gone', question: null }) : { ...s, doc: null, ask: null };
      }
      if (snapshot.path === doc.path) {
        const free = ask?.kind === 'other' ? { ...s, ask: null } : s;
        return doc.owner === 'here' && !doc.restarted ? accept(free, snapshot) : again(free, snapshot);
      }
      if (e.follow && doc.owner === 'here' && !typed(doc) && !onlyCopy(doc)) return fresh(s, snapshot);
      // The question about the other report stays until its answer
      return put(ask?.kind === 'other' ? s : { ...s, ask: null }, { owner: { other: snapshot.path }, question: null });
    }
    default: throw new Error(e.type);
  }
}
