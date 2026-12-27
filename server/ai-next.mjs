// The one or two next steps an answer can offer as buttons. The AI writes them as tags at the end of its answer; they
// are taken out of the text and sent apart, so that the text stays clean when it is copied, kept or sent again.

const OPEN = '[[next:';
const MAX_STEPS = 2;
const MAX_TITLE = 60;
const MAX_PROMPT = 400;
/** A tag longer than this is not one: the text must not wait for its end */
const MAX_TAG = 700;

export function nextStepsRule(mode) {
  return [
    'NEXT STEPS: when there is a natural next request, end your answer with one or two of them, each on its own line, as [[next:Short title|Full request]].',
    'BIRT Studio shows them as buttons and removes them from the text: never announce or mention them. A click puts the request in the message box.',
    'Write them in the language of your answer: a title of 2 to 5 words, and a request the user could have typed, precise about the real names in this report.',
    'Only offer what follows from this answer and what you can do with your tools. Offer nothing when you ask the user a question, when the task is not finished or failed, or when nothing useful comes to mind.',
    ...(mode === 'help' ? ['Here you only explain. For a step that changes the report, write [[next:act:Short title|Full request]]: it goes to the chat that edits the report.'] : []),
  ].join(' ');
}

const clean = (text, max) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, max).trim();

function stepOf(inside) {
  const act = inside.startsWith('act:');
  const text = act ? inside.slice(4) : inside;
  const at = text.indexOf('|');
  const title = clean(at < 0 ? text : text.slice(0, at), MAX_TITLE);
  const prompt = clean(at < 0 ? text : text.slice(at + 1), MAX_PROMPT);
  return title && prompt ? { title, prompt, ...(act && { act: true }) } : null;
}

/** Takes the next steps out of the answer, also when a tag comes in pieces. `found` gets them all, once, at the end. */
export function nextReader(say, found) {
  const steps = [];
  let held = '';
  const pass = (text) => { if (text) say(text); };
  return {
    push(text) {
      held += text;
      for (;;) {
        const at = held.indexOf(OPEN);
        if (at < 0) break;
        pass(held.slice(0, at));
        held = held.slice(at);
        const end = held.indexOf(']]');
        if (end < 0) {
          if (held.length <= MAX_TAG) return;
          // Never closed: it was text
          pass(OPEN);
          held = held.slice(OPEN.length);
          continue;
        }
        const step = stepOf(held.slice(OPEN.length, end));
        if (step && steps.length < MAX_STEPS && !steps.some((s) => s.title === step.title)) steps.push(step);
        held = held.slice(end + 2);
      }
      // The start of a tag may be at the very end
      let cut = held.length;
      for (let n = Math.min(OPEN.length - 1, held.length); n > 0; n--) {
        if (held.endsWith(OPEN.slice(0, n))) {
          cut = held.length - n;
          break;
        }
      }
      pass(held.slice(0, cut));
      held = held.slice(cut);
    },
    end() {
      // An answer cut in the middle of a tag: its half is of no use
      if (!held.startsWith(OPEN)) pass(held);
      held = '';
      if (steps.length) found(steps);
    },
  };
}
