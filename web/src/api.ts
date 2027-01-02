import { styleError } from './lib/style-text';
import type { StyleChange } from './lib/style-form';
import { apiFetch, REPORT_CHANGED } from './lib/page-key';
import { browserId, FILE_LIMITS, FileError, type ChatFile, type ReadyFile } from './lib/chat-files';
import { VoiceProblem, type VoiceModelId, type VoiceState } from './lib/voice';
import { logEvent } from './lib/log';
import { parseProblems } from './lib/render-problems';
import type { RenderStatus } from './lib/render-wait';
import type { Note } from './lib/annotations';
import type { Finding, ReviewPage } from './lib/pdf-review';
import type { ChosenFile, GitChanges, GitState, ReportCommit, BothSides, SecretFile, Share, ShareSeen, VersionList, VersionSettings, VersionSummary } from './lib/versions';
import type { FontLibrary } from './lib/font-library';
import type { FeatureId, FeatureUsageSummary } from './lib/usage';
import type { TemplateCheck, TemplateList } from './lib/templates';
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
  Diagnostics,
  ElementInspector,
  ExpressionCheck,
  ExpressionContext,
  ExpressionPlace,
  ManageTableGroupPayload,
  ParameterChoice,
  ParamValue,
  PreviewDataSetPayload,
  UpdateDataSetPayload,
  ReportSnapshot,
  ComputedColumnInfo,
  DatabaseSchema,
  FilterCondInfo,
} from './types';

/** `code` names the errors that the page explains itself, with `detail` in its message */
export type ApiError = Error & { code?: string; detail?: string; /** Of a render: where it was */ phase?: string | null } & GitRefusal;

/** Of a commit: what Git or a check answered, the programs or the passwords to ask about, the files it is about */
type GitRefusal = { said?: string; programs?: string[]; secrets?: SecretFile[]; paths?: string[]; both?: BothSides[]; address?: string; branch?: string };

/** An edit that stopped at the question about a rename: nothing changed, and there is no error to show */
export const NOT_RENAMED = 'NOT_RENAMED';

/** Detail of PARAM_NAME, PARAM_LEFT and IN_USE errors: the element, and what uses it */
export type InUse = { name: string; ids: number[] };
/** Detail of a PASTE_MISSING error: the names this report lacks, by kind */
export type PasteMissing = Partial<Record<'dataSet' | 'otherDataSet' | 'column' | 'parameter' | 'style' | 'image' | 'other', string[]>>;
/** Detail of a DDL_BLOCKED render: `mark` stands for the report as it was when these queries were shown */
export type WritingQueries = { mark: string; queries: { name: string; source: string; text: string }[] };

/** Detail of a VERSION error: what the BIRT version of the file does not know. `features` is empty for a file too old to be kept as it was. */
export type VersionNeed = { from: string; to: string; birt: string; features: string[]; keepable: boolean };
export type VersionChoice = 'keep' | 'raise';

const apiError = (message: string, code?: string, detail?: string, { said, programs, secrets, paths, both, address, branch }: GitRefusal = {}): ApiError => {
  // With a code the page asks a question: not a failure
  // An empty window asks too: nothing is wrong
  if (!message.startsWith('No report open')) logEvent(code ? 'warning' : 'error', message);
  return Object.assign(new Error(styleError(code, detail, document.documentElement.lang) ?? message), { code, detail, said, programs, secrets, paths, both, address, branch });
};

/** The latest edit of an element: reading an expression waits for it */
let lastEdit: Promise<unknown> = Promise.resolve();

function editReq<T>(url: `/api/${string}`, body: unknown, report?: string): Promise<T> {
  const edit = jsonReq<T>(url, {
    method: 'POST',
    ...(report !== undefined && { headers: { 'Content-Type': 'application/json', 'X-Birt-Report': encodeURIComponent(report) } }),
    body: JSON.stringify(body),
  });
  lastEdit = edit.catch(() => {});
  return edit;
}

/** Typed XML on its way replaces the whole report: a later request must not overtake it */
let xmlApply: Promise<unknown> = Promise.resolve();

const EDIT = /^\/api\/(elements?|table|data|styles?|variables|master-page|paste|xml|undo|redo|axelor)\b(?!.*\/(copy|check|preview|connection-test|parameter-choices|schema)$)/;
let answered = 0;
let editSeq = 0;
let lastEditFailure: { seq: number; message: string } | null = null;
const onTheirWay = new Set<Promise<unknown>>();
/** Sequence number of the last edit sent so callers can detect failures from edits triggered afterward */
export const editMark = () => editSeq;

/** Waits for in-flight edits to settle, reporting whether they finished in time and whether any failed */
export async function waitEdits(timeoutMs = 5000, sinceSeq?: number): Promise<{ settled: boolean; failed: boolean; error?: string }> {
  const pending = [...onTheirWay];
  if (pending.length > 0) {
    let timer: ReturnType<typeof setTimeout>;
    const settled = await Promise.race([
      Promise.allSettled(pending).then(() => true),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      }),
    ]).finally(() => clearTimeout(timer));
    if (!settled) return { settled: false, failed: false };
  }
  if (sinceSeq !== undefined && lastEditFailure && lastEditFailure.seq > sinceSeq) {
    return { settled: true, failed: true, error: lastEditFailure.message };
  }
  return { settled: true, failed: false };
}

/** True when all edits sent before now settled within the timeout; false if timed out */
export const editsAnswered = (timeoutMs = 5000): Promise<boolean> => waitEdits(timeoutMs).then((r) => r.settled);

function jsonReq<T>(url: `/api/${string}`, init?: RequestInit): Promise<T> {
  const request = send<T>(url, init);
  const edit = !!init?.method && EDIT.test(url);
  if (!edit && url !== '/api/report') return request;
  const before = answered;
  // Overtaken by the answer to a later request: the report it brings may be the older one, so the engine is asked again
  if (edit) {
    const seq = ++editSeq;
    onTheirWay.add(request);
    request
      .then(
        () => {},
        (err) => {
          lastEditFailure = { seq, message: String(err?.message || err || '') };
        },
      )
      .finally(() => onTheirWay.delete(request));
  }
  request.then(() => void (answered++ !== before && edit && dispatchEvent(new Event(REPORT_CHANGED))), () => {});
  return request;
}

async function send<T>(url: `/api/${string}`, init?: RequestInit): Promise<T> {
  await xmlApply;
  const res = await apiFetch(url, {
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw apiError(data.error || `HTTP ${res.status}`, data.code, data.detail, data);
  }
  return data as T;
}

type RuleOp = { op: 'add' | 'update' | 'remove'; index?: number };
export type DatasetColumnRule = RuleOp & Partial<ComputedColumnInfo>;
export type DatasetFilterRule = RuleOp & Partial<FilterCondInfo>;

export interface NewParameter {
  name: string;
  promptText?: string;
  dataType: string;
  /** Dates as 2026-12-31, decimals as 12.5 */
  defaultValue?: string;
  required?: boolean;
  hidden?: boolean;
  /** Several answers at once: needs a list */
  multiple?: boolean;
  defaultValues?: string[];
  /** A fixed list. Null for none */
  choices?: { value: string; label?: string }[] | null;
  /** A list read by a data set, that may depend on the parameter `after` */
  list?: { dataSet: string; valueColumn: string; labelColumn?: string; after?: string } | null;
}

/** What a list read by a query offers now */
export interface ParameterChoices {
  choices: ParameterChoice[];
  /** The parameter to answer first */
  waitsFor?: string;
  error?: string;
  code?: string;
  /** The list is longer */
  more?: boolean;
}

/** One "?" of a query, and where its value comes from */
export interface QueryInput {
  position: number;
  parameter?: string;
  column?: string;
  formula?: string;
}

export interface QueryInputs {
  inputs: QueryInput[];
  /** The columns of the row around, when a table inside a table shows the query */
  columns: { name: string; dataType: string }[];
  /** The rows kept: those whose column is one of the answers */
  among: QueryAmong[];
}

export interface QueryAmong {
  column: string;
  parameter: string;
}

export interface AiSetupState {
  /** The free installation exists for this computer */
  possible: boolean;
  size?: number;
  installed: boolean;
  /** Set while it works */
  step?: 'download' | 'unpack' | 'models';
  done?: number;
  problem?: string;
  /** The free model that would answer. `private`: its provider keeps nothing */
  model?: { id: string; label: string; private: boolean };
  agents: { id: string; label: string; installed: boolean; canInstall: boolean }[];
}

/** A saved connection as the page knows it: its password stays with the server */
export interface SavedConnection { id: string; name: string; driver: string; url: string; user: string; hasPassword: boolean; writes: 'never' | 'ask' | 'allow'; aiWrites: boolean }
export interface SavedConnections { connections: SavedConnection[]; chosen: string | null }
type ConnectionDraft = Partial<SavedConnection> & { password?: string };

/** The BIRT files of the report folders. `open`: the open report */
export interface WorkspaceEntry { name: string; path: string; kind: 'dir' | 'file'; ext?: string; size?: number; mtimeMs?: number; reportCount?: number; open?: boolean }
export interface WorkspaceFolder { dir: string; parentDir: string | null; entries: WorkspaceEntry[]; roots: string[] }
export type WorkspaceSearchKind = 'all' | 'sql' | 'scripts' | 'labels' | 'fields' | 'xml';
/** `start` and `length`: where the found text is in the snippet */
export interface WorkspaceMatch { line: number; column: number; snippet: string; start: number; length: number; kind: Exclude<WorkspaceSearchKind, 'all' | 'xml'> | 'other'; elementId?: number }
export interface WorkspaceSearchFile { path: string; name: string; dir: string; open?: boolean; matches: WorkspaceMatch[] }
export interface WorkspaceSearch { query: string; scannedFiles: number; totalMatches: number; truncated: boolean; files: WorkspaceSearchFile[] }
const workspacePost = <T>(action: string, body: object, signal?: AbortSignal) => jsonReq<T>(`/api/workspace/${action}`, { method: 'POST', body: JSON.stringify(body), signal });

export interface FolderList { dir: string; parent: string | null; folders: { name: string; path: string }[]; drives: string[] }

export const api = {
  health: () =>
    jsonReq<{ ok: boolean; birtVersion: string; openPath: string | null; explicitlyClosed?: boolean; defaultDir?: string }>('/api/health'),
  /** The fonts the PDF can print. The first answer takes some seconds. */
  connections: () => jsonReq<SavedConnections>('/api/connections'),
  saveConnection: (draft: ConnectionDraft) => jsonReq<{ connection: SavedConnection }>('/api/connections', { method: 'POST', body: JSON.stringify(draft) }),
  removeConnection: (id: string) => jsonReq<SavedConnections>(`/api/connections/${id}`, { method: 'DELETE' }),
  /** For the open BIRT. null: its own address */
  chooseConnection: (id: string | null) => jsonReq<SavedConnections>('/api/connections/choose', { method: 'POST', body: JSON.stringify({ id }) }),
  testSavedConnection: (draft: ConnectionDraft) => jsonReq<{ connected: boolean; code: string; detail?: string }>('/api/connections/test', { method: 'POST', body: JSON.stringify(draft) }),
  /** The folders inside `dir`, for "Parcourir" */
  folders: (dir: string) => jsonReq<FolderList>(`/api/folders?dir=${encodeURIComponent(dir)}`),
  /** The report folders of the settings, kept by the server. `first`: those of this browser, taken only when it has none yet */
  reportFolders: () => jsonReq<{ saved: boolean; folders: string[] }>('/api/settings/folders'),
  saveReportFolders: (folders: readonly string[], first = false) =>
    jsonReq<{ saved: boolean; folders: string[] }>('/api/settings/folders', { method: 'POST', body: JSON.stringify({ folders, first }) }),
  /** The server knows the report folders. Nothing outside them is touched */
  workspaceFiles: (dir: string | undefined) => jsonReq<WorkspaceFolder>(`/api/workspace/files?${new URLSearchParams(dir ? { dir } : {})}`),
  copyWorkspaceFile: (path: string, lang: string) => workspacePost<{ path: string }>('files/copy', { path, lang }),
  renameWorkspaceFile: (path: string, newName: string) => workspacePost<{ path: string }>('files/rename', { path, newName }),
  trashWorkspaceFile: (path: string) => workspacePost('files/trash', { path }),
  revealWorkspaceFile: (path: string) => workspacePost('files/reveal', { path }),
  searchWorkspace: (what: { query: string; dirs: string[]; kind: WorkspaceSearchKind; caseSensitive: boolean }, signal?: AbortSignal) =>
    workspacePost<WorkspaceSearch>('search', what, signal),
  fonts: () => jsonReq<{ families: string[] }>('/api/fonts'),
  /** The short list of fonts to download */
  fontLibrary: () => jsonReq<FontLibrary>('/api/fonts/library'),
  /** `ready`: false when the daemon only sees the change at its next start */
  changeFont: (action: 'install' | 'remove', id: string) =>
    jsonReq<FontLibrary & { ready: boolean }>('/api/fonts/library', { method: 'POST', body: JSON.stringify({ action, id }) }),
  templates: () => jsonReq<TemplateList>('/api/templates'),
  /** Writes a new file, never over another one */
  createFromTemplate: (id: string, file: string) => jsonReq<{ path: string }>('/api/templates/create', { method: 'POST', body: JSON.stringify({ id, file }) }),
  /** Prepares the built-in demo report inside the app home folder */
  openDemoTemplate: () => jsonReq<{ path: string }>('/api/templates/demo', { method: 'POST', body: '{}' }),
  checkTemplate: () => jsonReq<TemplateCheck>('/api/templates/check'),
  /** Makes one from the open report. `removed`: where a password was */
  saveTemplate: (template: { name: string; description: string; picture: string | null }) =>
    jsonReq<TemplateList & { removed: string[] }>('/api/templates/save', { method: 'POST', body: JSON.stringify(template) }),
  removeTemplate: (id: string) => jsonReq<TemplateList>('/api/templates/remove', { method: 'POST', body: JSON.stringify({ id }) }),
  dataDriver: (className: string) =>
    jsonReq<{ installed: boolean; folder: string }>(`/api/data/drivers?class=${encodeURIComponent(className)}`),
  storage: () => jsonReq<{ folder: string; items: { name: 'settings' | 'annotations' | 'usage' | 'trusted' | 'repositories' | 'web' | 'attachments' | 'voice' | 'versions' | 'fonts' | 'templates'; bytes: number; count: number }[] }>('/api/settings/storage'),
  testConnection: (source: { id: number } | ConnectionLogin) =>
    jsonReq<ConnectionAnswer>('/api/data/connection-test', { method: 'POST', body: JSON.stringify(source) }),
  /** `table`: the columns of this one. `connectionId`: a saved connection instead of the one of the report */
  databaseSchema: (id: number, asked: { search?: string; schema?: string; table?: string; connectionId?: string }) =>
    jsonReq<DatabaseSchema | { ok: false; code: string; detail: string; error: string }>(`/api/data/source/${id}/schema`, { method: 'POST', body: JSON.stringify(asked) }),
  changeComputedColumn: (id: number, rule: DatasetColumnRule) =>
    editReq<{ ok: boolean; index: number; report: ReportSnapshot }>(`/api/data/dataset/${id}/computed-column`, rule),
  changeDatasetFilter: (id: number, rule: DatasetFilterRule) =>
    editReq<{ ok: boolean; index: number; report: ReportSnapshot }>(`/api/data/dataset/${id}/filter`, rule),
  /** `agreed`: delete it although formulas read it */
  changeVariable: (change: { op: 'add' | 'update' | 'remove'; oldName?: string; name?: string; type?: 'page' | 'report'; value?: string; agreed?: boolean }) =>
    editReq<{ ok: boolean; report: ReportSnapshot }>('/api/variables', change),
  /** Writes the columns of a preview in the report. The notice makes the window read the report again. */
  keepColumns: async (id: number, columns: unknown[]) => {
    await editReq(`/api/data/dataset/${id}/columns`, { columns });
    await jsonReq('/api/notify', { method: 'POST', body: JSON.stringify({ reason: 'columns' }) });
  },
  listFiles: (dir: string) =>
    jsonReq<{ dir: string; files: DesignFileEntry[] }>(`/api/files?dir=${encodeURIComponent(dir)}`),
  openReport: (path: string, expectedPath: string | null, discardXml?: string) =>
    jsonReq<ReportSnapshot>('/api/open', { method: 'POST', body: JSON.stringify({ path, expectedPath, discardXml }) }),
  closeReport: (path: string, discardXml?: string) => jsonReq<{ ok: boolean }>('/api/close', { method: 'POST', body: JSON.stringify({ path, discardXml }) }),
  getReport: () => jsonReq<ReportSnapshot>('/api/report'),
  getElement: (id: number) => jsonReq<ElementInspector>(`/api/element/${id}`),
  /** `agreed`: the user said yes to rename a parameter and its uses */
  setProperty: (id: number, name: string, value: unknown, clear = false, agreed?: boolean) =>
    editReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(`/api/element/${id}/property`, { name, value, clear, agreed, ...(name === 'name' && !agreed ? { ask: true } : {}) }),
  /** Several properties in one undo step. The notice makes the window read the report again. */
  setProperties: async (id: number, changes: { id?: number; name: string; value?: string; clear?: boolean }[]) => {
    await editReq(`/api/element/${id}/properties`, { changes });
    await jsonReq('/api/notify', { method: 'POST', body: JSON.stringify({ reason: 'format' }) });
  },
  /** The same or different values on several elements, in one undo step. An empty value takes the property off. */
  setPropertyBatch: (edits: { id: number; name: string; value: unknown }[]) => {
    const [first] = edits;
    const same = edits.every((edit) => edit.name === first?.name && edit.value === first.value);
    return editReq<{ ok: boolean; applied: number; skipped: number; report: ReportSnapshot }>(
      '/api/elements/set-property-batch',
      same && first ? { ids: edits.map((edit) => edit.id), name: first.name, value: first.value } : { edits },
    );
  },
  /** `agreed`: also when other elements use them */
  deleteBatch: (ids: number[], agreed = false) =>
    editReq<{ ok: boolean; deleted: number; report: ReportSnapshot }>('/api/elements/delete-batch', { ids, agreed }),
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
      { method: 'POST', body: JSON.stringify({ name, agreed, ask: !agreed }) },
    ),
  predefinedStyles: () => jsonReq<{ names: string[] }>('/api/styles/predefined'),
  /** Without an id, a new style */
  saveStyle: (id: number | null, change: StyleChange, agreed?: boolean) =>
    editReq<{ ok: boolean; id: number; report: ReportSnapshot }>(id == null ? '/api/style' : `/api/style/${id}`, { ...change, ask: !agreed }),
  cssStyles: (css: string, report?: string) =>
    editReq<{ styles: { name: string; exists: boolean; style?: Record<string, string>; ignored?: string[] }[]; unsupported: string[] }>('/api/styles/css', { css, preview: true }, report),
  importCss: (css: string, names: string[], replace: boolean, report?: string) =>
    editReq<{ styles: { id: number; name: string }[]; report: ReportSnapshot }>('/api/styles/css', { css, names, replace }, report),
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
    agreed?: boolean,
  ) =>
    editReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(`/api/element/${id}/structure`, { name, action, ...opts, ...(name === 'boundDataColumns' && !agreed ? { ask: true } : {}) }),
  /** `like`: the page whose size is taken. `from`: the element that starts the new pages. */
  addMasterPage: (page: { name: string; orientation?: string; like?: number; from?: number }) =>
    jsonReq<{ ok: boolean; newId: number; report: ReportSnapshot }>('/api/master-page', { method: 'POST', body: JSON.stringify(page) }),
  addElement: (payload: {
    parentId?: number;
    slotId?: number;
    slotName?: string;
    type: string;
    text?: string;
    cols?: number;
    rows?: number;
    position?: number;
    /** What a new image shows, in the same undo step. `data` is base64 */
    picture?: { name: string; data: string };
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
  updateDataSet: (id: number, payload: UpdateDataSetPayload) =>
    jsonReq<{ ok: boolean; id: number; report: ReportSnapshot; columnsError?: string }>(`/api/data/dataset/${id}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createParameter: (payload: NewParameter) =>
    jsonReq<{ ok: boolean; id: number; report: ReportSnapshot }>('/api/data/parameter', { method: 'POST', body: JSON.stringify(payload) }),
  changeParameter: (id: number, payload: Omit<NewParameter, 'name' | 'dataType'>) =>
    jsonReq<{ ok: boolean; id: number; report: ReportSnapshot }>(`/api/data/parameter/${id}`, { method: 'POST', body: JSON.stringify(payload) }),
  parameterChoices: (params: Record<string, ParamValue>) =>
    jsonReq<{ lists: Record<string, ParameterChoices> }>('/api/data/parameter-choices', { method: 'POST', body: JSON.stringify({ params }) }),
  queryInputs: (id: number) => jsonReq<QueryInputs>(`/api/data/dataset/${id}/inputs`),
  /** `among`: the whole list of kept answers, or nothing to leave it as it is */
  connectQuery: (id: number, inputs: { position: number; parameter?: string; column?: string }[], among?: QueryAmong[]) =>
    jsonReq<{ ok: boolean; report: ReportSnapshot; columnsError?: string }>(`/api/data/dataset/${id}/inputs`, { method: 'POST', body: JSON.stringify({ inputs, among }) }),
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
  /** `axelor`: whether the rules of Axelor apply; by default the report says it */
  getDiagnostics: (axelor?: boolean) => jsonReq<Diagnostics>(`/api/diagnostics${axelor === undefined ? '' : `?axelor=${axelor ? 1 : 0}`}`),
  cleanAxelorLogins: () => jsonReq<{ removed: number; report: ReportSnapshot }>('/api/axelor/clean-logins', { method: 'POST', body: '{}' }),
  undo: () => jsonReq<ReportSnapshot>('/api/undo', { method: 'POST', body: '{}' }),
  redo: () => jsonReq<ReportSnapshot>('/api/redo', { method: 'POST', body: '{}' }),
  /** The report and revision the editor started from must still be current. */
  applyXml: (xml: string, report: string, baseRevision: string) => {
    const apply = jsonReq<ReportSnapshot>('/api/xml', { method: 'POST', body: JSON.stringify({ xml, report, baseRevision }) });
    xmlApply = apply.catch(() => {});
    return apply;
  },
  /** Confirm only the disk revision the user saw. Keep that choice across version prompts. */
  save: (path?: string, diskRevision?: string, version?: VersionChoice, /** Another report than the one on screen */ report?: string) =>
    jsonReq<{ ok: boolean; path: string; revision: string }>('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(report && { 'X-Birt-Report': encodeURIComponent(report) }) },
      body: JSON.stringify({ path, force: diskRevision !== undefined, diskRevision, version }),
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
  featureUsage: (days = 30) => jsonReq<FeatureUsageSummary>(`/api/settings/usage/features?days=${days}`),
  clearFeatureUsage: (days = 30) => jsonReq<FeatureUsageSummary>(`/api/settings/usage/features?days=${days}`, { method: 'DELETE' }),
  recordFeatureEvents: (events: { feature: FeatureId; count: number }[]) =>
    jsonReq<{ ok: boolean }>('/api/settings/usage/events', { method: 'POST', body: JSON.stringify({ events }) }),
  aiQuota: ({ agent, fresh }: { agent?: string; fresh?: boolean }) =>
    jsonReq<{ agents: AgentQuota[] }>(`/api/settings/quota?${new URLSearchParams({ ...(agent && { agent }), ...(fresh && { fresh: '1' }) })}`),
  aiContext: (mode: string, lang: string, eclipseTerms: 'on' | 'off', nextSteps: 'on' | 'off') => jsonReq<AiContext>(`/api/settings/context?${new URLSearchParams({ mode, lang, eclipseTerms, nextSteps })}`),
  notes: (report: string) => jsonReq<{ notes: Note[]; revision: string }>(`/api/annotations?report=${encodeURIComponent(report)}`),
  saveNotes: (report: string, notes: Note[], revision: string) =>
    jsonReq<{ notes: Note[] }>(`/api/annotations?report=${encodeURIComponent(report)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes, revision }) }),
  /** The AI proofreads the pages of the PDF. It has no tool: the answer is notes, kept by the page. */
  reviewPdf: (body: { provider: string; model: string; effort: string; lang: string; pages: ReviewPage[] }, signal: AbortSignal) =>
    jsonReq<{ findings: Finding[]; dropped: number }>('/api/chat/review', { method: 'POST', body: JSON.stringify(body), signal }),
  versions: (report: string) => jsonReq<VersionList>(`/api/versions?${new URLSearchParams({ report })}`),
  reportCommits: (report: string) => jsonReq<{ commits: ReportCommit[] }>(`/api/versions/git?${new URLSearchParams({ report })}`),
  compareCommit: (report: string, id: string) =>
    jsonReq<{ xml: string; current: string; summary: VersionSummary }>(`/api/versions/git/${id}?${new URLSearchParams({ report })}`),
  gitState: (report: string) => jsonReq<GitState>(`/api/versions/git/state?${new URLSearchParams({ report })}`),
  /** What the user can commit: the changed reports, and the files they use */
  gitChanges: (report: string, whole: boolean) => jsonReq<GitChanges>(`/api/versions/git/changes?${new URLSearchParams({ report, ...(whole && { whole: '1' }) })}`),
  /** From the last commit (`xml`) to the disk (`current`), without the passwords: `hidden` says that one of them changed */
  compareChange: (report: string, path: string) =>
    jsonReq<{ xml: string; current: string; summary: VersionSummary; hidden: boolean }>(`/api/versions/git/changes/compare?${new URLSearchParams({ report, path })}`),
  /** For the "Files" list: the reports of `dir` that are not as in the last commit, by path */
  gitMarks: (report: string, dir: string) =>
    jsonReq<{ marks: Record<string, 'changed' | 'new'> }>(`/api/versions/git/marks?${new URLSearchParams({ report, dir })}`),
  /** Without `files`: the open report only */
  gitCommit: (commit: { message: string; files?: ChosenFile[]; allowSecrets?: boolean; allowPrograms?: boolean }) =>
    jsonReq<{ id: string; subject: string }>('/api/versions/git/commit', { method: 'POST', body: JSON.stringify(commit) }),
  gitShare: (report: string) => jsonReq<Share>(`/api/versions/git/share?${new URLSearchParams({ report })}`),
  /** A report changed on both sides, without its passwords. `hidden`: one of them differs */
  compareSides: (report: string, path: string) =>
    jsonReq<{ mine: string; theirs: string; summary: VersionSummary | null; hidden: boolean }>(`/api/versions/git/share/compare?${new URLSearchParams({ report, path })}`),
  gitCheck: (allowed: { allowPrograms?: boolean }) => jsonReq<Share>('/api/versions/git/check', { method: 'POST', body: JSON.stringify(allowed) }),
  gitReceive: (order: ShareSeen & { choices: Record<string, 'mine' | 'theirs'>; lang: string; allowPrograms?: boolean }) =>
    jsonReq<{ id: string; paths: string[]; isOpenChanged: boolean }>('/api/versions/git/receive', { method: 'POST', body: JSON.stringify(order) }),
  gitSend: (order: ShareSeen & { publish?: boolean; allowSecrets?: boolean; allowPrograms?: boolean }) =>
    jsonReq<Share>('/api/versions/git/send', { method: 'POST', body: JSON.stringify(order) }),
  /** Stops what uses the network, and waits for its end */
  gitStop: () => jsonReq<object>('/api/versions/git/stop', { method: 'POST', body: '{}' }),
  gitStart: () => jsonReq<{ root: string }>('/api/versions/git/start', { method: 'POST', body: '{}' }),
  /** As restoreVersion, from a commit */
  restoreCommit: (id: string) => jsonReq<{ xml: string }>(`/api/versions/git/${id}/restore`, { method: 'POST', body: '{}' }),
  compareVersion: (report: string, id: string) =>
    jsonReq<{ xml: string; current: string; summary: VersionSummary }>(`/api/versions/${id}?${new URLSearchParams({ report })}`),
  saveVersion: (name: string) => jsonReq<{ id: string; isNew: boolean }>('/api/versions', { method: 'POST', body: JSON.stringify({ name }) }),
  nameVersion: (id: string, name: string) => jsonReq<{ ok: boolean }>(`/api/versions/${id}/name`, { method: 'POST', body: JSON.stringify({ name }) }),
  /** Saves the state of now as a version, and gives the text of the earlier one. The page then applies it. */
  restoreVersion: (id: string) => jsonReq<{ xml: string }>(`/api/versions/${id}/restore`, { method: 'POST', body: '{}' }),
  /** The other tabs show the restored BIRT too */
  tellRestored: () => jsonReq<{ ok: boolean }>('/api/notify', { method: 'POST', body: JSON.stringify({ reason: 'version' }) }),
  deleteVersion: (report: string, id: string) => jsonReq<{ ok: boolean }>(`/api/versions/${id}?${new URLSearchParams({ report })}`, { method: 'DELETE' }),
  adoptVersions: (from: string) => jsonReq<{ ok: boolean }>('/api/versions/adopt', { method: 'POST', body: JSON.stringify({ from }) }),
  versionSettings: () => jsonReq<VersionSettings>('/api/settings/versions'),
  saveVersionSettings: (change: { auto?: boolean; days?: number }) => jsonReq<VersionSettings>('/api/settings/versions', { method: 'POST', body: JSON.stringify(change) }),
  /** Those of one BIRT, or all of them */
  deleteVersions: (store?: string) => jsonReq<VersionSettings>(`/api/settings/versions${store ? `?${new URLSearchParams({ store })}` : ''}`, { method: 'DELETE' }),
  trustReport: (path?: string, revision?: string) =>
    jsonReq<{ ok: boolean }>('/api/trust', {
      method: 'POST',
      ...(path !== undefined && { headers: { 'Content-Type': 'application/json', 'X-Birt-Report': encodeURIComponent(path) } }),
      ...(path !== undefined || revision !== undefined
        ? { body: JSON.stringify({ ...(path !== undefined && { path }), ...(revision !== undefined && { revision }) }) }
        : {}),
    }),
  terminal: () => jsonReq<{ on: boolean; installed: boolean }>('/api/settings/terminal'),
  saveTerminal: (on: boolean) => jsonReq<{ on: boolean; installed: boolean }>('/api/settings/terminal', { method: 'POST', body: JSON.stringify({ on }) }),
  aiSettings: () => jsonReq<AiSettings>('/api/settings/ai'),
  saveAiSettings: (change: Partial<Omit<AiSettings, 'problem'>>) =>
    jsonReq<AiSettings>('/api/settings/ai', { method: 'POST', body: JSON.stringify(change) }),
  chatApprove: (id: string, decision: ApprovalDecision) =>
    jsonReq<{ ok: boolean }>('/api/chat/approve', { method: 'POST', body: JSON.stringify({ id, decision }) }),
  /** What a first use of the AI needs. `install` starts it: ask again without anything to follow it */
  aiSetup: (action?: 'install' | 'stop') =>
    jsonReq<AiSetupState>('/api/ai-setup', action && { method: 'POST', body: JSON.stringify({ action }) }),
  /** Text of the terminal without its passwords and keys, in their usual forms */
  maskText: (text: string) => jsonReq<{ text: string }>('/api/chat/mask', { method: 'POST', body: JSON.stringify({ text }) }),
  chatOpenTerminal: (provider: string, action: 'login' | 'install' = 'login', dryRun = false) =>
    jsonReq<{ opened: boolean; command: string }>('/api/chat/open-terminal', {
      method: 'POST',
      body: JSON.stringify({ provider, action, dryRun }),
    }),
  /** The question before the web. Without an answer: what this conversation already said about the open report */
  chatWeb: (chat: string, given?: WebAnswer) =>
    jsonReq<{ answer: WebAnswer | null; used: boolean }>('/api/chat/web', { method: 'POST', body: JSON.stringify({ chat, ...given }) }),
  voice: () => jsonReq<VoiceState>('/api/voice'),
  voiceModel: (action: 'download' | 'stop' | 'remove', model: VoiceModelId) => jsonReq<VoiceState>(`/api/voice/${action}`, { method: 'POST', body: JSON.stringify({ model }) }),
  /** Written on this computer. Empty when no word was heard */
  voiceText: async (sound: Uint8Array<ArrayBuffer>, { model, lang, signal }: { model: string; lang: string; signal: AbortSignal }): Promise<string> => {
    const res = await apiFetch(`/api/voice/text?${new URLSearchParams({ model, lang })}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: sound, signal });
    const answer = await res.json().catch(() => null);
    if (!res.ok) throw new VoiceProblem(['engine', 'model', 'busy'].includes(answer?.code) ? answer.code : 'failed', answer?.error || `HTTP ${res.status}`);
    return answer.text;
  },
  /** Keeps a file of a message in the folder of its conversation */
  addChatFile: async (chat: string, { key: _, ...file }: ReadyFile): Promise<ChatFile> => {
    const res = await apiFetch('/api/chat/files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...file, chat, browser: browserId() }) });
    const answer = await res.json().catch(() => null);
    if (!res.ok) throw answer?.code ? new FileError(answer.code, FILE_LIMITS.size) : new Error(answer?.error || `HTTP ${res.status}`);
    return { ...answer.file, chat };
  },
  /** `part`: "text", or the number of a picture */
  chatFilePart: async (chat: string, id: string, part: number | 'text'): Promise<Blob> => {
    const res = await apiFetch(`/api/chat/files?${new URLSearchParams({ chat, id, part: String(part) })}`);
    if (!res.ok) throw new FileError('gone');
    return res.blob();
  },
  /** The files of a conversation that is removed */
  removeChatFiles: (chat: string) => jsonReq<{ ok: boolean }>('/api/chat/files', { method: 'DELETE', body: JSON.stringify({ chat }) }),
  /** Those of this browser whose conversation is not in `keep` */
  sweepChatFiles: (which: { browser: string; keep?: string[]; all?: boolean }) => jsonReq<{ ok: boolean }>('/api/chat/files', { method: 'DELETE', body: JSON.stringify(which) }),
  chatStop: (turnId: string) =>
    jsonReq<{ ok: boolean }>('/api/chat/stop', { method: 'POST', body: JSON.stringify({ turnId }) }),
  /** The report before and after an answer: more than one part when the user worked meanwhile */
  turnComparison: (turnId: string) => jsonReq<{ runs: { before: string; after: string }[] }>(`/api/chat/report-changes?turnId=${encodeURIComponent(turnId)}`),
  /** Refused, with a code, when the report is not exactly as the answer left it */
  revertTurn: (turnId: string) => jsonReq<ReportSnapshot>('/api/chat/report-changes', { method: 'POST', body: JSON.stringify({ turnId }) }),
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
  render: async (format: 'PDF' | 'HTML' | 'DOCX' | 'XLSX' | 'PPTX', params: Record<string, ParamValue>, acceptWrites?: string, renderId?: string, place: { locale?: string; appLocale?: string; timeZone?: string; singleSheet?: boolean; pdfUa?: boolean } = {}) => {
    const res = await apiFetch('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, params, acceptWrites, renderId, ...place }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw Object.assign(apiError(err.error || `Render failed (${res.status})`, err.code, err.detail), { phase: res.headers.get('x-render-phase') });
    }
    const renderMs = Number(res.headers.get('x-render-ms') || 0);
    const trusted = res.headers.get('x-render-trusted') === '1';
    const errors = decodeURIComponent(res.headers.get('x-render-errors') || '');
    const problems = parseProblems(res.headers.get('x-render-problems'));
    const missingFonts: string[] = JSON.parse(decodeURIComponent(res.headers.get('x-render-missing-fonts') || '[]'));
    if (format === 'HTML') {
      const html = await res.text();
      return { format, html, trusted, pdf: null, pdfUrl: null, file: null, areas: [] as PdfArea[], renderMs, errors, problems, missingFonts };
    }
    const blob = await res.blob();
    if (format !== 'PDF') return { format, html: null, trusted, pdf: null, pdfUrl: null, file: blob, areas: [] as PdfArea[], renderMs, errors, problems, missingFonts };
    // Without the positions the PDF still shows: only the click to select is missing
    const key = res.headers.get('x-render-map');
    const map = key ? await apiFetch(`/api/render-map/${key}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
    const pdfUrl = URL.createObjectURL(blob);
    return { format, html: null, trusted, pdf: blob, pdfUrl, file: null, areas: (map?.areas || []) as PdfArea[], renderMs, errors, problems, missingFonts };
  },
};
