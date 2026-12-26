// What the AI gets to proofread the PDF preview, and which agent does it
import type { ChatProvider } from '../types';

/** Same as REVIEW_LIMITS.pages in server/pdf-review.mjs */
export const REVIEW_PAGES = 6;

/** Text and its place: x, y, width, height in points from the top left of the page */
export type PageLine = [text: string, x: number, y: number, width: number, height: number];

export interface ReviewPage {
  page: number;
  width: number;
  height: number;
  lines: PageLine[];
  /** data:image/jpeg;base64,... */
  picture?: string;
}

/** A remark of the AI, on a zone in points */
export interface Finding {
  page: number;
  rect: [number, number, number, number];
  text: string;
}

/** The pieces of a PDF page put back together: those that touch on one line are one text. Cells of a table stay apart. */
export function joinPieces(pieces: PageLine[]): PageLine[] {
  const lines: PageLine[] = [];
  for (const [text, x, y, w, h] of pieces) {
    if (!text.trim()) continue;
    const last = lines.at(-1);
    const gap = last ? x - (last[1] + last[3]) : Infinity;
    if (last && Math.abs(y + h - last[2] - last[4]) < 1 && gap > -h / 4 && gap < h * 0.4) {
      const top = Math.min(last[2], y);
      const bottom = Math.max(last[2] + last[4], y + h);
      lines[lines.length - 1] = [`${last[0]}${gap > h * 0.12 && !/\s$/.test(last[0]) && !/^\s/.test(text) ? ' ' : ''}${text}`, last[1], top, x + w - last[1], bottom - top];
    } else lines.push([text, x, y, w, h]);
  }
  return lines;
}

/** The pages of a review: the one on screen, or the most from there. Near the end, the last ones. */
export function reviewRange(current: number, total: number, all: boolean): number[] {
  if (!all) return [current];
  const from = Math.max(1, Math.min(current, total - REVIEW_PAGES + 1));
  return Array.from({ length: Math.min(REVIEW_PAGES, total) }, (_, i) => from + i);
}

/** Can answer here, and be kept away from the files */
export const reviewAgents = (providers: readonly ChatProvider[]) => providers.filter((p) => p.available && !p.hidden && !p.terminalOnly && (!p.sources || p.defaultModel || p.models.length > 0));

export interface ReviewAgent {
  id: string;
  label: string;
  model: string;
  effort: string;
  sees: boolean;
}

/** An agent with the model and the effort last used with it in the chat. `kept` reads the storage of the browser. */
export function reviewAgent(agent: ChatProvider, kept: (key: string) => string | null): ReviewAgent {
  const saved = kept(`birt-studio-ai-model:${agent.id}`) || '';
  // A model of OpenCode that is gone would only fail
  const model = saved && (!agent.sources || agent.models.some((m) => m.id === saved)) ? saved : agent.defaultModel || '';
  const details = agent.models.find((m) => m.id === model);
  const effort = kept(`birt-studio-ai-effort:${agent.id}`) || '';
  return {
    id: agent.id,
    label: agent.label,
    model,
    effort: (details?.efforts ?? agent.efforts).includes(effort) ? effort : '',
    sees: Boolean(agent.pictures) && details?.pictures !== false,
  };
}
