import type { Lang, Messages } from '../i18n';
import { fill } from './data-text.ts';
import { clock, dayText, type BothSides, type SecretFile, type Share, type ShareSeen } from './versions.ts';

export type ShareAction = 'check' | 'receive' | 'send';
export type Choices = Record<string, 'mine' | 'theirs'>;
type Allowed = { allowPrograms?: boolean; allowSecrets?: boolean; publish?: boolean };
/** What the user asked for, as it was on their screen. A question keeps it, and its yes sends this and nothing else */
export type ShareOrder = ShareSeen & { action: ShareAction; choices: Choices; allowed: Allowed };
/** `names`: the programs. `files`: where the passwords are. `address` and `branch`: where a new branch would go */
export type ShareQuestion = { what: keyof Allowed; names: string[]; files: SecretFile[]; address: string; branch: string; order: ShareOrder };
/** What the part of the team shows. Kept by the window: a comparison takes the place of the tab */
export type ShareView = {
  share: Share | null;
  /** What is being looked at before it is received or sent */
  panel: 'receive' | 'send' | null;
  choices: Choices;
  question: ShareQuestion | null;
  refusal: { action: ShareAction; code: string; said?: string; paths?: string[] } | null;
};
type Refused = { code?: string; said?: string; programs?: string[]; secrets?: SecretFile[]; paths?: string[]; both?: BothSides[]; address?: string; branch?: string };

export const NO_VIEW: ShareView = { share: null, panel: null, choices: {}, question: null, refusal: null };

/** "3 to receive · 2 to send · checked at 14:02" */
export function shareLine(share: Share, now: number, lang: Lang, t: Messages): string {
  const own = t.versions.share;
  const [receive, send] = [share.receive.length + share.moreReceive, share.send.length + share.moreSend];
  const { checkedAt: at, isPublished } = share;
  const parts = [receive > 0 && own.toReceive(receive), send > 0 && own.toSend(send), !isPublished && own.newBranch].filter((part) => part !== false);
  if (at === null) return parts.length ? [...parts, own.notChecked].join(' · ') : own.notChecked.charAt(0).toUpperCase() + own.notChecked.slice(1);
  if (!parts.length) parts.push(own.nothing);
  const day = dayText(at, now, lang, t);
  const time = clock(at, lang);
  return [...parts, day === t.versions.today ? fill(own.checkedAt, { time }) : fill(own.checkedOn, { day: day.charAt(0).toLowerCase() + day.slice(1), time })].join(' · ');
}

export const isAnswered = (both: Pick<BothSides, 'path'>[], choices: Choices) => both.every(({ path }) => Object.hasOwn(choices, path) && ['mine', 'theirs'].includes(choices[path]));

export const orderOf = (action: ShareAction, { head, theirs, place }: Share, choices: Choices): ShareOrder => ({ action, head, theirs, place, choices, allowed: {} });

/** The very order that was asked about, with the yes of the user */
export const saidYes = ({ what, order }: ShareQuestion): ShareOrder => ({ ...order, allowed: { ...order.allowed, [what]: true } });

/** The state was read again. Answers about other commits are forgotten. A question stays: it is about its own order */
export function withShare(view: ShareView, share: Share): ShareView {
  const { share: old, panel } = view;
  const isSame = old?.head === share.head && old.theirs === share.theirs && old.place === share.place;
  const isEmpty = share.blocked !== null || (panel === 'receive' ? !share.receive.length : panel === 'send' && (share.sendBlocked !== null || (share.isPublished && !share.send.length)));
  return { ...view, share, panel: isEmpty ? null : panel, choices: isSame ? view.choices : {} };
}

const QUESTIONS: Record<string, keyof Allowed> = { ASK_PROGRAMS: 'allowPrograms', ASK_SECRETS: 'allowSecrets', ASK_PUBLISH: 'publish' };

/** What the server answered to this order: a question, or why it was refused */
export function afterError(view: ShareView, order: ShareOrder, { code = '', said, programs = [], secrets = [], paths, both, address = '', branch = '' }: Refused): ShareView {
  const quiet = { ...view, question: null, refusal: null };
  if (code === 'ASK_SIDES' && both && view.share) return { ...quiet, panel: 'receive', share: { ...view.share, both } };
  if (Object.hasOwn(QUESTIONS, code)) return { ...quiet, question: { what: QUESTIONS[code], names: programs, files: secrets, address, branch, order } };
  return { ...quiet, refusal: { action: order.action, code, said, paths } };
}

/** Some codes do not say the same for each action */
export function shareProblem(t: Messages, action: ShareAction, code = ''): string {
  const { problems } = t.versions.share;
  for (const [all, key] of [[problems, `${action} ${code}`], [problems, code], [t.versions.problems, code]] as const) if (Object.hasOwn(all, key)) return all[key];
  return problems.other;
}
