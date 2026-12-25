import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import {
  AXELOR_INVOICE_REPORT,
  CLASSIC_MODELS_REPORT,
  ROOT_DIR,
  findNode,
  findSlot,
  startTestStack,
} from './_harness.mjs';

describe('Milestone 2A: Data Explorer, Preview, Bindings, and Table Groups', () => {
  let stack;
  let openSnapshot;
  let mockOrdersDsId = null;
  let ddlDsId = null;
  let existingDsId = null;

  before(async () => {
    assert.ok(
      existsSync(CLASSIC_MODELS_REPORT),
      `Sample report not found at ${CLASSIC_MODELS_REPORT}`,
    );
    stack = await startTestStack({ daemonPort: 4181, bridgePort: 4180, externalLevel: 'apply' });
    const res = await stack.bridgeFetch('/api/open', {
      method: 'POST',
      json: { path: CLASSIC_MODELS_REPORT },
    });
    assert.equal(res.status, 200, 'POST /api/open must return 200');
    openSnapshot = await res.json();
    existingDsId = openSnapshot.dataSets?.[0]?.id ?? null;
  });

  after(async () => {
    if (stack) await stack.stop();
  });

  test('Enriched ReportSnapshot includes extensionId, dataset columns/flags, and table bindings/groups', () => {
    const ds0 = openSnapshot.dataSources[0];
    assert.ok(ds0, 'Expected at least one DataSource');
    assert.equal(typeof ds0.extensionId, 'string', 'dataSources[0].extensionId must be a string');
    assert.ok(ds0.extensionId.length > 0, 'dataSources[0].extensionId must be non-empty');

    const dset0 = openSnapshot.dataSets[0];
    assert.ok(dset0, 'Expected at least one DataSet');
    assert.ok(
      Array.isArray(dset0.columns) && dset0.columns.length > 0,
      'dataSets[0].columns must be a non-empty array',
    );
    for (const col of dset0.columns) {
      assert.equal(typeof col.name, 'string', 'Each column must have string name');
      assert.equal(typeof col.dataType, 'string', 'Each column must have string dataType');
    }
    assert.equal(
      typeof dset0.hasBeforeOpenScript,
      'boolean',
      'dataSets[0].hasBeforeOpenScript must be boolean',
    );
    assert.equal(
      typeof dset0.hasDdlStatements,
      'boolean',
      'dataSets[0].hasDdlStatements must be boolean',
    );

    const table = findNode(openSnapshot.body, (n) => n.type === 'Table');
    assert.ok(table, 'Expected a Table node in body');
    assert.ok(
      Array.isArray(table.boundDataColumns),
      'Table node must include boundDataColumns array',
    );
    assert.ok(
      table.boundDataColumns.length > 0,
      'ClassicModels Table should have non-empty boundDataColumns',
    );
    assert.ok(
      Array.isArray(table.tableGroups),
      'Table node must include tableGroups array',
    );
  });

  test('POST /api/data/source creates script and jdbc DataSources and undo removes last created', async () => {
    const scriptRes = await stack.bridgeFetch('/api/data/source', {
      method: 'POST',
      json: { kind: 'script', name: 'TestScriptDS' },
    });
    assert.equal(scriptRes.status, 200, 'Creating script DataSource must return 200');
    const scriptData = await scriptRes.json();
    assert.equal(scriptData.ok, true);
    assert.ok(
      scriptData.report.dataSources.some((ds) => ds.name === 'TestScriptDS'),
      'TestScriptDS must appear in report.dataSources',
    );

    const jdbcRes = await stack.bridgeFetch('/api/data/source', {
      method: 'POST',
      json: {
        kind: 'jdbc',
        name: 'TestJdbcDS',
        odaDriverClass: 'org.postgresql.Driver',
        odaURL: 'jdbc:postgresql://localhost:5432/demo',
        odaUser: 'demo',
      },
    });
    assert.equal(jdbcRes.status, 200, 'Creating jdbc DataSource must return 200');
    const jdbcData = await jdbcRes.json();
    assert.equal(jdbcData.ok, true);
    assert.ok(
      jdbcData.report.dataSources.some((ds) => ds.name === 'TestScriptDS'),
      'TestScriptDS must remain in report.dataSources',
    );
    assert.ok(
      jdbcData.report.dataSources.some((ds) => ds.name === 'TestJdbcDS'),
      'TestJdbcDS must appear in report.dataSources',
    );

    const undoRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoRes.status, 200);
    const undone = await undoRes.json();
    assert.ok(
      !undone.dataSources.some((ds) => ds.name === 'TestJdbcDS'),
      'Undo must remove TestJdbcDS',
    );
    assert.ok(
      undone.dataSources.some((ds) => ds.name === 'TestScriptDS'),
      'Undo must keep TestScriptDS intact',
    );

    const xmlRes = await stack.bridgeFetch('/api/data/source', {
      method: 'POST',
      json: { kind: 'xml', name: 'TestXmlDS', xmlFile: 'sample.xml' },
    });
    assert.equal(xmlRes.status, 200, 'Creating xml DataSource must return 200');
    const xmlData = await xmlRes.json();
    assert.equal(xmlData.ok, true);
    const xmlDs = xmlData.report.dataSources.find((ds) => ds.name === 'TestXmlDS');
    assert.ok(xmlDs, 'TestXmlDS must appear in report.dataSources');
    assert.ok(
      String(xmlDs.extensionId || '').includes('xml'),
      `Expected xml extensionId, got ${xmlDs.extensionId}`,
    );
    assert.ok(
      xmlData.report.xml.includes('sample.xml'),
      'XML DataSource xmlFile ("sample.xml") must be persisted in report XML',
    );

    const undoXmlRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoXmlRes.status, 200);
    const afterUndoXml = await undoXmlRes.json();
    assert.ok(
      !afterUndoXml.dataSources.some((ds) => ds.name === 'TestXmlDS'),
      'Undo must remove TestXmlDS',
    );
  });

  test('POST /api/data/dataset creates Scripted DataSet and ODA DDL DataSet flagged with hasDdlStatements', async () => {
    const scriptDsRes = await stack.bridgeFetch('/api/data/dataset', {
      method: 'POST',
      json: {
        kind: 'script',
        name: 'MockOrdersDS',
        dataSource: 'TestScriptDS',
        columns: [
          { name: 'order_id', dataType: 'integer' },
          { name: 'customer_name', dataType: 'string' },
          { name: 'total_amount', dataType: 'decimal' },
        ],
      },
    });
    assert.equal(scriptDsRes.status, 200, 'Creating Scripted DataSet must return 200');
    const scriptDsData = await scriptDsRes.json();
    assert.equal(scriptDsData.ok, true);
    const mockDs = scriptDsData.report.dataSets.find((d) => d.name === 'MockOrdersDS');
    assert.ok(mockDs, 'MockOrdersDS must appear in report.dataSets');
    assert.equal(mockDs.columns?.length, 3, 'MockOrdersDS must expose 3 columns');
    mockOrdersDsId = mockDs.id;

    const ddlRes = await stack.bridgeFetch('/api/data/dataset', {
      method: 'POST',
      json: {
        kind: 'oda',
        name: 'DdlSafetyTestDS',
        dataSource: 'Classic Models',
        queryText: 'DROP FUNCTION IF EXISTS x; SELECT 1 AS id',
      },
    });
    assert.equal(ddlRes.status, 200, 'Creating ODA DataSet with DDL SQL must return 200');
    const ddlData = await ddlRes.json();
    assert.equal(ddlData.ok, true);
    const ddlDs = ddlData.report.dataSets.find((d) => d.name === 'DdlSafetyTestDS');
    assert.ok(ddlDs, 'DdlSafetyTestDS must appear in report.dataSets');
    assert.equal(ddlDs.hasDdlStatements, true, 'DDL DataSet must have hasDdlStatements === true');
    ddlDsId = ddlDs.id;
  });

  test('POST /api/data/dataset/{id}/preview supports mock mode, DDL Safety Guard, and auto fallback', async () => {
    // 1. Mock preview on MockOrdersDS
    const targetMockId = mockOrdersDsId ?? 999991;
    const mockRes = await stack.bridgeFetch(`/api/data/dataset/${targetMockId}/preview`, {
      method: 'POST',
      json: { mode: 'mock', maxRows: 5 },
    });
    assert.equal(mockRes.status, 200, 'Mock preview must return HTTP 200');
    const mockData = await mockRes.json();
    assert.equal(mockData.ok, true);
    assert.equal(mockData.mode, 'mock');
    assert.equal(mockData.columns.length, 3);
    assert.equal(mockData.rows.length, 5);

    for (const row of mockData.rows) {
      assert.ok(row && typeof row === 'object', 'Each preview row must be an object or array');
      const orderId = Array.isArray(row) ? row[0] : row.order_id;
      const customerName = Array.isArray(row) ? row[1] : row.customer_name;
      const totalAmount = Array.isArray(row) ? row[2] : row.total_amount;
      assert.equal(typeof orderId, 'number', `order_id must be number, got ${typeof orderId}`);
      assert.equal(typeof customerName, 'string', `customer_name must be string, got ${typeof customerName}`);
      assert.equal(typeof totalAmount, 'number', `total_amount must be number, got ${typeof totalAmount}`);
    }

    // 2. DDL Safety Guard on DDL dataset in live mode with allowDdl=false
    const targetDdlId = ddlDsId ?? 999992;
    const ddlRes = await stack.bridgeFetch(`/api/data/dataset/${targetDdlId}/preview`, {
      method: 'POST',
      json: { mode: 'live', allowDdl: false },
    });
    assert.equal(ddlRes.status, 400, 'Live preview of DDL dataset with allowDdl=false must return HTTP 400');
    const ddlData = await ddlRes.json();
    assert.equal(ddlData.ok, false);
    assert.match(
      String(ddlData.error || ''),
      /ddl.*safety.*guard|safety.*guard/i,
      `Error message must mention DDL Safety Guard, got: ${ddlData.error}`,
    );

    // 3. Auto preview on existing ClassicModels dataset (live or mock fallback)
    assert.ok(existingDsId != null, 'Expected existing dataset ID from ClassicModels report');
    const autoRes = await stack.bridgeFetch(`/api/data/dataset/${existingDsId}/preview`, {
      method: 'POST',
      json: { mode: 'auto', maxRows: 5 },
    });
    assert.equal(autoRes.status, 200, 'Auto preview on existing ClassicModels dataset must return 200');
    const autoData = await autoRes.json();
    assert.equal(autoData.ok, true);
    assert.ok(
      autoData.mode === 'live' || autoData.mode === 'mock',
      `Expected mode "live" or "mock", got ${autoData.mode}`,
    );
    assert.ok(Array.isArray(autoData.columns) && autoData.columns.length > 0, 'columns must be non-empty');
    assert.ok(Array.isArray(autoData.rows) && autoData.rows.length > 0, 'rows must be non-empty');
  });

  test('POST /api/table/{id}/bind-column binds detail column with single undo and supports SUM aggregation', async () => {
    const repRes = await stack.bridgeFetch('/api/report');
    assert.equal(repRes.status, 200);
    const rep = await repRes.json();
    const table = findNode(rep.body, (n) => n.type === 'Table');
    assert.ok(table, 'Expected a Table node in body');

    const detailRows = findSlot(table, 'detail')?.children ?? [];
    assert.ok(detailRows.length > 0, 'Expected at least one detail row');
    const detailCells = findSlot(detailRows[0], 'cells')?.children ?? [];
    assert.ok(detailCells.length > 0, 'Expected at least one detail cell');
    const targetCellId = detailCells[0].id;

    // 1. Bind PRODUCTNAME into target detail cell + header label, then undo in one step
    const bindRes = await stack.bridgeFetch(`/api/table/${table.id}/bind-column`, {
      method: 'POST',
      json: {
        columnName: 'PRODUCTNAME',
        bindingName: 'test_bound_col',
        displayName: 'Test Product',
        dataType: 'string',
        targetCellId,
        createHeaderLabel: true,
      },
    });
    assert.equal(bindRes.status, 200, 'POST /api/table/{id}/bind-column must return 200');
    const bindData = await bindRes.json();
    assert.equal(bindData.ok, true);
    assert.equal(bindData.bindingName, 'test_bound_col');
    assert.equal(typeof bindData.dataItemId, 'number', 'dataItemId must be a number');

    const boundTable = findNode(bindData.report.body, (n) => n.id === table.id);
    assert.ok(
      boundTable.boundDataColumns.some((c) => c.name === 'test_bound_col'),
      'test_bound_col must appear in table.boundDataColumns',
    );
    assert.ok(
      findNode(bindData.report.body, (n) => n.id === bindData.dataItemId),
      'Created DataItem must exist in report body',
    );

    const undoRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoRes.status, 200);
    const undone = await undoRes.json();
    const revertedTable = findNode(undone.body, (n) => n.id === table.id);
    assert.ok(
      !revertedTable.boundDataColumns.some((c) => c.name === 'test_bound_col'),
      'Single undo must revert test_bound_col binding',
    );
    assert.equal(
      findNode(undone.body, (n) => n.id === bindData.dataItemId),
      null,
      'Single undo must remove created DataItem',
    );

    // 2. Bind SUM aggregation
    const aggRes = await stack.bridgeFetch(`/api/table/${table.id}/bind-column`, {
      method: 'POST',
      json: {
        columnName: 'QUANTITYORDERED',
        bindingName: 'total_qty_sum',
        displayName: 'Total Qty',
        dataType: 'decimal',
        aggregateFunction: 'SUM',
        expression: 'dataSetRow["QUANTITYORDERED"]',
      },
    });
    assert.equal(aggRes.status, 200, 'Binding SUM aggregation must return 200');
    const aggData = await aggRes.json();
    assert.equal(aggData.ok, true);
    const aggTable = findNode(aggData.report.body, (n) => n.id === table.id);
    const sumCol = aggTable.boundDataColumns.find((c) => c.name === 'total_qty_sum');
    assert.ok(sumCol, 'total_qty_sum must appear in table.boundDataColumns');
    assert.equal(sumCol.aggregateFunction, 'SUM', 'aggregateFunction must be SUM');
  });

  test('POST /api/table/{id}/group supports add, update sortDirection/repeatHeader, and remove', async () => {
    const repRes = await stack.bridgeFetch('/api/report');
    assert.equal(repRes.status, 200);
    const rep = await repRes.json();
    const table = findNode(rep.body, (n) => n.type === 'Table');
    assert.ok(table, 'Expected a Table node in body');

    // 1. Add group with repeatHeader=true, header and footer rows
    const addRes = await stack.bridgeFetch(`/api/table/${table.id}/group`, {
      method: 'POST',
      json: {
        action: 'add',
        name: 'ByProductLine',
        keyExpr: 'row["PRODUCTLINE"]',
        sortDirection: 'asc',
        addHeaderRow: true,
        addFooterRow: true,
        repeatHeader: true,
      },
    });
    assert.equal(addRes.status, 200, 'Adding table group must return 200');
    const addData = await addRes.json();
    assert.equal(addData.ok, true);
    assert.equal(typeof addData.groupId, 'number', 'groupId must be a number');
    const tableAfterAdd = findNode(addData.report.body, (n) => n.id === table.id);
    const addedGroup = tableAfterAdd.tableGroups.find((g) => g.name === 'ByProductLine');
    assert.ok(addedGroup, 'ByProductLine must appear in tableGroups');
    assert.equal(addedGroup.sortDirection, 'asc');
    assert.equal(addedGroup.repeatHeader, true, 'repeatHeader must be true after add');
    assert.equal(addedGroup.hasHeader, true, 'hasHeader must be true when addHeaderRow=true');
    assert.equal(addedGroup.hasFooter, true, 'hasFooter must be true when addFooterRow=true');

    // 2. Update group sortDirection -> desc and repeatHeader -> false
    const updRes = await stack.bridgeFetch(`/api/table/${table.id}/group`, {
      method: 'POST',
      json: {
        action: 'update',
        groupId: addData.groupId,
        name: 'ByProductLine',
        sortDirection: 'desc',
        repeatHeader: false,
      },
    });
    assert.equal(updRes.status, 200, 'Updating table group must return 200');
    const updData = await updRes.json();
    assert.equal(updData.ok, true);
    const tableAfterUpd = findNode(updData.report.body, (n) => n.id === table.id);
    const updatedGroup = tableAfterUpd.tableGroups.find((g) => g.name === 'ByProductLine');
    assert.ok(updatedGroup, 'ByProductLine must still exist after update');
    assert.equal(updatedGroup.sortDirection, 'desc');
    assert.equal(updatedGroup.repeatHeader, false, 'repeatHeader must toggle to false after update');
    assert.equal(updatedGroup.hasHeader, true, 'hasHeader must remain true');
    assert.equal(updatedGroup.hasFooter, true, 'hasFooter must remain true');

    // 3. Remove group
    const remRes = await stack.bridgeFetch(`/api/table/${table.id}/group`, {
      method: 'POST',
      json: {
        action: 'remove',
        groupId: addData.groupId,
        name: 'ByProductLine',
      },
    });
    assert.equal(remRes.status, 200, 'Removing table group must return 200');
    const remData = await remRes.json();
    assert.equal(remData.ok, true);
    const tableAfterRem = findNode(remData.report.body, (n) => n.id === table.id);
    assert.ok(
      !tableAfterRem.tableGroups.some((g) => g.name === 'ByProductLine'),
      'ByProductLine must be removed from tableGroups',
    );
  });

  test('Final warm PDF render after 2A mutations returns HTTP 200 and valid %PDF-', async () => {
    const res = await stack.bridgeFetch('/api/render', {
      method: 'POST',
      // A data set added above holds a DROP: the render needs the user's agreement
      json: { format: 'PDF', allowDdl: true },
    });
    assert.equal(res.status, 200, 'Final PDF render must return HTTP 200');
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-', 'Rendered output must start with %PDF-');
    assert.ok(buf.length > 5000, `Expected PDF > 5000 bytes, got ${buf.length}`);
  });

  test('MCP stdio exposes all 5 Milestone 2A tools and executes birt_preview_data', async () => {
    assert.ok(existingDsId != null, 'Expected existing dataset ID from ClassicModels report');

    const mcpScript = path.join(ROOT_DIR, 'server', 'mcp-stdio.mjs');
    const child = spawn(process.execPath, [mcpScript], {
      cwd: ROOT_DIR,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        BIRT_DAEMON_URL: stack.daemonUrl,
        BIRT_BRIDGE_URL: stack.bridgeUrl,
      },
    });

    const pending = new Map();
    const rl = createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let msg;
      try {
        msg = JSON.parse(trimmed);
      } catch {
        return;
      }
      if (msg.id !== undefined && pending.has(msg.id)) {
        const { resolve, timer } = pending.get(msg.id);
        clearTimeout(timer);
        pending.delete(msg.id);
        resolve(msg);
      }
    });

    function rpc(id, method, params = {}) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`MCP RPC timeout for ${method} (id=${id})`));
        }, 10000);
        pending.set(id, { resolve, timer });
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });
    }

    try {
      const initRes = await rpc(1, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'birt-studio-qa', version: '1.0.0' },
      });
      assert.equal(initRes.result?.serverInfo?.name, 'birt-studio');

      const listRes = await rpc(2, 'tools/list');
      const toolNames = (listRes.result?.tools || []).map((t) => t.name);
      const expected2ATools = [
        'birt_create_data_source',
        'birt_create_data_set',
        'birt_preview_data',
        'birt_bind_column',
        'birt_manage_table_group',
      ];
      for (const toolName of expected2ATools) {
        assert.ok(
          toolNames.includes(toolName),
          `MCP tools/list must include ${toolName} (found: ${toolNames.join(', ')})`,
        );
      }

      const callRes = await rpc(3, 'tools/call', {
        name: 'birt_preview_data',
        arguments: { id: existingDsId, mode: 'mock', maxRows: 3 },
      });
      assert.ok(!callRes.result?.isError, `birt_preview_data returned error: ${JSON.stringify(callRes.result)}`);
      const textPayload = callRes.result?.content?.[0]?.text;
      assert.equal(typeof textPayload, 'string', 'MCP tool response must contain JSON text content');
      const parsed = JSON.parse(textPayload);
      assert.equal(parsed.ok, true);
      assert.equal(parsed.mode, 'mock');
      assert.ok(Array.isArray(parsed.columns) && parsed.columns.length > 0, 'Preview columns must be non-empty');
      assert.equal(parsed.rows.length, 3, 'Preview rows length must match maxRows=3');
    } finally {
      rl.close();
      try {
        child.stdin.end();
      } catch {
        // Ignore
      }
      if (child.exitCode === null) {
        child.kill('SIGTERM');
      }
    }
  });

  test('Axelor 1 MB Invoice.rptdesign opens cleanly, detects DDL/beforeOpen, and previews in mock mode without disk mutation', async (t) => {
    if (!existsSync(AXELOR_INVOICE_REPORT)) {
      t.skip(`Axelor Invoice.rptdesign not present at ${AXELOR_INVOICE_REPORT}`);
      return;
    }

    const beforeStat = statSync(AXELOR_INVOICE_REPORT);

    const openRes = await stack.bridgeFetch('/api/open', {
      method: 'POST',
      json: { path: AXELOR_INVOICE_REPORT },
    });
    assert.equal(openRes.status, 200, 'Opening Axelor Invoice.rptdesign must return HTTP 200');
    const axelorReport = await openRes.json();
    assert.ok(
      Array.isArray(axelorReport.dataSets) && axelorReport.dataSets.length > 0,
      'Axelor Invoice.rptdesign must contain datasets',
    );

    const hasDdl = axelorReport.dataSets.some((d) => d.hasDdlStatements === true);
    const hasBeforeOpen = axelorReport.dataSets.some((d) => d.hasBeforeOpenScript === true);
    assert.ok(
      hasDdl || hasBeforeOpen,
      'Expected at least one Axelor dataset with hasDdlStatements or hasBeforeOpenScript',
    );
    assert.equal(hasDdl, true, 'Axelor Invoice.rptdesign should flag at least one dataset with hasDdlStatements === true');

    const targetDs =
      axelorReport.dataSets.find((d) => Array.isArray(d.columns) && d.columns.length > 0) ||
      axelorReport.dataSets[0];
    const prevRes = await stack.bridgeFetch(`/api/data/dataset/${targetDs.id}/preview`, {
      method: 'POST',
      json: { mode: 'mock', maxRows: 5 },
    });
    assert.equal(prevRes.status, 200, 'Mock preview on Axelor dataset must return HTTP 200');
    const prevData = await prevRes.json();
    assert.equal(prevData.ok, true);
    assert.equal(prevData.mode, 'mock');
    assert.ok(Array.isArray(prevData.rows) && prevData.rows.length > 0, 'Mock preview must return rows');

    const afterStat = statSync(AXELOR_INVOICE_REPORT);
    assert.equal(afterStat.size, beforeStat.size, 'Axelor Invoice.rptdesign size on disk must remain unchanged');
    assert.equal(afterStat.mtimeMs, beforeStat.mtimeMs, 'Axelor Invoice.rptdesign mtime on disk must remain unchanged');
  });
});
