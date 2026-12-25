#!/usr/bin/env node
// Deterministic stand-in for the OpenCode CLI: lets the AI tests run without spending tokens.
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (args[0] === '--version') {
  console.log('opencode v0.0.0-fake');
} else if (args[0] === 'models' && process.env.FAKE_SERVICE_DOWN && !args.includes('--standalone')) {
  console.error('server connection failed');
  process.exitCode = 1;
} else if (args[0] === 'models') {
  process.stdout.write((process.env.FAKE_OPENCODE_MODELS || '').split(',').filter(Boolean).join('\n') + '\n');
} else if (args[0] === 'api') {
  process.stdout.write(process.env.FAKE_OPENCODE_CATALOG || 'not json');
} else if (args[0] === 'run') {
  const prompt = args[args.length - 1];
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
    writeFileSync(process.env.FAKE_PID_FILE, String(process.pid));
    // Some CLIs catch the stop signal: one leaves with a code, one goes on
    if (request.includes('EXIT_143')) process.on('SIGTERM', () => process.exit(143));
    if (request.includes('IGNORE_STOP')) process.on('SIGTERM', () => {});
    setTimeout(() => {}, 60000);
  } else {
    console.log('OK');
  }
}
