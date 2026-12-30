// Decides on every action an AI asks for. An agent only holds a random key, valid for one answer: the level, the
// report and the questions stay here.
import { hashOf, newSecret, sameSecret } from './studio-home.mjs';
import { READ_ONLY_TOOLS } from './ai-plan.mjs';
import { TOOL_CLASSES, cleanArguments, describeAction, hideSecrets } from './ai-permissions.mjs';

const RANK = { read: 0, ask: 1, apply: 2 };
const lowest = (a, b) => (RANK[a] <= RANK[b] ? a : b);
const REFUSED = 'The user refused this action. Do not try it again or another way: go on without it, and say so.';
const UNANSWERED = 'Nobody answered the question of BIRT Studio, so this action was refused. Go on without it, and say so.';
const ENDED = 'This key is no longer valid.';
const MAX_QUESTIONS = 5;
// It reads the documentation of the app only: no report needed, and nothing of the user in it
const DOCS_TOOL = 'birt_search_docs';

export class Refusal extends Error {
  constructor(message, status = 403) {
    super(message);
    this.status = status;
  }
}

/**
 * `tools`: definitions; `run(name, args)`: does the work; `report()`, `element(id)`, `selected()`, `workspace()`: read the
 * daemon; `settings()`: the levels now.
 */
export function createGate({ tools, run, report, element, selected, workspace, settings, mayWrite = () => false }) {
  const turns = new Map(); // key -> turn
  const questions = new Map(); // id -> { turn, always, settle }
  let last = Promise.resolve();

  const pageChanges = new Set();

  /** The AI checks the report and changes it in one go, with no change of the page in between: what was accepted is what runs. */
  function alone(work) {
    const done = last.then(async () => {
      while (pageChanges.size) await Promise.allSettled([...pageChanges]);
      return work();
    });
    last = done.catch(() => {});
    return done;
  }

  /** A change made by the user in the page. */
  async function fromPage(work) {
    for (let seen; seen !== last;) await (seen = last);
    const done = work();
    pageChanges.add(done);
    return done.finally(() => pageChanges.delete(done));
  }

  const levelOf = (turn) => {
    if (turn.mode === 'external') return settings().externalLevel;
    return turn.mode === 'report' ? lowest(turn.level, settings().reportLevel) : 'read';
  };

  /**
   * `emit(type, data)` reaches the page. The level can go down during the answer, never up. With the web: `only`, the
   * tools it may use; `clean(name, result)`, what it may see of a result; `same()`, the report and its connections are
   * still those the user answered about. `careful`: the web was used in this conversation, each change asks first.
   */
  function open({ mode, emit, waitMs, key = newSecret(), careful = false, only = null, clean = null, same = null }) {
    const turn = {
      key, mode, emit, waitMs, level: settings().reportLevel, reportPath: null, allowAll: false, ended: false, careful, only, clean, same, applied: [], refused: [],
      // What this answer did to the report: runs of changes with nobody else's in between
      runs: [], waited: 0,
    };
    turns.set(key, turn);
    return turn;
  }

  function end(turn) {
    if (!turn || turn.ended) return;
    turn.ended = true;
    turns.delete(turn.key);
    for (const q of [...questions.values()]) if (q.turn === turn) q.settle('ended');
  }

  function turnOf(key) {
    const turn = [...turns.values()].find((t) => sameSecret(t.key, key));
    if (!turn) throw new Refusal(ENDED, 401);
    // The agent runs, and has found its tools
    turn.onSeen?.();
    return turn;
  }

  const allowedTools = (turn) => {
    const known = tools.filter((t) => TOOL_CLASSES[t.name] && (!turn.only || turn.only.includes(t.name)));
    return levelOf(turn) === 'read' ? known.filter((t) => READ_ONLY_TOOLS.includes(t.name)) : known;
  };

  function ask(turn, question, signal) {
    const id = newSecret();
    return new Promise((resolve) => {
      const settle = (outcome) => {
        if (!questions.delete(id)) return;
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        turn.emit('approval-done', { id, outcome });
        resolve(outcome);
      };
      const cancel = () => settle('ended');
      const timer = setTimeout(() => settle('timeout'), turn.waitMs);
      questions.set(id, { turn, always: question.reasons.length > 0, settle });
      signal?.addEventListener('abort', cancel);
      if (signal?.aborted || turn.ended) return cancel();
      turn.emit('approval', { id, ...question });
    });
  }

  /** The click of the user. False when the question is gone: a late or second click does nothing. */
  function answer(id, decision) {
    const q = questions.get(id);
    if (!q || !['allow', 'allow-all', 'refuse'].includes(decision)) return false;
    if (decision === 'allow-all') {
      if (q.always || q.turn.mode === 'external') return false;
      q.turn.allowAll = true;
    }
    q.settle(decision === 'refuse' ? 'refused' : 'allowed');
    return true;
  }

  async function call(key, name, rawArgs, signal) {
    const turn = turnOf(key);
    const work = (turn.queue || Promise.resolve()).then(() => decide(turn, name, rawArgs, signal));
    turn.queue = work.catch(() => {});
    if (turn.mode !== 'external') tellStep(turn, name, rawArgs, work);
    return work;
  }

  /** The page shows each step while the agent works: its tool and its element, never what was sent. */
  function tellStep(turn, name, args, work) {
    if (!TOOL_CLASSES[name]) return;
    const id = newSecret().slice(0, 12);
    const target = Number.isInteger(args?.id) ? args.id : undefined;
    turn.emit('step', { id, tool: name, target });
    const done = (state) => turn.emit('step-done', { id, state });
    work.then(() => done('done'), (err) => done(err instanceof Refusal ? 'refused' : 'failed'));
  }

  /** Runs a change and keeps the report before and after it. A change of the user in between starts another run. */
  async function recorded(turn, current, work) {
    try {
      return await work();
    } finally {
      const after = await report().catch(() => null);
      const last = turn.runs.at(-1);
      if (after && (after.path !== current.path || after.xml !== current.xml)) {
        if (last && last.path === current.path && last.after === current.xml && after.path === current.path) last.after = after.xml;
        else turn.runs.push({ path: current.path, before: current.xml, after: after.xml, savedAs: after.path === current.path ? undefined : after.path });
      }
    }
  }

  async function decide(turn, name, rawArgs, signal) {
    const tool = tools.find((t) => t.name === name);
    const cls = TOOL_CLASSES[name];
    if (!tool || !cls) throw new Refusal(`Unknown tool: ${name}`);
    if (turn.only && !turn.only.includes(name)) throw new Refusal(turn.only.length ? `${name} is refused while the web is on. Go on without it.` : `${name} is refused: answer without any tool.`);
    const requireLive = () => {
      if (turn.ended || signal?.aborted) throw new Refusal(ENDED, 401);
      if (levelOf(turn) === 'read') {
        turn.allowAll = false;
        if (!READ_ONLY_TOOLS.includes(name)) {
          throw new Refusal(`${name} is refused: the AI is read-only here (Lecture seule).`);
        }
      }
    };
    requireLive();
    const args = cleanArguments(tool.inputSchema, rawArgs || {});
    if (name === DOCS_TOOL) return run(name, args);
    const requireSame = async () => {
      if (turn.same && !(await turn.same())) throw new Refusal('The report or its connection changed since the user agreed to the web. Stop here, and say so.');
    };
    await requireSame();
    const seen = (result) => hideSecrets(turn.clean ? turn.clean(name, result) : result);
    if (tool.inputSchema.properties?.id && args.id === undefined) args.id = (await selected()) ?? undefined;

    const requireSameReport = (current) => {
      turn.reportPath ??= current.path;
      if (turn.mode !== 'external' && turn.reportPath !== current.path) {
        throw new Refusal('The user opened another report. Stop here: this answer was about the first one.');
      }
    };
    if (cls === 'read') {
      requireSameReport(await report());
      const result = await run(name, args);
      await requireSame();
      return seen(result);
    }

    const look = async () => {
      const current = await report();
      requireSameReport(current);
      const action = await describeAction(name, args, { report: current, element, workspace: await workspace() });
      // The user allowed it for the connection of this report. Not to a program outside, nor to an answer that reads the web
      if (cls === 'run' && !turn.careful && turn.mode !== 'external' && mayWrite(current.path)) {
        const asked = action.reasons.length;
        action.reasons = action.reasons.filter((r) => r.kind !== 'sql');
        action.mayWrite = action.reasons.length < asked;
      }
      // As the other reasons: asked each time, without "all of them"
      if (turn.careful && cls === 'change' && !action.reasons.length) action.reasons = [{ kind: 'web', text: '' }];
      return { action, current, mark: hashOf(JSON.stringify([current.path, current.xml, current.undoLabel, action.reasons, Boolean(action.mayWrite)])) };
    };
    const needsAnswer = ({ reasons }) => reasons.length > 0 || (cls !== 'run' && levelOf(turn) === 'ask' && !turn.allowAll);
    const note = (list, action) => list.push({ tool: name, target: action.target, kinds: action.reasons.map((r) => r.kind) });
    // The daemon has its own guard on writing queries: lifted by the user's agreement only
    const execute = (agreed) => run(name, TOOL_CLASSES[name] === 'run' ? { ...args, allowDdl: agreed } : args);

    let accepted = null;
    for (let i = 0; i <= MAX_QUESTIONS; i++) {
      const outcome = await alone(async () => {
        const { action, current, mark } = await look();
        requireLive();
        if (needsAnswer(action) && accepted !== mark) return { question: { tool: name, ...action }, mark };
        await requireSame();
        if (cls === 'run') {
          const allowDdl = action.reasons.some((r) => r.kind === 'sql') || Boolean(action.mayWrite);
          const result = await execute(allowDdl);
          if (action.reasons.length) note(turn.applied, action);
          await requireSame();
          return { result };
        }
        const result = await recorded(turn, current, execute);
        note(turn.applied, action);
        return { result };
      });
      if (!outcome.question) return seen(outcome.result);
      const asked = Date.now();
      const said = await ask(turn, { ...outcome.question, again: i > 0 }, signal);
      turn.waited += Date.now() - asked;
      if (said !== 'allowed') {
        note(turn.refused, outcome.question);
        throw new Refusal(said === 'refused' ? REFUSED : said === 'timeout' ? UNANSWERED : ENDED);
      }
      requireLive();
      // The report may have changed meanwhile: then it asks again
      accepted = outcome.mark;
    }
    throw new Refusal('The report keeps changing. Try later.');
  }

  /** The level went down: what waits for an answer is refused at once. */
  function levelChanged() {
    for (const turn of turns.values()) {
      if (turn.mode === 'report') turn.level = lowest(turn.level, settings().reportLevel);
      if (levelOf(turn) === 'read') turn.allowAll = false;
    }
    for (const q of [...questions.values()]) if (levelOf(q.turn) === 'read') q.settle('refused');
  }

  return { open, end, turnOf, allowedTools, call, answer, fromPage, alone, levelOf, levelChanged };
}
