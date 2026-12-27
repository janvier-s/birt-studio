#!/usr/bin/env node
// Deterministic stand-in for the OpenCode and Claude Code CLIs: lets the AI tests run without spending tokens.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { LOCKS } from '../../server/ai-locks.mjs';

const args = process.argv.slice(2);
if (args[0] === '--version') {
  // Good for both: newer than the tested version, same first number
  console.log(process.env.FAKE_VERSION || '2.9.0');
} else if (args.includes('--help')) {
  console.log([...LOCKS.opencode.flags, ...LOCKS.claude.flags].join('\n'));
} else if (args[0] === 'models' && process.env.FAKE_SERVICE_DOWN && !args.includes('--standalone')) {
  console.error('server connection failed');
  process.exitCode = 1;
} else if (args[0] === 'models') {
  process.stdout.write((process.env.FAKE_OPENCODE_MODELS || '').split(',').filter(Boolean).join('\n') + '\n');
} else if (args[0] === 'api') {
  process.stdout.write(process.env.FAKE_OPENCODE_CATALOG || 'not json');
} else if (args[0] === 'serve' && process.env.FAKE_LIVE_API_KEY) {
  // Three words, then the end: `run --server` below only prints the whole text
  const { createServer } = await import('node:http');
  const right = `Basic ${Buffer.from(`opencode:${process.env.OPENCODE_PASSWORD}`).toString('base64')}`;
  const server = createServer((req, res) => {
    if (req.headers.authorization !== right) return res.writeHead(401).end();
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const say = (assistantMessageID, delta) => res.write(`data: ${JSON.stringify({ type: 'session.text.delta', data: { sessionID: 's', assistantMessageID, ordinal: 0, delta } })}\n\n`);
    res.write('data: {"type":"server.connected","data":{}}\n\n');
    setTimeout(() => say('m1', 'Un '), 100);
    setTimeout(() => say('m1', 'été'), 500);
    setTimeout(() => say('m2', 'Fin'), 900);
  }).listen(0, '127.0.0.1', () => console.log(JSON.stringify({ url: `http://127.0.0.1:${server.address().port}` })));
  process.stdin.resume().on('end', () => process.exit(0));
} else if (args[0] === 'run' && args.includes('--server')) {
  setTimeout(() => console.log('Un été\n\nFin'), 1100);
} else if (args[0] === 'run' || args.includes('-p')) {
  // A long question comes by the standard input
  let typed = '';
  for await (const chunk of process.stdin) typed += chunk;
  const prompt = typed || (args[0] === 'run' ? args[args.length - 1] : args[args.indexOf('-p') + 1]);
  const request = prompt.split('User request:').pop();
  if (request.includes('CASE_UNAVAILABLE')) {
    console.error('Error: Model unavailable: opencode-go/ghost');
    process.exitCode = 1;
  } else if (request.includes('CASE_SILENT_FAILURE')) {
    process.exitCode = 3;
  } else if (request.includes('CASE_EDIT')) {
    mkdirSync('web', { recursive: true });
    writeFileSync('web/existing.txt', 'edited by agent\n');
    writeFileSync('web/created.txt', 'new file\n');
    console.log('edited');
  } else if (request.includes('CASE_SPLIT')) {
    const text = Buffer.from('été réglé');
    process.stdout.write(text.subarray(0, 1));
    setTimeout(() => process.stdout.write(text.subarray(1)), 200);
  } else if (request.includes('CASE_SLEEP')) {
    writeFileSync(/PID=(\S+)/.exec(request)[1], String(process.pid));
    // Some CLIs catch the stop signal: one leaves with a code, one goes on
    if (request.includes('EXIT_143')) process.on('SIGTERM', () => process.exit(143));
    if (request.includes('IGNORE_STOP')) process.on('SIGTERM', () => {});
    setTimeout(() => {}, 60000);
  } else if (request.includes('CALLS=')) {
    // A hostile agent: talks to the bridge itself, with the key it was given
    const { bridge, key } = JSON.parse(readFileSync('session.json', 'utf8'));
    for (const [name, toolArgs] of JSON.parse(/CALLS=(.*)/.exec(request)[1])) {
      const res = await fetch(`${bridge}/api/ai/tool`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Birt-Ai-Key': key },
        body: JSON.stringify({ name, arguments: toolArgs }),
      });
      console.log(`${name} ${res.status} ${(await res.text()).slice(0, 300)}`);
    }
  } else if (request.includes('CASE_NEXT')) {
    console.log('Voici.\n[[next:Sous-total|Ajoute un sous-total.]]');
  } else if (request.includes('CASE_NOTHING')) {
    console.error('re-run with --dangerously-skip-permissions');
  } else if (request.includes('CASE_KEY')) {
    console.log(JSON.parse(readFileSync('session.json', 'utf8')).key);
  } else if (request.includes('CASE_ENV')) {
    console.log(JSON.stringify(Object.keys(process.env)));
  } else {
    console.log('OK');
  }
}
