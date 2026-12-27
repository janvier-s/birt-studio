#!/usr/bin/env node
// Stand-in for Claude Code, for the chat of the browser tests: no AI is asked, no network is used.
// It streams its answer in pieces, and names the word of the question that starts with SMOKE-.
import { createInterface } from 'node:readline';
import { LOCKS } from '../../server/ai-locks.mjs';

const args = process.argv.slice(2);
if (args[0] === '--version') console.log(LOCKS.claude.tested);
else if (args.includes('--help')) console.log(LOCKS.claude.flags.join('\n'));
else {
  const say = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
  let question = args[args.indexOf('-p') + 1] ?? '';
  if (args.includes('--input-format')) {
    question = '';
    for await (const line of createInterface({ input: process.stdin })) {
      if (line.includes('"control_request"')) {
        // The app asks for the list of models, and leaves the pipe open: without an answer it waits 25 seconds
        say({ type: 'control_response', response: { response: null } });
        process.exit();
      }
      question += line;
    }
  }
  // The prompt also holds the messages before: the last word is the one of this turn
  const word = question.match(/SMOKE-\w+/g)?.at(-1) ?? 'nothing';
  const pieces = [`begin ${word} `, ...Array.from({ length: 6 }, (_, i) => `piece${i} `), `end ${word}`];
  for (const text of pieces) {
    say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  say({ type: 'result', subtype: 'success', result: pieces.join('') });
}
