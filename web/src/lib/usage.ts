// Local-only feature usage batching and feedback bundle formatting.
// Nothing leaves this computer unless the user exports the bundle themselves.
import { maskLog, type LogEntry } from './log.ts';
import { apiFetch } from './page-key.ts';

export type FeatureGroup = 'reports' | 'panels' | 'editing' | 'data' | 'preview' | 'ai' | 'tools';

export const FEATURE_GROUPS: readonly { id: FeatureGroup; features: readonly string[] }[] = [
  { id: 'reports', features: ['session.start', 'report.open', 'report.save', 'report.new_template', 'report.undo', 'report.redo'] },
  { id: 'panels', features: ['panel.code', 'panel.visual', 'panel.preview', 'panel.ai', 'panel.terminal', 'panel.files'] },
  {
    id: 'editing',
    features: [
      'edit.visual_property', 'edit.visual_insert', 'edit.visual_move', 'edit.visual_delete',
      'edit.table_op', 'edit.table_bind', 'edit.table_group', 'edit.xml_apply',
      'edit.script_save', 'edit.style', 'edit.expression', 'edit.rename',
    ],
  },
  { id: 'data', features: ['data.source_create', 'data.dataset_create', 'data.dataset_edit', 'data.preview_live', 'data.preview_mock', 'data.connection_save'] },
  { id: 'preview', features: ['render.pdf', 'render.html', 'render.export', 'render.error'] },
  { id: 'ai', features: ['ai.chat_report', 'ai.chat_help', 'ai.chat_app', 'ai.pdf_review', 'ai.annotation', 'ai.voice'] },
  { id: 'tools', features: ['tool.search', 'tool.versions', 'tool.diagnostics', 'tool.tour', 'tool.settings'] },
];

export type FeatureId =
  | 'session.start' | 'report.open' | 'report.save' | 'report.new_template' | 'report.undo' | 'report.redo'
  | 'panel.code' | 'panel.visual' | 'panel.preview' | 'panel.ai' | 'panel.terminal' | 'panel.files'
  | 'edit.visual_property' | 'edit.visual_insert' | 'edit.visual_move' | 'edit.visual_delete'
  | 'edit.table_op' | 'edit.table_bind' | 'edit.table_group' | 'edit.xml_apply'
  | 'edit.script_save' | 'edit.style' | 'edit.expression' | 'edit.rename'
  | 'data.source_create' | 'data.dataset_create' | 'data.dataset_edit' | 'data.preview_live' | 'data.preview_mock' | 'data.connection_save'
  | 'render.pdf' | 'render.html' | 'render.export' | 'render.error'
  | 'ai.chat_report' | 'ai.chat_help' | 'ai.chat_app' | 'ai.pdf_review' | 'ai.annotation' | 'ai.voice'
  | 'tool.search' | 'tool.versions' | 'tool.diagnostics' | 'tool.tour' | 'tool.settings';

export interface FeatureTiming {
  count: number;
  avgMs: number;
  maxMs: number;
}

export interface FeatureUsageSummary {
  windowDays: number;
  activeDays: number;
  since: string;
  until: string;
  features: Record<string, number>;
  unusedFeatures: string[];
  timings: Record<string, FeatureTiming>;
  errors: Record<string, number>;
  ai: Record<string, { messages: number; changes: number }>;
  knownFeatures: string[];
}

export interface FeedbackAppInfo {
  version: string;
  commit: string;
  dirty: boolean;
  birtVersion: string;
  lang: string;
  platform: string;
}

export interface FeedbackBundle {
  kind: 'birt-studio-feedback';
  version: 1;
  exportedAt: string;
  app: FeedbackAppInfo;
  note?: string;
  usage: Omit<FeatureUsageSummary, 'knownFeatures'>;
  log?: string[];
}

const FLUSH_MS = 2000;
const pending = new Map<FeatureId, number>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let wiredVisibility = false;

type EventSender = (events: { feature: FeatureId; count: number }[]) => Promise<unknown>;

let customSender: EventSender | null = null;

/** For tests: replaces the HTTP sender for queued UI events. */
export function setUsageSender(sender: EventSender | null) {
  customSender = sender;
}

async function defaultSend(events: { feature: FeatureId; count: number }[]): Promise<void> {
  if (typeof fetch !== 'function' || typeof localStorage === 'undefined') return;
  await apiFetch('/api/settings/usage/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events }),
  });
}

function wireVisibilityFlush() {
  if (wiredVisibility || typeof document === 'undefined') return;
  wiredVisibility = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushTrackedFeatures();
  });
}

/** Queues one UI-only feature count to be stored locally by the bridge. Never throws. */
export function trackFeature(feature: FeatureId, count = 1) {
  if (count <= 0) return;
  pending.set(feature, (pending.get(feature) ?? 0) + count);
  wireVisibilityFlush();
  if (flushTimer === null) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushTrackedFeatures();
    }, FLUSH_MS);
  }
}

/** Flushes queued UI feature counts immediately to local storage. */
export async function flushTrackedFeatures(): Promise<void> {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (pending.size === 0) return;
  const events = [...pending.entries()].map(([feature, count]) => ({ feature, count }));
  pending.clear();
  try {
    await (customSender ?? defaultSend)(events);
  } catch {
    // Usage counting is best-effort and local only
  }
}

/** Coarse platform label only, never a hostname or user path. */
export function coarsePlatform(): string {
  const raw = (globalThis.navigator?.platform || globalThis.navigator?.userAgent || '').toLowerCase();
  if (raw.includes('mac')) return 'mac';
  if (raw.includes('win')) return 'windows';
  if (raw.includes('linux')) return 'linux';
  return 'other';
}

/** Builds a clean, inspectable JSON feedback bundle with masked log lines and zero report content. */
export function buildFeedbackBundle({
  usage,
  app,
  log,
  includeLog = true,
  note = '',
  now = new Date(),
}: {
  usage: FeatureUsageSummary;
  app: FeedbackAppInfo;
  log?: readonly LogEntry[];
  includeLog?: boolean;
  note?: string;
  now?: Date;
}): FeedbackBundle {
  const trimmed = note.trim().slice(0, 2000);
  const maskedLog = includeLog && log && log.length > 0
    ? log.map((e) => `${new Date(e.at).toISOString()} ${e.level} ${maskLog(e.text)}${e.detail ? ` | ${maskLog(e.detail)}` : ''}`)
    : undefined;

  const { knownFeatures: _known, ...cleanUsage } = usage;
  return {
    kind: 'birt-studio-feedback',
    version: 1,
    exportedAt: now.toISOString(),
    app,
    ...(trimmed ? { note: trimmed } : {}),
    usage: cleanUsage,
    ...(maskedLog ? { log: maskedLog } : {}),
  };
}

export const feedbackBundleText = (bundle: FeedbackBundle): string => `${JSON.stringify(bundle, null, 2)}\n`;
