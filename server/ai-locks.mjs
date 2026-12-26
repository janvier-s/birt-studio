// Which agents may be shown. An agent is locked when, by test, it could not use a terminal, its own file tools or the
// web, and could use the tools of BIRT Studio. See docs/specs/PERMISSIONS.md, test 8, before changing a line here.
import { realpathSync, statSync } from 'node:fs';
import { runProgram } from './programs.mjs';

/** `tested`: version that passed. `help` + `flags`: options that must still exist. `reason`: why it is hidden. */
export const LOCKS = {
  claude: { tested: '2.1.358', help: ['--help'], flags: ['--tools', '--strict-mcp-config', '--setting-sources', '--permission-mode', '--allowedTools'] },
  // Its lock held against a false model, but its one real message met the usage limit of the account
  codex: { tested: null, reason: { fr: 'Pas encore prouvé avec votre compte : sa limite d\'utilisation était atteinte lors de l\'essai.', en: 'Not proven with your account yet: its usage limit was reached during the test.' }, help: ['exec', '--help'], flags: ['--ignore-user-config', '--ignore-rules', '--ephemeral', '--sandbox', '--disable', '--web-search'] },
  opencode: { tested: '2.6.6', help: ['run', '--help'], flags: ['--standalone', '--agent'] },
  // Same: the real message was refused by its provider (wrong API key)
  kilocode: { tested: null, reason: { fr: 'Pas encore prouvé avec votre compte : sa clé API a été refusée lors de l\'essai.', en: 'Not proven with your account yet: its API key was refused during the test.' }, help: ['run', '--help'], flags: ['--pure', '--agent'] },
  copilot: { tested: '1.0.129', help: ['--help'], flags: ['--allow-tool', '--deny-tool', '--disable-builtin-mcps', '--no-ask-user', '--additional-mcp-config', '--available-tools'] },
  antigravity: { tested: '1.6.4', help: ['--help'], flags: ['--sandbox', '--settings'] },
  mistral: { tested: '3.2.7', help: ['--help'], flags: ['--approval-policy', '--enabled-tools', '--trust'] },
  freebuff: {
    tested: null,
    reason: {
      fr: 'Freebuff n\'a aucun réglage connu pour lui interdire le terminal et vos fichiers.',
      en: 'Freebuff has no known setting that keeps it away from the terminal and your files.',
    },
  },
};

const NOT_PROVEN = {
  fr: 'Pas encore prouvé : on ne sait pas s\'il reste à l\'écart de vos fichiers et du terminal.',
  en: 'Not proven yet: we do not know if it stays away from your files and the terminal.',
};

const numbers = (text) => (/(\d+)\.(\d+)\.(\d+)/.exec(text) || []).slice(1).map(Number);

/** null when the agent may be used, otherwise the reason to show. */
export function lockProblem(id, version, help) {
  const lock = LOCKS[id];
  if (!lock?.tested) return lock?.reason || NOT_PROVEN;
  const [now, tested] = [numbers(version), numbers(lock.tested)];
  if (!now.length) return { fr: 'Sa version est inconnue.', en: 'Its version is unknown.' };
  const older = now[0] < tested[0] || (now[0] === tested[0] && (now[1] < tested[1] || (now[1] === tested[1] && now[2] < tested[2])));
  if (older) return { fr: `Version ${now.join('.')} trop ancienne : ${lock.tested} ou plus récente.`, en: `Version ${now.join('.')} is too old: ${lock.tested} or newer.` };
  if (now[0] > tested[0]) return { fr: `La version ${now.join('.')} n'a pas encore été vérifiée (dernière : ${lock.tested}).`, en: `Version ${now.join('.')} was not checked yet (last: ${lock.tested}).` };
  const gone = lock.flags.filter((f) => !new RegExp(`${f}(?![\\w-])`).test(help));
  if (gone.length) return { fr: `Une protection a disparu de cette version : ${gone.join(', ')}.`, en: `A protection is gone from this version: ${gone.join(', ')}.` };
  return null;
}

const read = (bin, args) =>
  new Promise((resolve) => {
    runProgram(bin, args, { timeout: 15000, maxBuffer: 4 * 1024 * 1024 }, (_err, stdout, stderr) => resolve(`${stdout}\n${stderr}`));
  });

const known = new Map(); // bin -> { mark, problem }

/** Checked again whenever the program changes: these agents update themselves. */
export async function checkLock(id, bin) {
  if (!LOCKS[id]?.tested) return lockProblem(id);
  const file = realpathSync(bin);
  const { mtimeMs, size } = statSync(file);
  const mark = `${file}:${mtimeMs}:${size}`;
  if (known.get(bin)?.mark !== mark) {
    const [version, help] = await Promise.all([read(bin, ['--version']), read(bin, LOCKS[id].help)]);
    known.set(bin, { mark, problem: lockProblem(id, version, help) });
  }
  return known.get(bin).problem;
}
