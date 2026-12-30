// The rules for opening, saving, closing and switching reports, played in any order: docs/specs/REPORT_LIFECYCLE.md.
// The flows of the app itself are 8, 11 to 16 and 40 to 93 in tests-e2e.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dirty, expected, holdSession, mustChoose, onlyHere, reduce, START, typed } from '../../web/src/lib/report-session.ts';

const snap = (path, needsSave = false, xml = path) => ({ path, xml, needsSave });
/** A report on screen */
const shown = (path = 'A', needsSave = false) => {
  const asked = reduce(START, { type: 'leave', next: { open: path } });
  return reduce(asked, { type: 'opened', id: asked.task.id, snapshot: snap(path, needsSave) });
};
const type = (state, text = 'typed') => reduce(state, { type: 'typed', visit: state.doc.visit, change: { drafts: [...state.doc.drafts, text] } });
const leave = (state, next = { open: 'B' }) => reduce(state, { type: 'leave', next });

test('text typed while a report opens or closes stays', () => {
  let state = type(leave(shown()));
  state = reduce(state, { type: 'opened', id: state.task.id, snapshot: snap('B') });
  assert.deepEqual([state.doc.snapshot.path, state.doc.owner, state.doc.drafts], ['A', { other: 'B', why: 'typed' }, ['typed']]);
  state = type(leave(shown(), { close: true }));
  state = reduce(state, { type: 'closed', id: state.task.id });
  assert.deepEqual([state.doc.owner, state.doc.drafts], [{ other: null, why: 'typed' }, ['typed']]);
});

test('discarding covers the text of that moment only', () => {
  const asked = leave(type(shown()));
  assert.equal(asked.ask.kind, 'leave');
  const going = reduce(asked, { type: 'discard' });
  const opened = { type: 'opened', id: going.task.id, snapshot: snap('B') };
  assert.equal(reduce(going, opened).doc.snapshot.path, 'B');
  assert.deepEqual(reduce(type(going, 'later'), opened).doc.drafts, ['typed', 'later']);
});

test('a late answer, or a question, about the report of before is dropped', () => {
  const first = shown();
  const asked = leave(first);
  const second = reduce(asked, { type: 'opened', id: asked.task.id, snapshot: snap('B') });
  const { visit } = first.doc;
  assert.equal(reduce(second, { type: 'edited', visit, snapshot: snap('A', true) }).doc, second.doc);
  assert.equal(reduce(second, { type: 'view', visit, change: { deleteAsk: 7 } }).doc.deleteAsk, null);
});

test('an old read, or an edit of before, makes the window ask the engine again', () => {
  const state = shown();
  const edited = reduce(state, { type: 'edited', visit: state.doc.visit, snapshot: snap('A', true, 'edited') });
  const read = reduce(edited, { type: 'seen', rev: state.rev, snapshot: snap('A') });
  assert.deepEqual([read.doc.snapshot.xml, read.stale], ['edited', true]);
  const other = reduce(state, { type: 'edited', visit: state.doc.visit - 1, snapshot: snap('A', true, 'late') });
  assert.deepEqual([other.doc.snapshot.xml, other.stale], ['A', true]);
});

test('a late save reply leaves the next edit recoverable after an engine crash', () => {
  const saving = reduce(shown('A', true), { type: 'save' });
  const snapshot = { ...snap('A', true, 'later'), revision: 'r2' };
  const edited = reduce(saving, { type: 'edited', visit: saving.doc.visit, snapshot });
  const reply = (revision) => reduce(edited, { type: 'saved', id: saving.task.id, path: 'A', revision });
  assert.equal(dirty(reply('r2').doc), false);
  const late = reply('r1');
  assert.equal(dirty(late.doc), true);
  const crashed = reduce(late, { type: 'seen', rev: late.rev, snapshot: null, closed: false });
  assert.ok(onlyHere(crashed.doc));
  const reopened = reduce(crashed, { type: 'seen', rev: crashed.rev, snapshot: snap('A') });
  assert.equal(reopened.doc.snapshot.xml, 'later');
});

test('one task at a time, and a refused overwrite forgets the destination', () => {
  const saving = reduce(leave(shown('A', true)), { type: 'save', answer: true });
  assert.deepEqual([saving.task.kind, saving.task.next, saving.ask], ['save', { open: 'B' }, null]);
  assert.equal(reduce(saving, { type: 'save' }), saving);
  assert.equal(leave(saving, { close: true }), saving);
  const conflict = reduce(saving, { type: 'conflict', id: saving.task.id, ask: { kind: 'overwrite', disk: 'r1' } });
  assert.deepEqual([conflict.ask.kind, conflict.ask.disk, conflict.ask.next], ['overwrite', 'r1', { open: 'B' }]);
  assert.equal(reduce(reduce(conflict, { type: 'cancel' }), { type: 'save' }).task.next, undefined);
});

test('after a close elsewhere, another report opens; back to mine keeps the text', () => {
  const typing = type(shown());
  const gone = reduce(typing, { type: 'seen', rev: typing.rev, snapshot: null, closed: true });
  assert.equal(expected(gone), null);
  const back = reduce(gone, { type: 'back' });
  const mine = reduce(back, { type: 'opened', id: back.task.id, snapshot: snap('A') });
  assert.deepEqual([mine.doc.owner, mine.doc.drafts, mine.doc.visit], ['here', ['typed'], typing.doc.visit]);
});

test('a start that finds a report open shows it, without a question', () => {
  const state = leave(START, { open: 'A' });
  const found = reduce(state, { type: 'refused', id: state.task.id, snapshot: snap('A', true) });
  assert.deepEqual([found.doc.snapshot.path, found.ask], ['A', null]);
});

test('Save As keeps its name, its revision and its version through both questions', () => {
  let state = reduce(shown(), { type: 'save', target: 'S' });
  state = reduce(state, { type: 'conflict', id: state.task.id, ask: { kind: 'overwrite', disk: 'r1' } });
  // A plain save, with the keys, is not a yes
  assert.equal(reduce(state, { type: 'save' }).task.disk, undefined);
  state = reduce(state, { type: 'save', answer: true });
  state = reduce(state, { type: 'conflict', id: state.task.id, ask: { kind: 'version' } });
  state = reduce(state, { type: 'save', answer: true, version: 'raise' });
  const { target, disk, version } = state.task;
  assert.deepEqual([target, disk, version], ['S', 'r1', 'raise']);
});

test('closed in another window: gone without typed text, and its unsaved edits were given up there', () => {
  const edited = shown('A', true);
  assert.equal(reduce(edited, { type: 'unread' }).doc, edited.doc);
  assert.equal(reduce(edited, { type: 'seen', rev: edited.rev, snapshot: null, closed: true }).doc, null);
  const typing = type(edited);
  const { doc } = reduce(typing, { type: 'seen', rev: typing.rev, snapshot: null, closed: true });
  assert.deepEqual([doc.owner, doc.snapshot.needsSave, doc.drafts], [{ other: null, why: 'elsewhere' }, false, ['typed']]);
});

test('an engine that starts again takes nothing from the screen', () => {
  const see = (state, snapshot, more) => reduce(state, { type: 'seen', rev: state.rev, snapshot, closed: false, ...more });
  const clean = see(shown('A'), null);
  assert.deepEqual([clean.doc.snapshot.path, clean.doc.owner], ['A', { other: null, why: 'engine' }]);
  assert.equal(see(clean, snap('A')).doc.owner, 'here');
  // With unsaved edits: whatever is opened or closed there later, until the user decides
  let state = see(shown('A', true), null);
  for (const [snapshot, more] of [[snap('B'), { follow: true }], [snap('A', false, 'on disk')], [null, { closed: true }]]) {
    state = see(state, snapshot, more);
    assert.deepEqual([state.doc.snapshot.xml, onlyHere(state.doc)], ['A', true]);
  }
  assert.equal(leave(state).ask.kind, 'leave');
  const back = reduce(state, { type: 'back' });
  assert.equal(reduce(back, { type: 'opened', id: back.task.id, snapshot: snap('A', false, 'on disk') }).doc.snapshot.xml, 'on disk');
});

test('a button about the report of before closes nothing', () => {
  const state = shown('B');
  assert.equal(reduce(state, { type: 'leave', next: { close: true }, agreed: true, visit: state.doc.visit - 1 }), state);
});

test('typed text set aside after a discard is still agreed to', () => {
  const going = reduce(leave(type(shown())), { type: 'discard' });
  const moved = reduce(going, { type: 'moved', visit: going.doc.visit, change: { aside: ['typed'] } });
  assert.equal(reduce(moved, { type: 'opened', id: going.task.id, snapshot: snap('B') }).doc.snapshot.path, 'B');
});

test('showing the other report agrees to lose what was typed until then', () => {
  const typing = type(shown());
  const taken = reduce(typing, { type: 'seen', rev: typing.rev, snapshot: snap('B') });
  assert.equal(leave(taken, { open: 'C' }), taken, 'the choice comes first');
  const showing = reduce(taken, { type: 'show' });
  assert.equal(reduce(showing, { type: 'opened', id: showing.task.id, snapshot: snap('B') }).doc.snapshot.path, 'B');
  assert.deepEqual(reduce(type(showing, 'later'), { type: 'opened', id: showing.task.id, snapshot: snap('B') }).doc.drafts, ['typed', 'later']);
  // Mine was opened there again: nothing is lost for nothing
  assert.deepEqual(reduce(showing, { type: 'opened', id: showing.task.id, snapshot: snap('A') }).doc.drafts, ['typed']);
});

test('back to mine with nothing typed: the other report is shown when it has unsaved edits, and the question is about it', () => {
  let state = shown();
  state = reduce(state, { type: 'seen', rev: state.rev, snapshot: snap('B', true) });
  state = reduce(state, { type: 'back' });
  state = reduce(state, { type: 'refused', id: state.task.id, snapshot: snap('B', true) });
  assert.deepEqual([state.doc.snapshot.path, state.ask], ['B', { kind: 'leave', next: { open: 'A' } }]);
});

test('a question about a save goes away with its report', () => {
  let state = reduce(shown('A', true), { type: 'save' });
  state = reduce(state, { type: 'conflict', id: state.task.id, ask: { kind: 'overwrite', disk: 'r1' } });
  assert.equal(reduce(state, { type: 'seen', rev: state.rev, follow: true, snapshot: snap('B') }).ask, null);
  const typing = type(state);
  assert.equal(reduce(typing, { type: 'seen', rev: typing.rev, snapshot: snap('B') }).ask, null);
});

test('a form that waits gets its answer when the question is replaced, cancelled, switched or closed', () => {
  const ask = (answers) => ({ run: async () => answers.push('yes'), dropped: () => answers.push('no') });
  const go = (held, next, answer) => { held.send({ type: 'leave', next }); held.send({ type: answer, id: held.state.task.id, snapshot: snap(next.open) }); };
  for (const leaveIt of [
    (held) => go(held, { open: 'B' }, 'opened'),
    (held) => go(held, { close: true }, 'closed'),
    (held) => held.send({ type: 'view', visit: held.state.doc.visit, change: { renameAsk: null } }),
    (held) => held.send({ type: 'view', visit: held.state.doc.visit, change: { renameAsk: ask([]) } }),
  ]) {
    const held = holdSession(() => {});
    go(held, { open: 'A' }, 'opened');
    const answers = [];
    held.send({ type: 'view', visit: held.state.doc.visit, change: { renameAsk: ask(answers) } });
    held.send({ type: 'edited', visit: held.state.doc.visit, snapshot: snap('A') });
    assert.deepEqual(answers, []);
    leaveIt(held);
    assert.deepEqual(answers, ['no']);
  }
  const held = holdSession(() => {});
  assert.equal(held.send({ type: 'view', visit: 1, change: { renameAsk: ask([]) } }), false);
});

test('back to mine, past the unsaved edits of the other report', () => {
  const typing = type(shown());
  let state = reduce(typing, { type: 'seen', rev: typing.rev, snapshot: snap('B', true, 'theirs') });
  state = reduce(state, { type: 'back' });
  state = reduce(state, { type: 'refused', id: state.task.id, snapshot: snap('B', true, 'theirs') });
  assert.equal(state.ask.kind, 'other');
  state = reduce(state, { type: 'discard' });
  assert.deepEqual([state.task.xml, state.task.expected], ['theirs', 'B']);
  state = reduce(state, { type: 'opened', id: state.task.id, snapshot: snap('A') });
  assert.deepEqual([state.doc.owner, state.doc.drafts], ['here', ['typed']]);
});

test('reload from the disk: agreed by its button, asked again when more changed', () => {
  const edited = shown('A', true);
  const state = reduce(edited, { type: 'leave', next: { open: 'A' }, agreed: true, visit: edited.doc.visit });
  assert.equal(state.task.kind, 'leave');
  const more = reduce(state, { type: 'refused', id: state.task.id, snapshot: snap('A', true, 'more') });
  assert.equal(more.ask.kind, 'leave');
});

// ---- In any order: a user, an engine shared with other windows, and a network that delays every request and answer ----

function random(seed) {
  let state = seed * 7919;
  return (n) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * n);
  };
}
const refuse = (code, detail) => Object.assign(new Error(code), { code, detail });

/** The checks of the daemon: ReportRoutes.java */
function createEngine(rnd) {
  const disk = { A: 'a', B: 'b', C: 'c' };
  let path = null, xml = '', saved = '';
  const only = (wanted) => { if (wanted !== path) throw refuse('REPORT_CHANGED'); };
  let closed = false;
  const drop = (discard) => { if (path && xml !== saved && discard !== xml) throw refuse('UNSAVED'); };
  const read = () => path && { path, xml, revision: xml, needsSave: xml !== saved };
  return {
    read,
    disk,
    shaky: true,
    has: (text) => [xml, ...Object.values(disk)].some((copy) => copy.startsWith(text)),
    open(wanted, before, discard) {
      only(before);
      drop(discard);
      if (rnd(12) === 0) throw refuse('BROKEN');
      path = wanted;
      closed = false;
      xml = saved = disk[wanted];
      return read();
    },
    close(wanted, discard) {
      only(wanted);
      drop(discard);
      path = null;
      closed = true;
      xml = saved = '';
    },
    /** Nobody closed the report, and its unsaved edits are gone from the engine */
    restart() {
      path = null;
      xml = saved = '';
      closed = false;
    },
    look() {
      if (this.shaky && rnd(15) === 0) throw refuse('NO_ANSWER');
      return { snapshot: read(), closed };
    },
    edit(wanted, text) {
      only(wanted);
      xml += text;
      return read();
    },
    save(wanted, revision, name, version) {
      only(wanted);
      const target = name ?? path;
      if (disk[target] !== undefined && (name ? name !== path : disk[path] !== saved) && revision !== disk[target]) throw refuse('OVERWRITE', disk[target]);
      if (path === 'B' && !version) throw refuse('VERSION');
      path = name ?? path;
      disk[path] = saved = xml;
      return { path, revision: saved };
    },
  };
}

async function game(seed) {
  const rnd = random(seed);
  const engine = createEngine(rnd);
  const waiting = []; // requests and answers on their way
  const call = (work) => new Promise((resolve, reject) => waiting.push(() => {
    let done;
    try {
      const result = work();
      done = () => resolve(result);
    } catch (err) {
      done = () => reject(err);
    }
    waiting.push(done);
  }));

  let state = START, looking = false, count = 0, lost = null;
  const mayGo = new Set(); // text the user agreed to lose, or that is in the report
  const mayDrop = new Set(); // unsaved edits that somebody agreed to lose
  const droppedElsewhere = []; // the same choice, made in another window
  const log = [];
  function send(event) {
    const before = state;
    state = reduce(before, event);
    log.push(`${JSON.stringify(event)} -> ${JSON.stringify({ path: state.doc?.snapshot.path, owner: state.doc?.owner, drafts: state.doc?.drafts, task: state.task?.kind, ask: state.ask?.kind })}`);
    // Unsaved edits this window knew, and that are nowhere now
    const old = before.doc?.snapshot;
    if (state !== before && (['show', 'back'].includes(event.type) || event.agreed || (event.type === 'discard' && before.ask?.kind === 'leave'))) mayDrop.add(old.xml);
    const here = state.doc ? [state.doc.snapshot.xml, ...state.doc.aside] : [];
    if (old?.needsSave && ![...mayDrop].some((xml) => xml.startsWith(old.xml)) && !here.some((xml) => xml.startsWith(old.xml)) && !engine.has(old.xml) && !droppedElsewhere.some((xml) => xml.startsWith(old.xml))) lost ??= old.xml;
    const texts = before.doc?.drafts ?? [];
    if ((event.type === 'show' || event.agreed || (event.type === 'discard' && before.ask?.kind === 'leave')) && state !== before) texts.forEach((text) => mayGo.add(text));
    if (event.type === 'moved') mayGo.add(event.applied);
    lost ??= texts.find((text) => !state.doc?.drafts.includes(text) && !mayGo.has(text)) ?? null;
    if (state.stale && !state.task && !looking) void look();
    return state !== before;
  }
  async function look() {
    looking = true;
    const { rev, follow } = state;
    send({ type: 'look' });
    const found = await call(() => engine.look()).catch(() => null);
    looking = false;
    send(found ? { type: 'seen', rev, follow, ...found } : { type: 'unread', follow });
  }
  const edits = new Set();
  async function leaveNow(again = true) {
    const { task, doc } = state;
    const { id, next } = task;
    await Promise.allSettled([...edits]);
    try {
      if (next.close) {
        await call(() => task.expected && engine.close(task.expected, task.xml));
        send({ type: 'closed', id });
      } else {
        if (task.save) await call(() => engine.save(task.expected, undefined, undefined, 'raise'));
        const snapshot = await call(() => engine.open(next.open, task.expected, task.xml));
        send({ type: 'opened', id, snapshot });
      }
    } catch (err) {
      if (['BROKEN', 'OVERWRITE'].includes(err.code)) return void send({ type: 'failed', id, message: err.code });
      const found = await call(() => engine.look()).catch(() => null);
      if (!found) return void send({ type: 'failed', id, message: 'NO_ANSWER' });
      send({ type: 'refused', id, ...found });
      // Nothing to ask about: the same request, once more
      if (again && !task.keep && !state.ask && !state.task && state.doc && (next.close || state.doc.snapshot.path !== next.open)) await go(next, false);
    }
  }
  async function go(next, again, agreed) {
    if (send({ type: 'leave', next, agreed, visit: state.doc?.visit }) && state.task) await leaveNow(again);
  }
  const user = {
    type: () => state.doc && send({ type: 'typed', visit: state.doc.visit, change: { drafts: [...state.doc.drafts, `t${++count}`] } }),
    async edit() {
      const { doc, ask } = state;
      if (doc?.owner !== 'here' || ask) return;
      const edit = call(() => engine.edit(doc.snapshot.path, `+e${++count}`));
      edits.add(edit);
      const snapshot = await edit.catch(() => null);
      edits.delete(edit);
      if (snapshot) send({ type: 'edited', visit: doc.visit, snapshot });
    },
    open: () => go({ open: 'ABC'[rnd(3)] }),
    close: () => go({ close: true }),
    reload: () => state.doc?.owner === 'here' && go({ open: state.doc.snapshot.path }, true, true),
    cancel: () => send({ type: 'cancel' }),
    async discard() { if (send({ type: 'discard' })) await leaveNow(); },
    async back() { if (send({ type: 'back' })) await leaveNow(); },
    async saveOther() { if (send({ type: 'saveOther' })) await leaveNow(); },
    async show() {
      if (!send({ type: 'show' })) return;
      const { id } = state.task;
      const found = await call(() => engine.look()).catch(() => null);
      if (!found) return void send({ type: 'failed', id, message: 'NO_ANSWER' });
      send({ type: found.snapshot ? 'opened' : 'closed', id, ...found });
    },
    async save() {
      if (!send({ type: 'save', answer: rnd(4) > 0, target: !state.ask && rnd(3) === 0 ? 'ABCS'[rnd(4)] : undefined, version: state.ask?.kind === 'version' ? 'raise' : undefined })) return;
      const { task: { id, next, target, disk, version }, doc: { visit, snapshot: { path }, drafts } } = state;
      await Promise.allSettled([...edits]);
      try {
        for (const draft of drafts) {
          if (rnd(8) === 0) continue; // changed elsewhere since: the user must choose
          const snapshot = await call(() => engine.edit(path, `+${draft}`));
          send({ type: 'moved', visit, applied: draft, change: { drafts: state.doc?.drafts.filter((one) => one !== draft) } });
          send({ type: 'edited', visit, snapshot });
        }
        send({ type: 'saved', id, ...await call(() => engine.save(path, disk, target, version)) });
        // Text typed during the save, or left out of it: the report stays
        if (next && state.doc?.visit === visit && !dirty(state.doc)) {
          const snapshot = await call(engine.read);
          if (snapshot) send({ type: 'edited', visit, snapshot });
          await go(next);
        }
      } catch (err) {
        if (err.code === 'OVERWRITE') send({ type: 'conflict', id, ask: { kind: 'overwrite', disk: err.detail } });
        else if (err.code === 'VERSION') send({ type: 'conflict', id, ask: { kind: 'version' } });
        else send({ type: 'failed', id, message: err.code });
      }
    },
    /** The page stops waiting. The engine may still do the work */
    giveUp: () => state.task && rnd(4) === 0 && send({ type: 'failed', id: state.task.id, message: 'TIME' }),
  };
  const tell = (follow) => waiting.push(() => send({ type: 'event', follow }));
  const others = {
    open() {
      const now = engine.read();
      try {
        droppedElsewhere.push(now?.xml ?? '');
        engine.open('ABC'[rnd(3)], now?.path ?? null, now?.xml);
        tell();
      } catch { /* it stays on the one before */ }
    },
    edit() {
      const now = engine.read();
      if (now) engine.edit(now.path, `+w${++count}`);
      if (now) tell(true);
    },
    close() {
      const now = engine.read();
      if (!now || rnd(3)) return;
      droppedElsewhere.push(now.xml);
      engine.close(now.path, now.xml);
      tell();
    },
    /** Edits lost before this window knows of it are out of reach: it can read another report, or the file, first */
    restart() {
      if (rnd(3)) return;
      droppedElsewhere.push(engine.read()?.xml ?? '');
      engine.restart();
      tell();
    },
    write: () => { engine.disk['ABC'[rnd(3)]] += `+d${++count}`; },
  };
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  async function deliver(n) {
    while (n-- > 0 && waiting.length) {
      waiting.splice(rnd(waiting.length), 1)[0]();
      await tick();
    }
  }
  const rest = async () => { while (waiting.length) await deliver(50); };
  const one = (list) => Object.values(list)[rnd(Object.keys(list).length)]();
  const story = () => `game ${seed}\n${log.slice(-15).join('\n')}`;

  for (let i = 0; i < 25; i++) {
    const turn = rnd(10);
    if (turn < 5) void one(user);
    else if (turn < 6) one(others);
    else await deliver(1 + rnd(3));
    await tick();
  }
  await rest();
  // A read that failed is made again later
  engine.shaky = false;
  send({ type: 'event' });
  await rest();
  assert.equal(lost, null, `typed text or an unsaved edit gone: ${lost}. ${story()}`);
  assert.equal(state.task, null, `a task never ends. ${story()}`);
  if (state.doc?.owner === 'here') assert.equal(state.doc.snapshot.xml, engine.read()?.xml, `not the report of the engine. ${story()}`);

  // Mine again, with its text
  if (state.doc && state.doc.owner !== 'here' && typed(state.doc) && rnd(2)) {
    const { drafts, visit } = state.doc;
    for (let i = 0; i < 12 && state.doc.owner !== 'here'; i++) {
      if (state.ask?.kind === 'other') void user.discard();
      else void user.back();
      await tick();
      await rest();
    }
    assert.deepEqual([state.doc.owner, state.doc.visit, state.doc.drafts], ['here', visit, drafts], `mine is not back. ${story()}`);
  }

  // From anywhere, the user can open a report
  const there = () => state.doc?.snapshot.path === 'C' && state.doc.owner === 'here' && !dirty(state.doc);
  for (let i = 0; i < 12 && !there(); i++) {
    if (state.ask?.kind === 'leave') void user.discard();
    else if (state.ask) user.cancel();
    else if (mustChoose(state.doc)) void user.show();
    else void go({ open: 'C' });
    await tick();
    await rest();
  }
  assert.ok(there(), `stuck. ${story()}`);
}

test('random games: no typed text or unsaved edit is lost, and the window is never stuck', async () => {
  for (let seed = 1; seed <= Number(process.env.GAMES ?? 5000); seed++) await game(seed);
});
