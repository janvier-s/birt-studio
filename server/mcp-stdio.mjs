#!/usr/bin/env node
// The BIRT tools: their definitions and what they do, used by the bridge (`TOOLS`, `runTool`), and the MCP program that
// agents start. That program only talks to the bridge, which decides on each call (ai-gate.mjs).
import { createInterface } from 'node:readline';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { maskText } from './redact.mjs';
import { searchDocs } from './doc-search.mjs';
import { readExternalKey, writePrivate } from './studio-home.mjs';

let previewDir;
const DAEMON = process.env.BIRT_DAEMON_URL || 'http://127.0.0.1:4170';

/** How the bridge reaches the daemon, the page and the selection. Set by the bridge only. */
let host = { headers: () => ({}), notify: () => {}, selected: () => null, withConnection: (_url, body) => body };
export function connectTools(next) {
  host = { ...host, ...next };
}

async function api(path, opts = {}) {
  const body = opts.body ? await host.withConnection(path, opts.body) : opts.body;
  const res = await fetch(`${DAEMON}${path}`, {
    method: opts.method || 'GET',
    headers: { ...host.headers(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(maskText(data?.error || `HTTP ${res.status}: ${text.slice(0, 300)}`));
  }
  return data;
}

async function elementId(args) {
  const id = args.id ?? (await host.selected());
  if (id == null) throw new Error('No element id provided and nothing is currently selected.');
  return id;
}

function summarizeTree(nodes, depth = 0) {
  if (!Array.isArray(nodes) || depth > 6) return [];
  return nodes.map((n) => {
    const item = {
      id: n.id,
      type: n.type,
      ...(n.displayLabel ? { label: n.displayLabel } : n.name ? { name: n.name } : {}),
      ...(n.text ? { text: String(n.text).slice(0, 80) } : {}),
      ...(n.resultSetColumn ? { col: n.resultSetColumn } : {}),
      ...(n.colSpan > 1 ? { colSpan: n.colSpan } : {}),
      ...(n.rowSpan > 1 ? { rowSpan: n.rowSpan } : {}),
    };
    if (Array.isArray(n.slots)) {
      const slots = {};
      for (const s of n.slots) {
        if (s.children?.length) slots[s.name] = summarizeTree(s.children, depth + 1);
      }
      if (Object.keys(slots).length) item.slots = slots;
    }
    return item;
  });
}

/** What a parameter asks, apart from its name and its type: said when it is made, or changed later */
const PARAMETER_ANSWERS = ['promptText', 'defaultValue', 'defaultValues', 'required', 'hidden', 'multiple', 'choices', 'list'];
export { TOOLS } from './mcp-tools.mjs';

export async function runTool(name, args = {}) {
  switch (name) {
    case 'birt_search_docs':
      return searchDocs(args.query, args.source);
    case 'birt_get_state': {
      const [report, selectedElementId, file] = await Promise.all([
        api('/api/report'),
        host.selected(),
        api('/api/file-state').catch(() => null),
      ]);
      return {
        path: report.path,
        fileName: report.fileName,
        reportId: report.id,
        selectedElementId,
        // Another program wrote the file: a save would replace its work
        ...(file?.changed ? { fileChangedOnDisk: true } : {}),
        units: report.units,
        canUndo: report.canUndo,
        ...(report.axelorLogins?.length ? { axelorLogins: report.axelorLogins } : {}),
        canRedo: report.canRedo,
        parameters: report.parameters.map((p) => ({
          id: p.id,
          name: p.name,
          dataType: p.dataType,
          defaultValue: p.defaultValue,
          ...(p.multiple ? { multiple: true, defaultValues: p.defaultValues } : {}),
          ...(p.choices?.length ? { choices: p.choices } : {}),
          ...(p.list ? { list: { ...p.list, ...(p.after ? { after: p.after } : {}) } } : {}),
        })),
        dataSources: (report.dataSources || []).map((ds) => ({
          id: ds.id,
          name: ds.name,
          ...(ds.extensionId ? { extensionId: ds.extensionId } : {}),
        })),
        dataSets: (report.dataSets || []).map((d) => ({
          id: d.id,
          name: d.name,
          dataSource: d.dataSource,
          ...(Array.isArray(d.columns) ? { columns: d.columns.map((c) => `${c.name}:${c.dataType}`) } : {}),
          ...(d.computedColumns?.length ? { computedColumns: d.computedColumns } : {}),
          ...(d.filters?.length ? { filters: d.filters } : {}),
          ...(d.hasBeforeOpenScript ? { hasBeforeOpenScript: true } : {}),
          ...(d.hasScript ? { hasScript: true } : {}),
          ...(d.hasDdlStatements ? { hasDdlStatements: true } : {}),
        })),
        ...(report.pageVariables?.length ? { pageVariables: report.pageVariables.map(({ name, type, value }) => ({ name, type, value })) } : {}),
        styles: report.styles.map((s) => ({ id: s.id, name: s.name })),
        masterPages: summarizeTree(report.masterPages),
        body: summarizeTree(report.body),
      };
    }
    case 'birt_get_element': {
      const id = await elementId(args);
      const el = await api(`/api/element/${id}`);
      let props = el.properties || [];
      if (args.group) {
        const g = args.group.toLowerCase();
        props = props.filter((p) => String(p.group || '').toLowerCase().includes(g));
      }
      if (args.onlySet) {
        props = props.filter((p) => p.isLocal || p.isSet);
      }
      return {
        id: el.id,
        type: el.type,
        name: el.name,
        slots: el.slots,
        properties: props.map((p) => ({
          name: p.name,
          displayName: p.displayName,
          group: p.group,
          type: p.type,
          value: p.value,
          isLocal: p.isLocal,
          defaultValue: p.defaultValue,
          ...(p.origin ? { origin: p.origin } : {}),
          ...(p.choices ? { choices: p.choices.map((c) => c.name) } : {}),
          ...(p.structMembers ? { structMembers: p.structMembers.map((m) => m.name) } : {}),
        })),
        scripts: (el.scripts || []).map((s) => ({ name: s.name, value: s.value })),
      };
    }
    case 'birt_rename_element': {
      const id = await elementId(args);
      if (args.preview) return await api(`/api/element/${id}/rename`, { method: 'POST', body: { name: args.name, preview: true } });
      await api(`/api/element/${id}/rename`, {
        method: 'POST',
        body: { name: args.name ?? '' },
      });
      host.notify(`rename:${id}`);
      return { ok: true, id, name: args.name ?? '' };
    }
    case 'birt_rename_binding': {
      const body = { name: args.name, newName: args.newName, ...(args.preview ? { preview: true } : {}) };
      const res = await api(`/api/element/${args.id}/rename-binding`, { method: 'POST', body });
      if (args.preview) return res;
      host.notify(`rename-binding:${args.id}`);
      return { ok: true, count: res.count, name: args.newName };
    }
    case 'birt_save_style': {
      const body = {};
      if (args.name !== undefined) body.name = args.name;
      if (args.properties) body.properties = Object.fromEntries(Object.entries(args.properties).map(([k, v]) => [k, v === '' ? null : v]));
      if (args.stripes || args.removeStripes) body.stripes = args.removeStripes ? null : args.stripes;
      const res = await api(args.id != null ? `/api/style/${args.id}` : '/api/style', { method: 'POST', body });
      host.notify(`style:${res.id}`);
      return { ok: true, id: res.id };
    }
    case 'birt_import_css': {
      const body = { css: args.css, replace: Boolean(args.replace), preview: Boolean(args.preview), ...(args.names?.length ? { names: args.names } : {}) };
      const { report, ...res } = await api('/api/styles/css', { method: 'POST', body });
      if (!args.preview) host.notify('styles:css');
      return res;
    }
    case 'birt_batch_rename': {
      const items = Array.isArray(args.items) ? args.items : [];
      const res = await api('/api/elements/rename-batch', {
        method: 'POST',
        body: { items },
      });
      host.notify(`rename-batch:${res.count}`);
      return { ok: true, count: res.count };
    }
    case 'birt_set_property': {
      const id = await elementId(args);
      const res = await api(`/api/element/${id}/property`, {
        method: 'POST',
        body: { name: args.name, value: args.value, clear: Boolean(args.clear) },
      });
      host.notify(`property:${id}:${args.name}`);
      const updated = (res.element?.properties || []).find((p) => p.name === args.name)
        || (res.element?.scripts || []).find((s) => s.name === args.name);
      return { ok: true, id, property: args.name, value: updated?.value ?? null, isLocal: updated?.isLocal ?? false };
    }
    case 'birt_get_expression_context': {
      const id = await elementId(args);
      const query = new URLSearchParams({ property: args.property });
      if (args.member) query.set('member', args.member);
      if (args.index != null) query.set('index', args.index);
      const ctx = await api(`/api/element/${id}/expression-context?${query}`);
      const line = (item) => `${item.insert}${item.dataType ? ` : ${item.dataType}` : ''}`;
      return {
        ...ctx,
        columns: ctx.columns.map((c) => `${line(c)} (${c.origin})`),
        parameters: ctx.parameters.map(line),
        variables: ctx.variables.map(line),
        functions: ctx.functions.map((f) => `${f.insert.replace(/[^.]+$/, '')}${f.signature}${f.axelorOnly ? ' (Axelor only)' : ''}`),
      };
    }
    case 'birt_check_expression':
      return await api('/api/expression/check', { method: 'POST', body: { expression: args.expression } });
    case 'birt_mutate_structure': {
      await api(`/api/element/${args.id}/structure`, {
        method: 'POST',
        body: { name: args.name, action: args.action, index: args.index, item: args.item },
      });
      host.notify(`structure:${args.id}:${args.name}`);
      return { ok: true, id: args.id, name: args.name, action: args.action };
    }
    case 'birt_add_element': {
      const res = await api('/api/element/add', { method: 'POST', body: args });
      host.notify(`add:${res.newId}`);
      return { ok: true, newId: res.newId };
    }
    case 'birt_add_master_page': {
      const res = await api('/api/master-page', { method: 'POST', body: args });
      host.notify(`master-page:${res.newId}`);
      return { ok: true, newId: res.newId };
    }
    case 'birt_move_element': {
      await api(`/api/element/${args.id}/move`, {
        method: 'POST',
        body: {
          targetParentId: args.targetParentId,
          targetSlotName: args.targetSlotName,
          position: args.position,
        },
      });
      host.notify(`move:${args.id}`);
      return { ok: true, id: args.id, targetParentId: args.targetParentId };
    }
    case 'birt_duplicate_element': {
      const res =
        args.targetParentId != null
          ? await api(`/api/element/${args.id}/paste`, {
              method: 'POST',
              body: { targetParentId: args.targetParentId, position: args.position },
            })
          : await api(`/api/element/${args.id}/duplicate`, { method: 'POST', body: {} });
      host.notify(`duplicate:${res.newId}`);
      return { ok: true, newId: res.newId };
    }
    case 'birt_table_op': {
      const res = await api(`/api/table/${args.id}/op`, {
        method: 'POST',
        body: args,
      });
      host.notify(`table-op:${args.op}:${args.id}`);
      return { ok: true, op: args.op, focusId: res.focusId };
    }
    case 'birt_delete_element': {
      await api(`/api/element/${args.id}`, { method: 'DELETE' });
      host.notify(`delete:${args.id}`);
      return { ok: true, deletedId: args.id };
    }
    case 'birt_create_data_source': {
      const body = { kind: args.kind, name: args.name };
      for (const key of ['odaDriverClass', 'odaURL', 'odaUser', 'odaPassword', 'homeFolder', 'xmlFile']) {
        if (args[key] !== undefined) body[key] = args[key];
      }
      const res = await api('/api/data/source', { method: 'POST', body });
      host.notify(`data-source:${args.name}`);
      const created = res.report?.dataSources?.find((ds) => ds.name === args.name);
      return {
        ok: true,
        id: res.id ?? res.newId ?? created?.id ?? null,
        name: args.name,
        kind: args.kind,
      };
    }
    case 'birt_create_parameter': {
      const body = {};
      for (const key of ['name', 'dataType', ...PARAMETER_ANSWERS]) if (args[key] !== undefined) body[key] = args[key];
      const res = await api('/api/data/parameter', { method: 'POST', body });
      host.notify(`parameter:${args.name}`);
      return { ok: true, id: res.id, name: args.name };
    }
    case 'birt_change_parameter': {
      const body = {};
      for (const key of PARAMETER_ANSWERS) if (args[key] !== undefined) body[key] = args[key];
      if (args.removeList === true) body.list = null;
      await api(`/api/data/parameter/${Number(args.id)}`, { method: 'POST', body });
      host.notify(`parameter:${args.id}`);
      return { ok: true, id: args.id };
    }
    case 'birt_manage_dataset_rule': {
      const body = { op: args.op };
      const fields = args.rule === 'filter' ? ['expr', 'operator', 'value1', 'value2'] : ['name', 'dataType', 'expression', 'aggregateFunction', 'filterExpression'];
      for (const key of ['index', ...fields]) if (args[key] !== undefined) body[key] = args[key];
      const res = await api(`/api/data/dataset/${args.id}/${args.rule}`, { method: 'POST', body });
      host.notify(`dataset-rule:${args.id}`);
      const dataSet = res.report?.dataSets?.find((d) => d.id === args.id);
      return { ok: true, id: args.id, index: res.index, computedColumns: dataSet?.computedColumns ?? [], filters: dataSet?.filters ?? [] };
    }
    case 'birt_manage_page_variable': {
      const body = { op: args.op };
      for (const key of ['oldName', 'name', 'type', 'value']) if (args[key] !== undefined) body[key] = args[key];
      const res = await api('/api/variables', { method: 'POST', body });
      host.notify(`variable:${args.name ?? args.oldName}`);
      return { ok: true, pageVariables: res.report?.pageVariables ?? [] };
    }
    case 'birt_connect_query': {
      const url = `/api/data/dataset/${args.id}/inputs`;
      if (!args.inputs?.length && !Array.isArray(args.among)) return await api(url);
      const res = await api(url, { method: 'POST', body: { ...(args.inputs?.length ? { inputs: args.inputs } : {}), ...(Array.isArray(args.among) ? { among: args.among } : {}) } });
      host.notify(`connect-query:${args.id}`);
      return { ok: true, ...(res.columnsError ? { columnsError: res.columnsError } : {}), ...(await api(url)) };
    }
    case 'birt_create_data_set': {
      const body = { kind: args.kind, name: args.name, dataSource: args.dataSource };
      for (const key of ['queryText', 'extensionId', 'openScript', 'fetchScript', 'columns']) {
        if (args[key] !== undefined) body[key] = args[key];
      }
      const res = await api('/api/data/dataset', { method: 'POST', body });
      host.notify(`data-set:${args.name}`);
      const created = res.report?.dataSets?.find((d) => d.name === args.name);
      return {
        ok: true,
        id: res.id ?? res.newId ?? created?.id ?? null,
        name: args.name,
        kind: args.kind,
        dataSource: args.dataSource,
        columnCount: created?.columns?.length ?? (Array.isArray(args.columns) ? args.columns.length : 0),
        hasDdlStatements: Boolean(created?.hasDdlStatements),
      };
    }
    case 'birt_preview_data': {
      const body = { mode: args.mode || 'auto' };
      if (args.maxRows !== undefined) body.maxRows = args.maxRows;
      // Set by the bridge once the user agreed, never by the agent
      if (args.allowDdl === true) body.allowDdl = true;
      return await api(`/api/data/dataset/${args.id}/preview`, {
        method: 'POST',
        body,
      });
    }
    case 'birt_bind_column': {
      const body = {};
      for (const key of [
        'columnName',
        'bindingName',
        'displayName',
        'dataType',
        'expression',
        'aggregateFunction',
        'aggregateOn',
        'filterExpr',
        'separator',
        'ascending',
        'targetCellId',
        'targetParentId',
        'targetSlotName',
        'createHeaderLabel',
        'dataSetName',
      ]) {
        if (args[key] !== undefined) body[key] = args[key];
      }
      const res = await api(`/api/table/${args.id}/bind-column`, {
        method: 'POST',
        body,
      });
      host.notify(`bind-column:${args.id}:${res.bindingName || args.bindingName || args.columnName}`);
      return {
        ok: true,
        tableId: args.id,
        bindingName: res.bindingName ?? args.bindingName ?? args.columnName,
        dataItemId: res.dataItemId ?? null,
        headerLabelId: res.headerLabelId ?? null,
      };
    }
    case 'birt_manage_table_group': {
      const body = { action: args.action };
      for (const key of [
        'groupId',
        'name',
        'keyExpr',
        'sortDirection',
        'addHeaderRow',
        'addFooterRow',
        'repeatHeader',
        'pageBreakBefore',
        'pageBreakAfter',
      ]) {
        if (args[key] !== undefined) body[key] = args[key];
      }
      const res = await api(`/api/table/${args.id}/group`, {
        method: 'POST',
        body,
      });
      host.notify(`table-group:${args.action}:${args.id}`);
      return {
        ok: true,
        tableId: args.id,
        action: args.action,
        groupId: res.groupId ?? args.groupId ?? null,
        name: args.name ?? null,
      };
    }
    case 'birt_render_preview': {
      const format = (args.format || 'PDF').toUpperCase();
      const res = await fetch(`${DAEMON}/api/render`, {
        method: 'POST',
        headers: { ...host.headers(), 'Content-Type': 'application/json' },
        // Set by the bridge once the user agreed, never by the agent
        body: JSON.stringify(await host.withConnection('/api/render', { format, params: args.params || {}, locale: args.locale, timeZone: args.timeZone, singleSheet: args.singleSheet === true, allowDdl: args.allowDdl === true })),
      });
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok) {
        // The answer is the reason, not a document
        let reason = buf.toString('utf8');
        try {
          const answer = JSON.parse(reason);
          reason = answer.error || reason;
          if (answer.detail?.problems?.some((p) => p.elementId || p.places)) reason += `\nProblems: ${JSON.stringify(answer.detail.problems)}`;
        } catch {
          // Not JSON: keep the text
        }
        throw new Error(maskText(reason));
      }
      if (!previewDir) {
        previewDir = mkdtempSync(path.join(os.tmpdir(), 'birt-preview-'));
        process.once('exit', () => rmSync(previewDir, { recursive: true, force: true }));
      }
      const outFile = path.join(previewDir, `birt-studio-preview.${format.toLowerCase()}`);
      writePrivate(outFile, buf);
      return {
        ok: res.ok,
        format,
        bytes: buf.length,
        renderMs: Number(res.headers.get('x-render-ms') || 0),
        errors: decodeURIComponent(res.headers.get('x-render-errors') || ''),
        problems: JSON.parse(decodeURIComponent(res.headers.get('x-render-problems') || '[]')),
        missingFonts: JSON.parse(decodeURIComponent(res.headers.get('x-render-missing-fonts') || '[]')),
        savedTo: outFile,
      };
    }
    case 'birt_check_report': {
      const { isAxelor, counts, findings } = await api(`/api/diagnostics${args.axelor === undefined ? '' : `?axelor=${args.axelor ? 1 : 0}`}`);
      return {
        isAxelor,
        counts,
        findings: findings.map(({ severity, category, elementId, elementName, messageEn, fixPromptEn }) => ({ severity, category, elementId, elementName, message: messageEn, fix: fixPromptEn })),
      };
    }
    case 'birt_clean_axelor_logins': {
      const res = await api('/api/axelor/clean-logins', { method: 'POST', body: {} });
      if (res.removed) host.notify('axelor-logins');
      return { ok: true, removed: res.removed };
    }
    case 'birt_undo': {
      await api('/api/undo', { method: 'POST', body: {} });
      host.notify('undo');
      return { ok: true };
    }
    case 'birt_save': {
      const res = await api('/api/save', { method: 'POST', body: { force: args.force === true } });
      host.notify('save');
      return res;
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ---- The program started by an agent ----

/** The bridge and the key of this answer, from the file named by --session. Without it: an agent outside BIRT Studio. */
function readSession() {
  const at = process.argv.indexOf('--session');
  if (at > 0) return JSON.parse(readFileSync(process.argv[at + 1], 'utf8'));
  const bridge = process.env.BIRT_BRIDGE_URL || 'http://127.0.0.1:4171';
  return { bridge, key: () => readExternalKey(new URL(bridge).port) };
}

function serve() {
  const session = readSession();
  const running = new Map(); // id of the request -> AbortController

  async function ask(route, body, signal) {
    let res;
    try {
      res = await fetch(`${session.bridge}/api/ai/${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Birt-Ai-Key': typeof session.key === 'function' ? session.key() : session.key },
        body: JSON.stringify(body),
        signal,
      });
    } catch (err) {
      throw new Error(signal?.aborted ? 'Cancelled' : `BIRT Studio is not running (${err.message})`);
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 404) throw new Error('Restart BIRT Studio: this version of its AI tools is newer than the running app.');
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);

  async function handle({ id, method, params }, signal) {
    try {
      if (method === 'initialize') {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'birt-studio', version: '0.1.0' },
          },
        });
      } else if (method === 'tools/list') {
        send({ jsonrpc: '2.0', id, result: { tools: (await ask('tools', {}, signal)).tools } });
      } else if (method === 'tools/call') {
        const { result } = await ask('tool', { name: params?.name, arguments: params?.arguments || {} }, signal);
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } });
      } else if (method === 'ping') {
        send({ jsonrpc: '2.0', id, result: {} });
      } else if (id !== undefined) {
        send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
      }
    } catch (err) {
      if (id !== undefined) {
        send({
          jsonrpc: '2.0',
          id,
          result: { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] },
        });
      }
    }
  }

  let chain = Promise.resolve();
  createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', (line) => {
    let req;
    try {
      req = JSON.parse(line);
    } catch {
      return;
    }
    if (!req || typeof req.method !== 'string') {
      send({ jsonrpc: '2.0', id: req?.id ?? null, error: { code: -32600, message: 'Invalid Request' } });
      return;
    }
    // The agent gave up: its question must not stay on screen
    if (req.method === 'notifications/cancelled') return running.get(req.params?.requestId)?.abort();
    if (req.method?.startsWith('notifications/')) return;
    const control = new AbortController();
    running.set(req.id, control);
    chain = chain.then(() => handle(req, control.signal)).finally(() => running.delete(req.id));
  });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) serve();
