// What the "À propos" section shows: version, commit, source address, licence and credits.
import licenseText from '../../../LICENSE?raw';
import noticeText from '../../../NOTICE?raw';

// Replaced at build time by `define` in vite.config.ts.
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_DIRTY__: boolean;

export const REPOSITORY_URL = 'https://github.com/janvier-s/birt-studio';
export const LICENSE_ID = 'AGPL-3.0-or-later';
export const LICENSE_TEXT: string = licenseText;
export const NOTICE_TEXT: string = noticeText;

export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
/** Short or full hash; empty without Git. */
export const APP_COMMIT = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : '';
/** Files had changed when the app was built. */
export const APP_DIRTY = typeof __APP_DIRTY__ === 'boolean' && __APP_DIRTY__;

/** The source at the commit shown, or the repository when the commit is unknown. */
export function sourceUrl(commit: string = APP_COMMIT): string {
  return /^[0-9a-f]{7,40}$/i.test(commit) ? `${REPOSITORY_URL}/tree/${commit}` : REPOSITORY_URL;
}

export function commitLabel(
  words: { modified: string; unknown: string },
  commit: string = APP_COMMIT,
  dirty: boolean = APP_DIRTY,
): string {
  if (!commit) return words.unknown;
  return dirty ? `${commit} (${words.modified})` : commit;
}

/** The three lines of "Copier les informations": no path, no report name. */
export function aboutText(
  words: { modified: string; unknown: string },
  birtVersion?: string,
  build: { version: string; commit: string; dirty: boolean } = { version: APP_VERSION, commit: APP_COMMIT, dirty: APP_DIRTY },
): string {
  return [
    `BIRT Studio ${build.version || words.unknown}`,
    `Commit ${commitLabel(words, build.commit, build.dirty)}`,
    `BIRT ${birtVersion || words.unknown}`,
  ].join('\n');
}
