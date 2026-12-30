// A report that uses Java outside of what a report needs: BIRT Studio asks before it runs (daemon: ReportTrust.java).

export interface TrustUse {
  kind: 'java' | 'class' | 'source' | 'address';
  name: string;
  element: string;
}
export type Danger = 'files' | 'programs' | 'network' | 'java' | 'classes' | 'source' | 'address';

/** What a use could lead to, in words for the user */
export function dangerOf({ kind, name }: TrustUse): Danger {
  if (kind !== 'java') return kind === 'class' ? 'classes' : kind;
  if (/^java\.(io|nio)\.|^java\.util\.(Scanner|Formatter|zip|jar|logging|prefs)/.test(name)) return 'files';
  if (/^java\.lang\.(Runtime|Process|System|Class|Thread|reflect|invoke)|^javax\.script/.test(name)) return 'programs';
  if (/^javax?\.(net|mail|naming|rmi)|^java\.sql|^javax\.sql/.test(name)) return 'network';
  return 'java';
}

/** Each danger once, the worst first, with the names behind it */
export function dangers(uses: readonly TrustUse[]): [Danger, string[]][] {
  const order: Danger[] = ['programs', 'files', 'network', 'classes', 'address', 'source', 'java'];
  return order.map((d): [Danger, string[]] => [d, [...new Set(uses.filter((u) => dangerOf(u) === d).map((u) => u.name))]]).filter(([, names]) => names.length > 0);
}

import { currentReportIdentity } from './page-key.ts';

export interface TrustIdentity {
  reportPath?: string;
  revision?: string;
}

export interface TrustQuestion extends TrustIdentity {
  uses: TrustUse[];
  /** What the user was doing, done again once the report is trusted */
  then: () => void;
}

/** True when a trust prompt still matches the report currently shown on screen. */
export function matchesTrustContext(
  question: Pick<TrustQuestion, 'reportPath' | 'revision'>,
  current: TrustIdentity,
): boolean {
  if (question.reportPath !== undefined && question.reportPath !== current.reportPath) return false;
  if (question.revision !== undefined && question.revision !== current.revision) return false;
  return true;
}
const ASK = 'birt-studio-trust';
/** Opens the question when `error` is about trust */
export function askTrust(error: unknown, then: () => void, identity?: TrustIdentity) {
  const { code, detail } = error as { code?: string; detail?: unknown };
  if (code !== 'REPORT_TRUST') return;
  const bound = identity ?? currentReportIdentity();
  window.dispatchEvent(
    new CustomEvent<TrustQuestion>(ASK, {
      detail: {
        uses: (detail as { uses?: TrustUse[] })?.uses ?? [],
        then,
        ...(bound.reportPath !== undefined && { reportPath: bound.reportPath }),
        ...(bound.revision !== undefined && { revision: bound.revision }),
      },
    }),
  );
}
export function onTrustAsked(show: (question: TrustQuestion) => void) {
  const listen = (e: Event) => show((e as CustomEvent<TrustQuestion>).detail);
  window.addEventListener(ASK, listen);
  return () => window.removeEventListener(ASK, listen);
}
