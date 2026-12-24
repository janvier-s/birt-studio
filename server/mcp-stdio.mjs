#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';

const DAEMON = process.env.BIRT_DAEMON_URL || 'http://127.0.0.1:4170';
const BRIDGE = process.env.BIRT_BRIDGE_URL || 'http://127.0.0.1:4171';

async function api(base, path, opts = {}) {
  const res = await fetch(`${base}${path}`, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return data;
}

async function notifyUi(reason) {
  try {
    await fetch(`${BRIDGE}/api/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
  } catch {
    // Bridge may not be running in standalone MCP usage
  }
}

async function getSelectedId() {
  try {
    const s = await api(BRIDGE, '/api/selection');
    return s.selectedElementId ?? null;
  } catch {
    return null;
  }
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

const TOOLS = [
  {
    name: 'birt_get_state',
    description:
      'Get the currently open BIRT report outline, selected element ID in the visual builder, datasets, parameters, styles, and undo/redo state.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'birt_get_element',
    description:
      'Get all rom.def properties, choices, current/inherited/default values, and scripts for an element. Omit id to inspect the currently selected element.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'Element numeric ID (defaults to currently selected element)' },
        group: { type: 'string', description: 'Optional group filter (e.g. General, Font & Text, Border, Spacing, Background, Page Break, Visibility, Data & Binding)' },
        onlySet: { type: 'boolean', description: 'If true, return only properties with a set/local value' },
      },
    },
  },
  {
    name: 'birt_rename_element',
    description:
      'Rename a single element in the report outline (including Row, Cell, Column, Grid, Table, Label, Text, Data, Image). Uses ROM name when supported, or BIRT metadata label for unnamed structural elements.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'Element numeric ID (defaults to currently selected element)' },
        name: { type: 'string', description: 'New display name (empty string clears it)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'birt_batch_rename',
    description:
      'Rename multiple report elements in a single atomic CommandStack transaction (undoable with one Ctrl+Z). Always prefer this over repeated birt_rename_element calls when renaming several elements.',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'List of { id, name } pairs to rename',
          items: {
            type: 'object',
            properties: {
              id: { type: 'number', description: 'Element numeric ID' },
              name: { type: 'string', description: 'New display name (empty string clears it)' },
            },
            required: ['id', 'name'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'birt_set_property',
    description:
      'Set or clear any BIRT rom.def property on an element via IDesignEngine (supports Ctrl+Z undo and updates the live UI immediately).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'Element numeric ID (defaults to currently selected element)' },
        name: { type: 'string', description: 'ROM property name (e.g. fontSize, color, backgroundColor, text, borderBottomStyle, paddingLeft, width)' },
        value: { description: 'New property value (string, number, or boolean)' },
        clear: { type: 'boolean', description: 'Set true to clear local override and revert to inherited/default value' },
      },
      required: ['name'],
    },
  },
  {
    name: 'birt_mutate_structure',
    description:
      'Add, update, or remove an entry in a BIRT structure list property (visibility, highlightRules, mapRules, boundDataColumns, filter, sort, paramBindings).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'Element numeric ID' },
        name: { type: 'string', description: 'Structure list property name' },
        action: { type: 'string', enum: ['add', 'update', 'remove'] },
        index: { type: 'number', description: '0-based index for update/remove' },
        item: { type: 'object', description: 'Map of structure member fields for add/update' },
      },
      required: ['id', 'name', 'action'],
    },
  },
  {
    name: 'birt_add_element',
    description: 'Insert a new BIRT element (Label, Text, Data, Image, AutoText, Grid, Table, Row) into a container slot.',
    inputSchema: {
      type: 'object',
      properties: {
        parentId: { type: 'number', description: 'Parent container ID (omit for Report Body)' },
        slotId: { type: 'number', description: 'Slot ID (default 0)' },
        slotName: { type: 'string', description: 'Optional slot name (header, detail, footer, pageHeader, pageFooter)' },
        type: { type: 'string', enum: ['Label', 'Text', 'Data', 'Image', 'AutoText', 'Grid', 'Table', 'Row'] },
        text: { type: 'string', description: 'Optional initial text/content/column name or AutoText type (page-number, total-page)' },
        cols: { type: 'number', description: 'Columns for Grid/Table/Row' },
        rows: { type: 'number', description: 'Rows for Grid' },
      },
      required: ['type'],
    },
  },
  {
    name: 'birt_move_element',
    description: 'Move/reorder or reparent an element into another container slot (Cell, Report Body, Master Page header/footer) in one undoable operation.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'Element numeric ID to move' },
        targetParentId: { type: 'number', description: 'Destination container ID (ReportDesign, Cell, SimpleMasterPage, etc.)' },
        targetSlotName: { type: 'string', description: 'Optional slot name (body, content, pageHeader, pageFooter, header, detail, footer)' },
        position: { type: 'number', description: '0-based index within the target slot (omit to append at end)' },
      },
      required: ['id', 'targetParentId'],
    },
  },
  {
    name: 'birt_duplicate_element',
    description: 'Duplicate an element right after itself in its parent slot (or paste a clone into targetParentId).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'Element numeric ID to duplicate' },
        targetParentId: { type: 'number', description: 'Optional destination container ID (omit to duplicate in place)' },
        position: { type: 'number', description: 'Optional 0-based position when pasting into targetParentId' },
      },
      required: ['id'],
    },
  },
  {
    name: 'birt_table_op',
    description: 'Run an atomic structural operation on a Grid or Table: insertRow, deleteRow, insertColumn, deleteColumn, mergeCells, or splitCell.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'ID of the Grid, Table, Row, Column, or Cell to operate on' },
        op: { type: 'string', enum: ['insertRow', 'deleteRow', 'insertColumn', 'deleteColumn', 'mergeCells', 'splitCell'] },
        slotName: { type: 'string', description: 'For insertRow on Table: header, detail, or footer' },
        direction: { type: 'string', description: 'above/below for insertRow, left/right for insertColumn, right/down for mergeCells' },
        rowIndex: { type: 'number', description: 'Optional 0-based row index' },
        colIndex: { type: 'number', description: 'Optional 0-based column index' },
        cellId: { type: 'number', description: 'Optional Cell ID for mergeCells/splitCell' },
      },
      required: ['id', 'op'],
    },
  },
  {
    name: 'birt_delete_element',
    description: 'Delete an element from the report by numeric ID (undoable).',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'number' } },
      required: ['id'],
    },
  },
  {
    name: 'birt_render_preview',
    description: 'Render the current in-memory report via the warm BIRT ReportEngine to PDF or HTML, returning timing, byte size, and any engine errors.',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['PDF', 'HTML'], default: 'PDF' },
        params: { type: 'object', description: 'Optional report parameter overrides' },
      },
    },
  },
  {
    name: 'birt_undo',
    description: 'Undo the last DesignEngine change.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'birt_save',
    description: 'Save the current report to disk.',
    inputSchema: { type: 'object', properties: {} },
  },
];

async function runTool(name, args = {}) {
  switch (name) {
    case 'birt_get_state': {
      const [report, selectedElementId] = await Promise.all([
        api(DAEMON, '/api/report'),
        getSelectedId(),
      ]);
      return {
        path: report.path,
        fileName: report.fileName,
        reportId: report.id,
        selectedElementId,
        units: report.units,
        canUndo: report.canUndo,
        canRedo: report.canRedo,
        parameters: report.parameters.map((p) => ({
          id: p.id,
          name: p.name,
          dataType: p.dataType,
          defaultValue: p.defaultValue,
        })),
        dataSets: report.dataSets.map((d) => ({
          id: d.id,
          name: d.name,
          dataSource: d.dataSource,
        })),
        styles: report.styles.map((s) => ({ id: s.id, name: s.name })),
        masterPages: summarizeTree(report.masterPages),
        body: summarizeTree(report.body),
      };
    }
    case 'birt_get_element': {
      const id = args.id ?? (await getSelectedId());
      if (id == null) throw new Error('No element id provided and nothing is currently selected.');
      const el = await api(DAEMON, `/api/element/${id}`);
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
          ...(p.choices ? { choices: p.choices.map((c) => c.name) } : {}),
          ...(p.structMembers ? { structMembers: p.structMembers.map((m) => m.name) } : {}),
        })),
        scripts: (el.scripts || []).map((s) => ({ name: s.name, value: s.value })),
      };
    }
    case 'birt_rename_element': {
      const id = args.id ?? (await getSelectedId());
      if (id == null) throw new Error('No element id provided and nothing is currently selected.');
      await api(DAEMON, `/api/element/${id}/rename`, {
        method: 'POST',
        body: { name: args.name ?? '' },
      });
      await notifyUi(`rename:${id}`);
      return { ok: true, id, name: args.name ?? '' };
    }
    case 'birt_batch_rename': {
      const items = Array.isArray(args.items) ? args.items : [];
      const res = await api(DAEMON, '/api/elements/rename-batch', {
        method: 'POST',
        body: { items },
      });
      await notifyUi(`rename-batch:${res.count}`);
      return { ok: true, count: res.count };
    }
    case 'birt_set_property': {
      const id = args.id ?? (await getSelectedId());
      if (id == null) throw new Error('No element id provided and nothing is currently selected.');
      const res = await api(DAEMON, `/api/element/${id}/property`, {
        method: 'POST',
        body: { name: args.name, value: args.value, clear: Boolean(args.clear) },
      });
      await notifyUi(`property:${id}:${args.name}`);
      const updated = (res.element?.properties || []).find((p) => p.name === args.name)
        || (res.element?.scripts || []).find((s) => s.name === args.name);
      return { ok: true, id, property: args.name, value: updated?.value ?? null, isLocal: updated?.isLocal ?? false };
    }
    case 'birt_mutate_structure': {
      await api(DAEMON, `/api/element/${args.id}/structure`, {
        method: 'POST',
        body: { name: args.name, action: args.action, index: args.index, item: args.item },
      });
      await notifyUi(`structure:${args.id}:${args.name}`);
      return { ok: true, id: args.id, name: args.name, action: args.action };
    }
    case 'birt_add_element': {
      const res = await api(DAEMON, '/api/element/add', { method: 'POST', body: args });
      await notifyUi(`add:${res.newId}`);
      return { ok: true, newId: res.newId };
    }
    case 'birt_move_element': {
      await api(DAEMON, `/api/element/${args.id}/move`, {
        method: 'POST',
        body: {
          targetParentId: args.targetParentId,
          targetSlotName: args.targetSlotName,
          position: args.position,
        },
      });
      await notifyUi(`move:${args.id}`);
      return { ok: true, id: args.id, targetParentId: args.targetParentId };
    }
    case 'birt_duplicate_element': {
      const res =
        args.targetParentId != null
          ? await api(DAEMON, `/api/element/${args.id}/paste`, {
              method: 'POST',
              body: { targetParentId: args.targetParentId, position: args.position },
            })
          : await api(DAEMON, `/api/element/${args.id}/duplicate`, { method: 'POST', body: {} });
      await notifyUi(`duplicate:${res.newId}`);
      return { ok: true, newId: res.newId };
    }
    case 'birt_table_op': {
      const res = await api(DAEMON, `/api/table/${args.id}/op`, {
        method: 'POST',
        body: args,
      });
      await notifyUi(`table-op:${args.op}:${args.id}`);
      return { ok: true, op: args.op, focusId: res.focusId };
    }
    case 'birt_delete_element': {
      await api(DAEMON, `/api/element/${args.id}`, { method: 'DELETE' });
      await notifyUi(`delete:${args.id}`);
      return { ok: true, deletedId: args.id };
    }
    case 'birt_render_preview': {
      const format = (args.format || 'PDF').toUpperCase();
      const res = await fetch(`${DAEMON}/api/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format, params: args.params || {} }),
      });
      const buf = Buffer.from(await res.arrayBuffer());
      const outFile = format === 'HTML' ? '/tmp/birt-studio-preview.html' : '/tmp/birt-studio-preview.pdf';
      writeFileSync(outFile, buf);
      return {
        ok: res.ok,
        format,
        bytes: buf.length,
        renderMs: Number(res.headers.get('x-render-ms') || 0),
        errors: res.headers.get('x-render-errors') || '',
        savedTo: outFile,
      };
    }
    case 'birt_undo': {
      await api(DAEMON, '/api/undo', { method: 'POST', body: {} });
      await notifyUi('undo');
      return { ok: true };
    }
    case 'birt_save': {
      const res = await api(DAEMON, '/api/save', { method: 'POST', body: {} });
      await notifyUi('save');
      return res;
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
let chain = Promise.resolve();
rl.on('line', (line) => {
  chain = chain.then(() => handleLine(line));
});

async function handleLine(line) {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (method === 'notifications/initialized') return;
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
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const result = await runTool(params?.name, params?.arguments || {});
      send({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] },
      });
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
