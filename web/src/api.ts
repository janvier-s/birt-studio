import { apiFetch } from './lib/page-key';
import { logEvent } from './lib/log';
import { parseProblems } from './lib/render-problems';
import type { RenderStatus } from './lib/render-wait';
import type { Note } from './lib/annotations';
import type { WebAnswer } from './lib/web-search';
import type { PdfArea } from './lib/pdf-areas';
import type {
  AiSettings,
  AgentQuota,
  UsageRow,
  AppChanges,
  ApprovalDecision,
  BindTableColumnPayload,
  AiContext,
  ChatProvider,
  ChatTestResult,
  ConnectionAnswer,
  ConnectionLogin,
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DataPreviewResult,
  DesignFileEntry,
  ElementInspector,
  ExpressionCheck,
  ExpressionContext,
  ExpressionPlace,
  ManageTableGroupPayload,
  PreviewDataSetPayload,
  ReportSnapshot,
} from './types';

/** `code` names the errors that the page explains itself, with `detail` in its message */
export type ApiError = Error & { code?: string; detail?: string };

/** Detail of PARAM_NAME, PARAM_LEFT and IN_USE errors: the element, and what uses it */
export type InUse = { name: string; ids: number[] };
/** Detail of a PASTE_MISSING error: the names this report lacks, by kind */
export type PasteMissing = Partial<Record<'dataSet' | 'otherDataSet' | 'column' | 'parameter' | 'style' | 'image' | 'other', string[]>>;
/** Detail of a DDL_BLOCKED render: `mark` stands for the report as it was when these queries were shown */
export type WritingQueries = { mark: string; queries: { name: string; source: string; text: string }[] };

/** Detail of a VERSION error: what the BIRT version of the file does not know. `features` is empty for a file too old to be kept as it was. */
export type VersionNeed = { from: string; to: string; birt: string; features: string[]; keepable: boolean };
export type VersionChoice = 'keep' | 'raise';

const apiError = (message: string, code?: string, detail?: string): ApiError => {
  // With a code the page asks a question: not a failure
  // An empty window asks too: nothing is wrong
  if (!message.startsWith('No report open')) logEvent(code ? 'warning' : 'error', message);
  return Object.assign(new Error(message), { code, detail });
};

/** The latest edit of an element: reading an expression waits for it */
let lastEdit: Promise<unknown> = Promise.resolve();

function editReq<T>(url: `/api/${string}`, body: unknown): Promise<T> {
  const edit = jsonReq<T>(url, { method: 'POST', body: JSON.stringify(body) });
  lastEdit = edit.catch(() => {});
  return edit;
}

/** Typed XML on its way replaces the whole report: a later request must not overtake it */
let xmlApply: Promise<unknown> = Promise.resolve();

async function jsonReq<T>(url: `/api/${string}`, init?: RequestInit): Promise<T> {
  await xmlApply;
  const res = await apiFetch(url, {
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw apiError(data.error || `HTTP ${res.status}`, data.code, data.detail);
  }
  return data as T;
}

export const api = {
  health: () =>
    jsonReq<{ ok: boolean; birtVersion: string; openPath: string | null; defaultDir?: string }>('/api/health'),
  /** The fonts the PDF can print. The first answer takes some seconds. */
  fonts: () => jsonReq<{ families: string[] }>('/api/fonts'),
  dataDriver: (className: string) =>
    jsonReq<{ installed: boolean; folder: string }>(`/api/data/drivers?class=${encodeURIComponent(className)}`),
  storage: () => jsonReq<{ folder: string; items: { name: 'settings' | 'annotations' | 'usage' | 'trusted' | 'web'; bytes: number; count: number }[] }>('/api/settings/storage'),
  testConnection: (source: { id: number } | ConnectionLogin) =>
    jsonReq<ConnectionAnswer>('/api/data/connection-test', { method: 'POST', body: JSON.stringify(source) }),
  /** Writes the columns of a preview in the report. The notice makes the window read the report again. */
  keepColumns: async (id: number, columns: unknown[]) => {
    await editReq(`/api/data/dataset/${id}/columns`, { columns });
    await jsonReq('/api/notify', { method: 'POST', body: JSON.stringify({ reason: 'columns' }) });
  },
  listFiles: (dir: string) =>
    jsonReq<{ dir: string; files: DesignFileEntry[] }>(`/api/files?dir=${encodeURIComponent(dir)}`),
  openReport: (path: string) =>
    jsonReq<ReportSnapshot>('/api/open', { method: 'POST', body: JSON.stringify({ path }) }),
  getReport: () => jsonReq<ReportSnapshot>('/api/report'),
  getElement: (id: number) => jsonReq<ElementInspector>(`/api/element/${id}`),
  /** `agreed`: the user said yes to rename a parameter and its uses */
  setProperty: (id: number, name: string, value: unknown, clear = false, agreed?: boolean) =>
    editReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(`/api/element/${id}/property`, { name, value, clear, agreed }),
  /** Several properties in one undo step. The notice makes the window read the report again. */
  setProperties: async (id: number, changes: { id?: number; name: string; value?: string; clear?: boolean }[]) => {
    await editReq(`/api/element/${id}/properties`, { changes });
    await jsonReq('/api/notify', { method: 'POST', body: JSON.stringify({ reason: 'format' }) });
  },
  expressionContext: async ({ elementId, property, member, index }: ExpressionPlace, report: string) => {
    await lastEdit;
    const query = new URLSearchParams({ property, report });
    if (member) query.set('member', member);
    if (index != null) query.set('index', String(index));
    return jsonReq<ExpressionContext>(`/api/element/${elementId}/expression-context?${query}`);
  },
  checkExpression: (expression: string) =>
    jsonReq<ExpressionCheck>('/api/expression/check', { method: 'POST', body: JSON.stringify({ expression }) }),
  renameElement: (id: number, name: string, agreed?: boolean) =>
    jsonReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(
      `/api/element/${id}/rename`,
      { method: 'POST', body: JSON.stringify({ name, agreed }) },
    ),
  batchRename: (items: { id: number; name: string }[]) =>
    jsonReq<{ ok: boolean; count: number; report: ReportSnapshot }>('/api/elements/rename-batch', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  mutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) =>
    editReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(`/api/element/${id}/structure`, { name, action, ...opts }),
  addElement: (payload: {
    parentId?: number;
    slotId?: number;
    slotName?: string;
    type: string;
    text?: string;
    cols?: number;
    rows?: number;
  }) =>
    jsonReq<{ ok: boolean; newId: number; report: ReportSnapshot }>('/api/element/add', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  /** `agreed`: also when other elements use it */
  deleteElement: (id: number, agreed = false) =>
    jsonReq<{ ok: boolean; report: ReportSnapshot }>(`/api/element/${id}${agreed ? '?agreed=1' : ''}`, { method: 'DELETE' }),
  moveElement: (
    id: number,
    payload: {
      targetParentId: number;
      targetSlotId?: number;
      targetSlotName?: string;
      position?: number;
    },
  ) =>
    jsonReq<{ ok: boolean; report: ReportSnapshot }>(`/api/element/${id}/move`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  duplicateElement: (id: number) =>
    jsonReq<{ ok: boolean; newId: number; report: ReportSnapshot }>(`/api/element/${id}/duplicate`, {
      method: 'POST',
      body: '{}',
    }),
  pasteElement: (
    sourceId: number,
    payload: { targetParentId: number; targetSlotName?: string; position?: number },
  ) =>
    jsonReq<{ ok: boolean; newId: number; report: ReportSnapshot }>(`/api/element/${sourceId}/paste`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  /** Keeps the element as it is now, to paste it in another report */
  copyElement: (id: number) => jsonReq<{ copyId: string }>(`/api/element/${id}/copy`, { method: 'POST', body: '{}' }),
  pasteCopied: (copyId: string, payload: { targetParentId: number; targetSlotName?: string; position?: number }) =>
    jsonReq<{ ok: boolean; newId: number; report: ReportSnapshot }>('/api/paste', {
      method: 'POST',
      body: JSON.stringify({ copyId, ...payload }),
    }),
  tableOp: (
    id: number,
    payload: {
      op: 'insertRow' | 'deleteRow' | 'insertColumn' | 'deleteColumn' | 'mergeCells' | 'splitCell';
      slotName?: string;
      direction?: string;
      rowIndex?: number;
      colIndex?: number;
      cellId?: number;
    },
  ) =>
    jsonReq<{ ok: boolean; focusId: number; report: ReportSnapshot }>(`/api/table/${id}/op`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createDataSource: (payload: CreateDataSourcePayload) =>
    jsonReq<{ ok: boolean; id?: number; newId?: number; report: ReportSnapshot }>('/api/data/source', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createDataSet: (payload: CreateDataSetPayload) =>
    jsonReq<{ ok: boolean; id?: number; newId?: number; report: ReportSnapshot; columnsError?: string }>('/api/data/dataset', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  previewDataSet: async (id: number, payload: PreviewDataSetPayload = {}): Promise<DataPreviewResult> => {
    const res = await apiFetch(`/api/data/dataset/${id}/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    const errText = String(data.error || '');
    const isDdlBlocked =
      data.code === 'DDL_BLOCKED' ||
      /ddl.*safety.*guard|safety.*guard|ddl_blocked/i.test(errText);
    if (!res.ok) {
      if (isDdlBlocked) {
        return {
          ok: false,
          mode: payload.mode === 'mock' ? 'mock' : 'live',
          ddlBlocked: true,
          code: data.code || 'DDL_BLOCKED',
          error: errText || 'DDL Safety Guard blocked query execution',
          columns: [],
          rows: [],
        };
      }
      throw apiError(errText || `HTTP ${res.status}`, data.code, data.detail);
    }
    if (isDdlBlocked && !data.ok) {
      return {
        ...data,
        ok: false,
        ddlBlocked: true,
        code: data.code || 'DDL_BLOCKED',
        columns: Array.isArray(data.columns) ? data.columns : [],
        rows: Array.isArray(data.rows) ? data.rows : [],
      };
    }
    return data as DataPreviewResult;
  },
  bindTableColumn: (tableId: number, payload: BindTableColumnPayload) =>
    jsonReq<{
      ok: boolean;
      bindingName: string;
      dataItemId?: number;
      headerLabelId?: number;
      report: ReportSnapshot;
    }>(`/api/table/${tableId}/bind-column`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  manageTableGroup: (tableId: number, payload: ManageTableGroupPayload) =>
    jsonReq<{ ok: boolean; groupId?: number; report: ReportSnapshot }>(`/api/table/${tableId}/group`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  undo: () => jsonReq<ReportSnapshot>('/api/undo', { method: 'POST', body: '{}' }),
  redo: () => jsonReq<ReportSnapshot>('/api/redo', { method: 'POST', body: '{}' }),
  /** Refused when `report`, the path it was typed for, is not the open one */
  applyXml: (xml: string, report?: string) => {
    const apply = jsonReq<ReportSnapshot>('/api/xml', { method: 'POST', body: JSON.stringify({ xml, report }) });
    xmlApply = apply.catch(() => {});
    return apply;
  },
  /** Refused when it would erase what another program wrote, unless `force`, or when the file needs a later BIRT, unless `version` */
  save: (path?: string, force = false, version?: VersionChoice) =>
    jsonReq<{ ok: boolean; path: string }>('/api/save', {
      method: 'POST',
      body: JSON.stringify({ path, force, version }),
    }),
  setSelection: (selectedElementId: number | null) =>
    apiFetch('/api/selection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectedElementId }),
    }).catch(() => {}),
  chatProviders: (refresh = false) =>
    jsonReq<{ providers: ChatProvider[]; mcpCommand: string }>(
      refresh ? '/api/chat/providers?refresh=1' : '/api/chat/providers',
    ),
  chatTest: (body: { provider: string; model?: string; effort?: string; lang: string }) =>
    jsonReq<ChatTestResult>('/api/chat/test', { method: 'POST', body: JSON.stringify({ ...body, live: true }) }),
  aiUsage: () => jsonReq<{ agents: UsageRow[] }>('/api/settings/usage'),
  aiQuota: ({ agent, fresh }: { agent?: string; fresh?: boolean }) =>
    jsonReq<{ agents: AgentQuota[] }>(`/api/settings/quota?${new URLSearchParams({ ...(agent && { agent }), ...(fresh && { fresh: '1' }) })}`),
  aiContext: (mode: string, lang: string) => jsonReq<AiContext>(`/api/settings/context?${new URLSearchParams({ mode, lang })}`),
  notes: (report: string) => jsonReq<{ notes: Note[] }>(`/api/annotations?report=${encodeURIComponent(report)}`),
  saveNotes: (report: string, notes: Note[]) =>
    jsonReq<{ notes: Note[] }>(`/api/annotations?report=${encodeURIComponent(report)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes }) }),
  trustReport: () => jsonReq<{ ok: boolean }>('/api/trust', { method: 'POST' }),
  terminal: () => jsonReq<{ on: boolean; installed: boolean }>('/api/settings/terminal'),
  saveTerminal: (on: boolean) => jsonReq<{ on: boolean; installed: boolean }>('/api/settings/terminal', { method: 'POST', body: JSON.stringify({ on }) }),
  aiSettings: () => jsonReq<AiSettings>('/api/settings/ai'),
  saveAiSettings: (change: Partial<Omit<AiSettings, 'problem'>>) =>
    jsonReq<AiSettings>('/api/settings/ai', { method: 'POST', body: JSON.stringify(change) }),
  chatApprove: (id: string, decision: ApprovalDecision) =>
    jsonReq<{ ok: boolean }>('/api/chat/approve', { method: 'POST', body: JSON.stringify({ id, decision }) }),
  chatOpenTerminal: (provider: string) =>
    jsonReq<{ opened: boolean; command: string }>('/api/chat/open-terminal', {
      method: 'POST',
      body: JSON.stringify({ provider, action: 'login' }),
    }),
  /** The question before the web. Without an answer: what this conversation already said about the open report */
  chatWeb: (chat: string, given?: WebAnswer) =>
    jsonReq<{ answer: WebAnswer | null; used: boolean }>('/api/chat/web', { method: 'POST', body: JSON.stringify({ chat, ...given }) }),
  chatStop: (turnId: string) =>
    jsonReq<{ ok: boolean }>('/api/chat/stop', { method: 'POST', body: JSON.stringify({ turnId }) }),
  chatAppChanges: (turnId: string) =>
    jsonReq<AppChanges>(`/api/chat/app-changes?turnId=${encodeURIComponent(turnId)}`),
  chatAppRollback: (turnId: string) =>
    jsonReq<{ restored: string[]; conflicts: string[] }>('/api/chat/app-rollback', {
      method: 'POST',
      body: JSON.stringify({ turnId }),
    }),
  renderStatus: (id: string) => jsonReq<RenderStatus>(`/api/render/status?id=${encodeURIComponent(id)}`),
  stopRender: (id: string) => jsonReq<{ stopped: boolean }>('/api/render/stop', { method: 'POST', body: JSON.stringify({ id }) }),
  /** `acceptWrites`: the mark of the queries the user agreed to run (see WritingQueries) */
  render: async (format: 'PDF' | 'HTML', params: Record<string, string>, acceptWrites?: string, renderId?: string) => {
    const res = await apiFetch('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, params, acceptWrites, renderId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw apiError(err.error || `Render failed (${res.status})`, err.code, err.detail);
    }
    const renderMs = Number(res.headers.get('x-render-ms') || 0);
    const errors = decodeURIComponent(res.headers.get('x-render-errors') || '');
    const problems = parseProblems(res.headers.get('x-render-problems'));
    if (format === 'HTML') {
      const html = await res.text();
      return { format, html, pdfUrl: null, areas: [] as PdfArea[], renderMs, errors, problems };
    }
    const blob = await res.blob();
    const pdfUrl = URL.createObjectURL(blob);
    // Without the positions the PDF still shows: only the click to select is missing
    const key = res.headers.get('x-render-map');
    const map = key ? await apiFetch(`/api/render-map/${key}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
    return { format, html: null, pdfUrl, areas: (map?.areas || []) as PdfArea[], renderMs, errors, problems };
  },
};
