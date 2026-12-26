// Stand-in for Claude Code in check-app.mjs: no AI is asked. It is installed the way npm does it.
//   "attends" in the question: it starts another program and never ends
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args[0] === '--version') console.log('TESTED');
else if (args.includes('--help')) console.log('FLAGS');
else {
  let question = args[args.indexOf('-p') + 1];
  if (args.includes('--input-format')) {
    let typed = '';
    for await (const chunk of process.stdin) typed += chunk;
    question = JSON.parse(typed).message.content.map?.((part) => part.text ?? '').join('') ?? JSON.parse(typed).message.content;
  }
  const say = (text) => process.stdout.write(`${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } })}\n`);
  if (question.includes('attends')) {
    const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    writeFileSync(path.join(import.meta.dirname, 'pids.json'), JSON.stringify([process.pid, other.pid]));
    say('je commence');
    setInterval(() => {}, 1000);
  } else {
    process.stdout.write(`${JSON.stringify({ type: 'result', subtype: 'success', result: /^.*été.*$/m.exec(question)?.[0] ?? 'rien' })}\n`);
  }
}
