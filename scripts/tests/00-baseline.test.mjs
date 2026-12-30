import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CLASSIC_MODELS_REPORT,
  ROOT_DIR,
  findAllNodes,
  findNode,
  findSlot,
  startTestStack,
  useStandInAgents,
} from './_harness.mjs';

describe('Phase 0 + 1 baseline regression suite', () => {
  let stack;

  before(async () => {
    assert.ok(
      existsSync(CLASSIC_MODELS_REPORT),
      `Sample report not found at ${CLASSIC_MODELS_REPORT}`,
    );
    useStandInAgents();
    stack = await startTestStack({ daemonPort: 4179, bridgePort: 4178 });
  });

  after(async () => {
    if (stack) await stack.stop();
  });

  async function openClassicModels() {
    const res = await stack.bridgeFetch('/api/open', {
      method: 'POST',
      json: { path: CLASSIC_MODELS_REPORT },
    });
    assert.equal(res.status, 200, 'POST /api/open should return HTTP 200');
    return res.json();
  }

  test('GET /api/health returns ok=true and birtVersion=4.26.0', async () => {
    const res = await stack.bridgeFetch('/api/health');
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.birtVersion, '4.26.0');
  });

  test('GET /api/chat/providers exposes truthful Antigravity label and OpenCode models/setupHint', async () => {
    const res = await stack.bridgeFetch('/api/chat/providers');
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.providers) && data.providers.length > 0, 'providers must be non-empty');

    const agy = data.providers.find((p) => p.id === 'antigravity');
    assert.ok(agy, 'Expected antigravity provider');
    assert.equal(agy.label, 'Antigravity');
    assert.ok(!/agy/i.test(agy.label), `antigravity.label must not contain "agy", got: ${agy.label}`);

    const oc = data.providers.find((p) => p.id === 'opencode');
    assert.ok(oc, 'Expected opencode provider');
    assert.ok(Array.isArray(oc.models), 'opencode.models must be an array');

    if (oc.models.length > 0) {
      // Go first, then free, then the other providers
      const rank = { go: 0, free: 1, api: 2 };
      const ranks = oc.models.map((m) => rank[m.source]);
      assert.ok(ranks.every((r) => r !== undefined), 'every OpenCode model must name its source');
      assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), 'sources must not be mixed');
    } else {
      assert.ok(
        oc.setupHint && typeof oc.setupHint === 'object',
        'opencode.setupHint must be present when opencode.models is empty',
      );
      assert.ok(
        typeof oc.setupHint.fr === 'string' && oc.setupHint.fr.trim().length > 0,
        'opencode.setupHint.fr must be a non-empty string',
      );
      assert.ok(
        typeof oc.setupHint.en === 'string' && oc.setupHint.en.trim().length > 0,
        'opencode.setupHint.en must be a non-empty string',
      );
    }
  });

  test('POST /api/open returns body, masterPages, dataSources, dataSets, and xml', async () => {
    const report = await openClassicModels();
    assert.ok(Array.isArray(report.body) && report.body.length > 0, 'body must be non-empty array');
    assert.ok(Array.isArray(report.masterPages) && report.masterPages.length > 0, 'masterPages must be non-empty array');
    assert.ok(Array.isArray(report.dataSources) && report.dataSources.length > 0, 'dataSources must be non-empty array');
    assert.ok(Array.isArray(report.dataSets) && report.dataSets.length > 0, 'dataSets must be non-empty array');
    assert.equal(typeof report.xml, 'string');
    assert.ok(report.xml.includes('<report'), 'xml must contain <report root element');
  });

  test('POST /api/elements/rename-batch renames atomically and single undo reverts all', async () => {
    const initial = await openClassicModels();
    const labels = findAllNodes(initial.body, (n) => n.type === 'Label');
    assert.ok(labels.length >= 2, 'Expected at least 2 Label nodes in ClassicModels report');

    const [first, second] = labels;
    const origFirst = first.displayLabel ?? first.name ?? null;
    const origSecond = second.displayLabel ?? second.name ?? null;

    const batchRes = await stack.bridgeFetch('/api/elements/rename-batch', {
      method: 'POST',
      json: {
        items: [
          { id: first.id, name: 'QA_Batch_Label_One' },
          { id: second.id, name: 'QA_Batch_Label_Two' },
        ],
      },
    });
    assert.equal(batchRes.status, 200);
    const batchData = await batchRes.json();
    assert.equal(batchData.ok, true);
    assert.equal(batchData.count, 2);

    const updatedFirst = findNode(batchData.report.body, (n) => n.id === first.id);
    const updatedSecond = findNode(batchData.report.body, (n) => n.id === second.id);
    assert.equal(updatedFirst.displayLabel ?? updatedFirst.name, 'QA_Batch_Label_One');
    assert.equal(updatedSecond.displayLabel ?? updatedSecond.name, 'QA_Batch_Label_Two');

    const undoRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoRes.status, 200);
    const undone = await undoRes.json();

    const revertedFirst = findNode(undone.body, (n) => n.id === first.id);
    const revertedSecond = findNode(undone.body, (n) => n.id === second.id);
    assert.equal(revertedFirst.displayLabel ?? revertedFirst.name ?? null, origFirst);
    assert.equal(revertedSecond.displayLabel ?? revertedSecond.name ?? null, origSecond);
  });

  test('Duplicate + Move element works and undo cleanly reverts both steps', async () => {
    const initial = await openClassicModels();
    const label = findNode(initial.body, (n) => n.type === 'Label');
    assert.ok(label, 'Expected a Label node to duplicate');

    const dupRes = await stack.bridgeFetch(`/api/element/${label.id}/duplicate`, {
      method: 'POST',
    });
    assert.equal(dupRes.status, 200);
    const dupData = await dupRes.json();
    assert.equal(dupData.ok, true);
    assert.equal(typeof dupData.newId, 'number');
    assert.notEqual(dupData.newId, label.id);
    assert.ok(findNode(dupData.report.body, (n) => n.id === dupData.newId), 'Duplicated node must exist');

    const moveRes = await stack.bridgeFetch(`/api/element/${dupData.newId}/move`, {
      method: 'POST',
      json: { targetParentId: dupData.report.id, position: 0 },
    });
    assert.equal(moveRes.status, 200);
    const moveData = await moveRes.json();
    assert.equal(moveData.ok, true);
    assert.equal(moveData.report.body[0].id, dupData.newId, 'Moved node should be at body position 0');

    const undoMoveRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoMoveRes.status, 200);
    const afterUndoMove = await undoMoveRes.json();
    assert.notEqual(afterUndoMove.body[0].id, dupData.newId, 'Undo move should remove element from body[0]');
    assert.ok(findNode(afterUndoMove.body, (n) => n.id === dupData.newId), 'Element should still exist before undoing duplicate');

    const undoDupRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoDupRes.status, 200);
    const afterUndoDup = await undoDupRes.json();
    assert.equal(findNode(afterUndoDup.body, (n) => n.id === dupData.newId), null, 'Undo duplicate should remove duplicated node');
  });

  test('Table structural ops: insertColumn, insertRow, mergeCells right, splitCell, deleteColumn', async () => {
    const initial = await openClassicModels();
    const table = findNode(initial.body, (n) => n.type === 'Table');
    assert.ok(table, 'Expected a Table node in ClassicModels report');

    const initCols = findSlot(table, 'columns')?.children?.length ?? 0;
    const initDetailRows = findSlot(table, 'detail')?.children?.length ?? 0;
    assert.ok(initCols >= 2, `Expected at least 2 columns, got ${initCols}`);
    assert.ok(initDetailRows >= 1, `Expected at least 1 detail row, got ${initDetailRows}`);

    // 1. insertColumn
    const insColRes = await stack.bridgeFetch(`/api/table/${table.id}/op`, {
      method: 'POST',
      json: { op: 'insertColumn', direction: 'right' },
    });
    assert.equal(insColRes.status, 200);
    const insColData = await insColRes.json();
    assert.equal(insColData.ok, true);
    const tableAfterCol = findNode(insColData.report.body, (n) => n.id === table.id);
    assert.equal(findSlot(tableAfterCol, 'columns').children.length, initCols + 1);

    // 2. insertRow
    const insRowRes = await stack.bridgeFetch(`/api/table/${table.id}/op`, {
      method: 'POST',
      json: { op: 'insertRow', slotName: 'detail' },
    });
    assert.equal(insRowRes.status, 200);
    const insRowData = await insRowRes.json();
    assert.equal(insRowData.ok, true);
    const tableAfterRow = findNode(insRowData.report.body, (n) => n.id === table.id);
    const detailRows = findSlot(tableAfterRow, 'detail').children;
    assert.equal(detailRows.length, initDetailRows + 1);

    // 3. mergeCells right on first cell of first detail row
    const firstRowCells = findSlot(detailRows[0], 'cells').children;
    assert.ok(firstRowCells.length >= 2, 'Expected at least 2 cells in detail row');
    const targetCellId = firstRowCells[0].id;

    const mergeRes = await stack.bridgeFetch(`/api/table/${table.id}/op`, {
      method: 'POST',
      json: { op: 'mergeCells', cellId: targetCellId, direction: 'right' },
    });
    assert.equal(mergeRes.status, 200);
    const mergeData = await mergeRes.json();
    assert.equal(mergeData.ok, true);
    const mergedCell = findNode(mergeData.report.body, (n) => n.id === targetCellId);
    assert.equal(mergedCell.colSpan, 2, 'Merged cell colSpan should be 2');

    // 4. splitCell
    const splitRes = await stack.bridgeFetch(`/api/table/${table.id}/op`, {
      method: 'POST',
      json: { op: 'splitCell', cellId: targetCellId },
    });
    assert.equal(splitRes.status, 200);
    const splitData = await splitRes.json();
    assert.equal(splitData.ok, true);
    const splitCell = findNode(splitData.report.body, (n) => n.id === targetCellId);
    assert.equal(splitCell.colSpan, 1, 'Split cell colSpan should return to 1');

    // 5. deleteColumn
    const delColRes = await stack.bridgeFetch(`/api/table/${table.id}/op`, {
      method: 'POST',
      json: { op: 'deleteColumn' },
    });
    assert.equal(delColRes.status, 200);
    const delColData = await delColRes.json();
    assert.equal(delColData.ok, true);
    const tableAfterDel = findNode(delColData.report.body, (n) => n.id === table.id);
    assert.equal(findSlot(tableAfterDel, 'columns').children.length, initCols);
  });

  test('MasterPage footer AutoText auto-wraps single slot into a Grid and undo reverts', async () => {
    const initial = await openClassicModels();
    const masterPage = initial.masterPages[0];
    assert.ok(masterPage, 'Expected Simple MasterPage');
    const origFooterSlot = findSlot(masterPage, 'pageFooter');
    assert.ok(origFooterSlot && origFooterSlot.children.length === 1, 'Expected 1 existing child in pageFooter');
    const origFooterChild = origFooterSlot.children[0];
    assert.notEqual(origFooterChild.type, 'Grid', 'Expected non-Grid child to trigger auto-Grid wrapping');

    const addRes = await stack.bridgeFetch('/api/element/add', {
      method: 'POST',
      json: {
        parentId: masterPage.id,
        slotName: 'pageFooter',
        type: 'AutoText',
        text: 'page-number',
      },
    });
    assert.equal(addRes.status, 200);
    const addData = await addRes.json();
    assert.equal(addData.ok, true);
    assert.equal(typeof addData.newId, 'number');

    const updatedFooterSlot = findSlot(addData.report.masterPages[0], 'pageFooter');
    assert.equal(updatedFooterSlot.children.length, 1, 'BIRT pageFooter must preserve single-slot cardinality');
    const wrapperGrid = updatedFooterSlot.children[0];
    assert.equal(wrapperGrid.type, 'Grid', 'Occupied pageFooter should auto-wrap into a Grid');

    const preservedOriginal = findNode([wrapperGrid], (n) => n.id === origFooterChild.id);
    const insertedAutoText = findNode([wrapperGrid], (n) => n.id === addData.newId);
    assert.ok(preservedOriginal, 'Original footer element must be preserved inside wrapper Grid');
    assert.ok(insertedAutoText, 'New AutoText must be inside wrapper Grid');
    assert.equal(insertedAutoText.type, 'AutoText');
    assert.equal(insertedAutoText.autoTextType, 'page-number');

    const undoRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoRes.status, 200);
    const undone = await undoRes.json();
    const revertedFooter = findSlot(undone.masterPages[0], 'pageFooter');
    assert.equal(revertedFooter.children.length, 1);
    assert.equal(revertedFooter.children[0].id, origFooterChild.id);
  });

  test('Raw XML Apply + Undo + Redo roundtrip works cleanly', async () => {
    const initial = await openClassicModels();
    assert.ok(initial.xml.includes('Classic Models, Inc.'), 'Expected marker text in XML');

    const modifiedXml = initial.xml.replace('Classic Models, Inc.', 'Classic Models XML QA');
    const applyRes = await stack.bridgeFetch('/api/xml', {
      method: 'POST',
      json: { xml: modifiedXml },
    });
    assert.equal(applyRes.status, 200);
    const applied = await applyRes.json();
    assert.ok(applied.xml.includes('Classic Models XML QA'));
    assert.equal(applied.canUndo, true);

    const undoRes = await stack.bridgeFetch('/api/undo', { method: 'POST' });
    assert.equal(undoRes.status, 200);
    const undone = await undoRes.json();
    assert.ok(undone.xml.includes('Classic Models, Inc.'));
    assert.ok(!undone.xml.includes('Classic Models XML QA'));
    assert.equal(undone.canRedo, true);

    const redoRes = await stack.bridgeFetch('/api/redo', { method: 'POST' });
    assert.equal(redoRes.status, 200);
    const redone = await redoRes.json();
    assert.ok(redone.xml.includes('Classic Models XML QA'));
  });

  test('Warm PDF render returns HTTP 200, valid %PDF- > 5000 bytes, empty x-render-errors', async () => {
    await openClassicModels();
    const res = await stack.bridgeFetch('/api/render', {
      method: 'POST',
      json: { format: 'PDF' },
    });
    assert.equal(res.status, 200);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-', 'Response must start with %PDF-');
    assert.ok(buf.length > 5000, `Expected PDF > 5000 bytes, got ${buf.length}`);
    const renderErrors = res.headers.get('x-render-errors') || '';
    assert.equal(renderErrors, '', `Expected empty x-render-errors, got: ${renderErrors}`);
  });

  test('GET /api/image/:id returns embedded image bytes on ClassicModels report', async () => {
    const report = await openClassicModels();
    const imageNode = findNode(report.body, (n) => n.type === 'Image' && n.hasPreviewImage === true);
    assert.ok(imageNode, 'Expected an Image node with hasPreviewImage=true in ClassicModels report');

    const res = await stack.bridgeFetch(`/api/image/${imageNode.id}`);
    assert.equal(res.status, 200);
    const contentType = res.headers.get('content-type') || '';
    assert.ok(contentType.startsWith('image/'), `Expected image/* content-type, got ${contentType}`);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.ok(buf.length > 100, `Expected non-empty image bytes, got ${buf.length}`);
  });

  test('Zero em-dash lint: docs/*.md, README.md, web/src/**, and server/*.mjs contain zero Unicode em dashes', () => {
    const filesToScan = [];

    function collectFiles(dir, extFilter) {
      if (!existsSync(dir)) return;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules') continue;
          collectFiles(full, extFilter);
        } else if (entry.isFile() && extFilter(entry.name)) {
          filesToScan.push(full);
        }
      }
    }

    filesToScan.push(path.join(ROOT_DIR, 'README.md'));
    collectFiles(path.join(ROOT_DIR, 'docs'), (n) => n.endsWith('.md'));
    collectFiles(path.join(ROOT_DIR, 'web', 'src'), (n) => /\.(ts|tsx|js|jsx|css|html)$/.test(n));
    collectFiles(path.join(ROOT_DIR, 'server'), (n) => n.endsWith('.mjs'));
    filesToScan.sort();

    const violations = [];
    for (const filePath of filesToScan) {
      const content = readFileSync(filePath, 'utf8');
      const lines = content.split('\n');
      const offendingLines = [];
      lines.forEach((line, idx) => {
        if (line.includes('\u2014')) {
          offendingLines.push(idx + 1);
        }
      });
      if (offendingLines.length > 0) {
        violations.push(`${path.relative(ROOT_DIR, filePath)} (lines: ${offendingLines.join(', ')})`);
      }
    }

    assert.equal(
      violations.length,
      0,
      `Found Unicode em dash (\\u2014) in project files:\n  - ${violations.join('\n  - ')}`,
    );
  });
});
