// Codex reaches the tools of BIRT Studio through `code_mode_host`: off, its current models have no tool at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './_harness.mjs';
import { buildCommand } from '../../server/ai-plan.mjs';

test('Codex keeps the way to the BIRT tools, and nothing that runs commands or opens files', () => {
  const { args } = buildCommand({ prov: { id: 'codex' }, mode: 'report', toolNames: ['birt_get_report'], prompt: 'x', cwd: '/tmp', mcpEntry: { command: 'node', args: [] } });
  const off = args.filter((_, i) => args[i - 1] === '--disable');
  assert.ok(!off.includes('code_mode_host'));
  for (const feature of ['shell_tool', 'unified_exec', 'view_image', 'multi_agent', 'browser_use', 'computer_use']) assert.ok(off.includes(feature), feature);
  assert.equal(args[args.indexOf('--sandbox') + 1], 'read-only');
  assert.ok(args.includes('approval_policy="never"'));
});
