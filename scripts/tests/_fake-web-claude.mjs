#!/usr/bin/env node
// Stand-in for Claude Code, for the web tests: it says what the test wrote in BIRT_FAKE_PLAN, and tries the tools named there.
import { readFileSync } from 'node:fs';
import { LOCKS } from '../../server/ai-locks.mjs';

const args = process.argv.slice(2);
if (args[0] === '--version') console.log(LOCKS.claude.tested);
else if (args.includes('--help')) console.log(LOCKS.claude.flags.join('\n'));
else {
  const say = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
  const plan = JSON.parse(readFileSync(process.env.BIRT_FAKE_PLAN, 'utf8'));
  const { bridge, key } = JSON.parse(readFileSync('session.json', 'utf8'));
  for (const url of plan.pages ?? []) {
    say({ type: 'assistant', message: { content: [{ type: 'tool_use', id: url, name: 'WebFetch', input: { url } }] } });
    say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: url, is_error: url.includes('refused') }] } });
  }
  for (const query of plan.words ?? []) say({ type: 'assistant', message: { content: [{ type: 'tool_use', id: query, name: 'WebSearch', input: { query } }] } });
  const tried = [];
  for (const [name, input] of plan.tools ?? []) {
    const res = await fetch(`${bridge}/api/ai/tool`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Birt-Ai-Key': key }, body: JSON.stringify({ name, arguments: input }) });
    tried.push(`${name}=${res.status} ${(await res.text()).slice(0, 20000)}`);
  }
  say({ type: 'result', subtype: 'success', result: `${plan.text ?? 'ok'}\n${tried.join('\n')}` });
}
