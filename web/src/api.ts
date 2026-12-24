import type { PdfArea } from './lib/pdf-areas';
import type {
  AppChanges,
  BindTableColumnPayload,
  ChatProvider,
  ChatTestResult,
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DataPreviewResult,
  DesignFileEntry,
  ElementInspector,
  ManageTableGroupPayload,
  PreviewDataSetPayload,
  ReportSnapshot,
} from './types';

async function jsonReq<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  health: () =>
    jsonReq<{ ok: boolean; birtVersion: string; openPath: string | null; defaultDir?: string }>('/api/health'),
  listFiles: (dir: string) =>
    jsonReq<{ dir: string; files: DesignFileEntry[] }>(`/api/files?dir=${encodeURIComponent(dir)}`),
  openReport: (path: string) =>
    jsonReq<ReportSnapshot>('/api/open', { method: 'POST', body: JSON.stringify({ path }) }),
  getReport: () => jsonReq<ReportSnapshot>('/api/report'),
  getElement: (id: number) => jsonReq<ElementInspector>(`/api/element/${id}`),
  setProperty: (id: number, name: string, value: unknown, clear = false) =>
    jsonReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(
      `/api/element/${id}/property`,
      { method: 'POST', body: JSON.stringify({ name, value, clear }) },
    ),
  renameElement: (id: number, name: string) =>
    jsonReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(
      `/api/element/${id}/rename`,
      { method: 'POST', body: JSON.stringify({ name }) },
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
    jsonReq<{ ok: boolean; element: ElementInspector; report: ReportSnapshot }>(
      `/api/element/${id}/structure`,
      { method: 'POST', body: JSON.stringify({ name, action, ...opts }) },
    ),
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
  deleteElement: (id: number) =>
    jsonReq<{ ok: boolean; report: ReportSnapshot }>(`/api/element/${id}`, { method: 'DELETE' }),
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
    jsonReq<{ ok: boolean; id?: number; newId?: number; report: ReportSnapshot }>('/api/data/dataset', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  previewDataSet: async (id: number, payload: PreviewDataSetPayload = {}): Promise<DataPreviewResult> => {
    const res = await fetch(`/api/data/dataset/${id}/preview`, {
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
      throw new Error(errText || `HTTP ${res.status}`);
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
  applyXml: (xml: string) =>
    jsonReq<ReportSnapshot>('/api/xml', { method: 'POST', body: JSON.stringify({ xml }) }),
  save: (path?: string) =>
    jsonReq<{ ok: boolean; path: string }>('/api/save', {
      method: 'POST',
      body: JSON.stringify(path ? { path } : {}),
    }),
  setSelection: (selectedElementId: number | null) =>
    fetch('/api/selection', {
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
  chatOpenTerminal: (provider: string, action: 'chat' | 'login') =>
    jsonReq<{ opened: boolean; command: string }>('/api/chat/open-terminal', {
      method: 'POST',
      body: JSON.stringify({ provider, action }),
    }),
  chatStop: (turnId: string) =>
    jsonReq<{ ok: boolean }>('/api/chat/stop', { method: 'POST', body: JSON.stringify({ turnId }) }),
  chatAppChanges: (turnId: string) =>
    jsonReq<AppChanges>(`/api/chat/app-changes?turnId=${encodeURIComponent(turnId)}`),
  chatAppRollback: (turnId: string) =>
    jsonReq<{ restored: string[]; conflicts: string[] }>('/api/chat/app-rollback', {
      method: 'POST',
      body: JSON.stringify({ turnId }),
    }),
  render: async (format: 'PDF' | 'HTML', params: Record<string, string>) => {
    const res = await fetch('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, params }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `Render failed (${res.status})`);
    }
    const renderMs = Number(res.headers.get('x-render-ms') || 0);
    const errors = res.headers.get('x-render-errors') || '';
    if (format === 'HTML') {
      const html = await res.text();
      return { format, html, pdfUrl: null, areas: [] as PdfArea[], renderMs, errors };
    }
    const blob = await res.blob();
    const pdfUrl = URL.createObjectURL(blob);
    // Without the positions the PDF still shows: only the click to select is missing
    const key = res.headers.get('x-render-map');
    const map = key ? await fetch(`/api/render-map/${key}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
    return { format, html: null, pdfUrl, areas: (map?.areas || []) as PdfArea[], renderMs, errors };
  },
};
