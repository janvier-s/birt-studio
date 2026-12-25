// Claude Code runs this before it opens a page (hook PreToolUse), with the allowed sites as arguments. Its own rules
// already refuse the other sites, except a list of well-known ones that it always opens: this refuses those too.
// Exit code 2 refuses. Anything unexpected is refused.
import { readFileSync } from 'node:fs';

let allowed = false;
try {
  const { tool_name: tool, tool_input: input } = JSON.parse(readFileSync(0, 'utf8'));
  const url = new URL(input.url);
  allowed = tool === 'WebFetch' && /^https?:$/.test(url.protocol) && !url.username && !url.password && !url.port && process.argv.slice(2).includes(url.hostname);
} catch {
  // Refused
}
if (!allowed) {
  process.stderr.write('BIRT Studio: this site is not on the list the user allows. Go on without it, and say so if it matters.');
  process.exitCode = 2;
}
