// Regression tests for all 13 confirmed web app invariant findings (H1-H6, M1-M6, L1).
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startTestStack } from './_harness.mjs';
import * as codeDrafts from '../../web/src/lib/code-drafts.ts';
import { isBold } from '../../web/src/lib/format.ts';
import { currentReportIdentity, meanReport } from '../../web/src/lib/page-key.ts';
import { answered, startingParams } from '../../web/src/lib/preview.ts';
import { nothingRendered, renderStep } from '../../web/src/lib/render-state.ts';
import { dirty, holdSession } from '../../web/src/lib/report-session.ts';
import { askTrust, matchesTrustContext, onTrustAsked } from '../../web/src/lib/trust.ts';

const readWeb = (rel) => readFileSync(path.resolve('web/src', rel), 'utf8');

/** Extracts a balanced block (function, hook callback, or braced statement) starting at `marker`. */
function extractBlock(source, marker, endMarker) {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `Marker not found: ${marker}`);
  if (endMarker) {
    const end = source.indexOf(endMarker, start + marker.length);
    assert.notEqual(end, -1, `End marker not found: ${endMarker}`);
    return source.slice(start, end);
  }
  const open = source.indexOf('{', start);
  assert.notEqual(open, -1, `Opening brace not found after: ${marker}`);
  let depth = 0;
  let inStr = null;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        let end = i + 1;
        while (end < source.length && (source[end] === ')' || source[end] === ';')) end++;
        return source.slice(start, end);
      }
    }
  }
  throw new Error(`Unclosed block for marker: ${marker}`);
}

function runScoped(env, body) {
  const stripped = stripTypeScriptTypes(`function testScope(){\n${body}\n}`, { mode: 'strip' });
  return Function(...Object.keys(env), `${stripped}\nreturn testScope()`)(...Object.values(env));
}

const noop = () => {};
const ref = (current) => ({ current });
const snapshotA = {
  path: '/a/report.rptdesign',
  fileName: 'report.rptdesign',
  revision: 'rev-a',
  xml: '<report id="1"><label id="7">Old</label></report>',
  needsSave: false,
};
const snapshotB = {
  ...snapshotA,
  path: '/b/report.rptdesign',
  revision: 'rev-b',
};

function openSession(snap = snapshotA) {
  const held = holdSession(noop);
  held.send({ type: 'leave', next: { open: snap.path } });
  held.send({ type: 'opened', id: held.state.task.id, snapshot: snap });
  return held;
}

describe('Web invariant unit & handler regressions (H1-H6, M1-M6, L1)', () => {
  test('H1: askTrust binds report path and revision; matchesTrustContext rejects switched or edited reports', () => {
    const prevWindow = globalThis.window;
    globalThis.window = new EventTarget();
    try {
      meanReport('/a/report.rptdesign', 'rev-a');
      assert.deepEqual(currentReportIdentity(), { reportPath: '/a/report.rptdesign', revision: 'rev-a' });
      let received = null;
      const off = onTrustAsked((q) => { received = q; });
      askTrust({ code: 'REPORT_TRUST', detail: { uses: [{ kind: 'class', name: 'evil.Handler', element: 'Label' }] } }, noop);
      off();
      assert.equal(received.reportPath, '/a/report.rptdesign');
      assert.equal(received.revision, 'rev-a');
      assert.equal(matchesTrustContext(received, { reportPath: '/a/report.rptdesign', revision: 'rev-a' }), true);
      assert.equal(matchesTrustContext(received, { reportPath: '/b/report.rptdesign', revision: 'rev-a' }), false);
      assert.equal(matchesTrustContext(received, { reportPath: '/a/report.rptdesign', revision: 'rev-a2' }), false);
      assert.equal(matchesTrustContext({ reportPath: undefined, revision: undefined }, { reportPath: '/b/report.rptdesign', revision: 'rev-b' }), true);
    } finally {
      meanReport(undefined);
      globalThis.window = prevWindow;
    }
  });

  test('H2: editsAnswered returns false on timeout and leaveNow cancels switch without losing current report', async () => {
    const apiSrc = readWeb('api.ts');
    const waitBlock = extractBlock(apiSrc, 'export async function waitEdits', 'function jsonReq').replaceAll('export ', '');
    const pendingEdit = Promise.withResolvers();
    let timer;
    const { editsAnswered } = runScoped(
      {
        onTheirWay: new Set([pendingEdit.promise]),
        lastEditFailure: null,
        setTimeout: (fn, ms) => { timer = { fn, ms }; return timer; },
        clearTimeout: noop,
      },
      `${waitBlock}\nreturn { editsAnswered };`,
    );
    const waitPromise = editsAnswered();
    assert.equal(timer.ms, 5000);
    timer.fn();
    assert.equal(await waitPromise, false);

    const h = openSession();
    h.send({ type: 'leave', next: { open: snapshotB.path } });
    const leaveSrc = extractBlock(readWeb('hooks/useStudio.tsx'), 'async function leaveNow', '/** After the engine answered');
    let openCalled = false;
    let errMsg = null;
    const leaveNow = runScoped(
      {
        editsAnswered: async () => false,
        held: h,
        tell: h.send,
        api: { openReport: async () => { openCalled = true; return snapshotB; } },
        t: { opening: 'Opening', editStillPending: 'An edit is still being applied.', journal: { opened: '' } },
        recordRecent: noop,
        logEvent: noop,
        setErrorMsg: (m) => { errMsg = m; },
        setOpenError: noop,
        setStatusMsg: noop,
        setPickerOpen: noop,
        inTime: (x) => x,
        showNow: noop,
        engineNow: async () => null,
        isEngineDown: () => false,
        openProblem: (m) => m,
      },
      `${leaveSrc}\nreturn leaveNow;`,
    );
    await leaveNow();
    assert.equal(openCalled, false, 'must not open B while edit is still pending');
    assert.equal(h.state.doc.snapshot.path, snapshotA.path);
    assert.equal(h.state.task, null, 'leave task must be cleared on timeout');
    assert.equal(errMsg, 'An edit is still being applied.');
    pendingEdit.resolve();
  });

  test('H3: commitInlineEdit sends checked {value, was, report} edit and handleSetProperty reconciles on CHANGED', async () => {
    const vbSrc = readWeb('components/VisualBuilder.tsx');
    const commitSrc = extractBlock(vbSrc, 'async function commitInlineEdit');
    const sent = [];
    const commit = runScoped(
      {
        inlineDraft: 'New',
        setInlineEditId: noop,
        translationKey: () => null,
        format: { run: (x) => x },
        report: snapshotA,
        onSetProperty: async (...args) => { sent.push(args); },
      },
      `${commitSrc}\nreturn commitInlineEdit;`,
    );
    await commit({ id: 7, type: 'Label', text: 'Old' });
    assert.deepEqual(sent, [[7, 'text', { value: 'New', was: 'Old', report: snapshotA.path }, false]]);

    const studioSrc = readWeb('hooks/useStudio.tsx');
    const setPropSrc = extractBlock(studioSrc, 'async function handleSetProperty');
    const events = [];
    const handleSetProperty = runScoped(
      {
        api: { setProperty: async () => { throw Object.assign(new Error('Changed elsewhere'), { code: 'CHANGED' }); } },
        tell: (e) => events.push(e),
        askRename: () => false,
        notRenamed: () => new Error('NOT_RENAMED'),
        showEdit: noop,
      },
      `${setPropSrc}\nreturn handleSetProperty;`,
    );
    await assert.rejects(() => handleSetProperty(7, 'text', { value: 'New', was: 'Old', report: snapshotA.path }), { code: 'CHANGED' });
    assert.deepEqual(events, [{ type: 'event' }]);
  });

  test('H4: select clears inspector atomically on target change and FormatTools blocks mismatched single-element edits', async () => {
    const h = openSession();
    h.send({ type: 'view', visit: h.state.doc.visit, change: { selectedId: 7, inspector: { id: 7, properties: [{ name: 'fontFamily' }] } } });
    const studioSrc = readWeb('hooks/useStudio.tsx');
    const selectSrc = extractBlock(studioSrc, 'const select = useCallback', 'const handleSelect');
    const pending = Promise.withResolvers();
    const select = runScoped(
      {
        held: h,
        useCallback: (f) => f,
        changeView: (visit, change) => h.send({ type: 'view', visit, change }),
        api: { setSelection: noop },
        loadInspector: () => pending.promise,
      },
      `${selectSrc}\nreturn select;`,
    );
    select(8);
    assert.equal(h.state.doc.selectedId, 8);
    assert.equal(h.state.doc.inspector, null, 'stale inspector 7 must be cleared immediately on selecting 8');

    // Even if a stale inspector #7 were somehow passed with selectedIds=[8], FormatTools must ignore single-element bold
    const fmtSrc = readWeb('components/FormatTools.tsx');
    const togglesSrc = extractBlock(fmtSrc, 'const several = selectedIds.length > 1;', 'useEffect(() => {\n    if (!available)');
    let write = null;
    const { available, toggles } = runScoped(
      {
        selectedIds: [8],
        inspector: { id: 7, properties: [{ name: 'fontFamily' }] },
        isBold,
        useEffect: noop,
        useKeys: noop,
        setError: noop,
        api: { setProperties: async (...a) => { write = ['many', ...a]; } },
        onSetProperty: async (...a) => { write = ['one', ...a]; },
        onSetPropertyBatch: async (...a) => { write = ['batch', ...a]; },
      },
      `${togglesSrc}\nreturn { available, toggles };`,
    );
    assert.equal(available, false);
    await toggles.bold();
    assert.equal(write, null, 'must never write to previous selection #7');
    pending.resolve();
  });

  test('H5: applyDrafts skips drafts discarded during validation and leaves edited drafts pending', async () => {
    const studioSrc = readWeb('hooks/useStudio.tsx');
    const applyDraftsSrc = `${extractBlock(studioSrc, 'async function applyDraft(')}\n${extractBlock(studioSrc, 'async function applyDrafts()')}`;

    // Case 1: Discarded during getReport read
    {
      const h = openSession();
      const d = { report: snapshotA.path, id: 7, type: 'Label', name: 'onCreate', base: '', text: 'x=7;' };
      h.send({ type: 'typed', visit: h.state.doc.visit, change: { drafts: [d] } });
      const wait = Promise.withResolvers();
      let submitted = null;
      const applyDrafts = runScoped(
        {
          ...codeDrafts,
          held: h,
          isHere: () => true,
          tell: h.send,
          look: async () => {},
          showEdit: noop,
          changeDrafts: (f) => h.send({ type: 'moved', visit: h.state.doc.visit, change: { drafts: f(h.state.doc.drafts) } }),
          api: {
            getReport: () => wait.promise,
            getElement: async () => ({ type: 'Label', scripts: [{ name: 'onCreate', value: '' }] }),
            setProperty: async (_id, _name, val) => { submitted = val.value; return { report: snapshotA, element: { id: 7 } }; },
          },
        },
        `${applyDraftsSrc}\nreturn applyDrafts;`,
      );
      const pending = applyDrafts();
      h.send({ type: 'typed', visit: h.state.doc.visit, change: { drafts: codeDrafts.discardDraft(h.state.doc.drafts, d) } });
      wait.resolve(snapshotA);
      const left = await pending;
      assert.equal(submitted, null, 'discarded draft must never be submitted');
      assert.deepEqual(left, []);
      assert.deepEqual(h.state.doc.drafts, []);
    }

    // Case 2: Edited to newer text during getReport read
    {
      const h = openSession();
      const d1 = { report: snapshotA.path, id: 7, type: 'Label', name: 'onCreate', base: '', text: 'x=1;' };
      const d2 = { ...d1, text: 'x=2;' };
      h.send({ type: 'typed', visit: h.state.doc.visit, change: { drafts: [d1] } });
      const wait = Promise.withResolvers();
      let submitted = null;
      const applyDrafts = runScoped(
        {
          ...codeDrafts,
          held: h,
          isHere: () => true,
          tell: h.send,
          look: async () => {},
          showEdit: noop,
          changeDrafts: (f) => h.send({ type: 'moved', visit: h.state.doc.visit, change: { drafts: f(h.state.doc.drafts) } }),
          api: {
            getReport: () => wait.promise,
            getElement: async () => ({ type: 'Label', scripts: [{ name: 'onCreate', value: '' }] }),
            setProperty: async (_id, _name, val) => { submitted = val.value; return { report: snapshotA, element: { id: 7 } }; },
          },
        },
        `${applyDraftsSrc}\nreturn applyDrafts;`,
      );
      const pending = applyDrafts();
      h.send({ type: 'typed', visit: h.state.doc.visit, change: { drafts: [d2] } });
      wait.resolve(snapshotA);
      const left = await pending;
      assert.equal(submitted, null, 'stale version must not be submitted');
      assert.deepEqual(left, [d2], 'newer draft must stay pending in left');
    }
  });

  test('H6: VisualBuilder resets cssWindow on visit change and keys CssImportDialog to visit', () => {
    const vbSrc = readWeb('components/VisualBuilder.tsx');
    const resetBlock = extractBlock(vbSrc, '// Begun on an element of the report of before', 'function startInlineEdit');
    let cssWindow = 1;
    runScoped(
      {
        useEffect: (f) => f(),
        visit: 2,
        setCssWindow: (v) => { cssWindow = v; },
        ...Object.fromEntries(['EditingId', 'InlineEditId', 'TextBlock', 'ContextMenu', 'PreviewDataSetId', 'WorkbenchTableId', 'StyleWindow'].map((x) => [`set${x}`, noop])),
      },
      resetBlock,
    );
    assert.equal(cssWindow, null);
    assert.match(vbSrc, /cssWindow !== null && cssWindow === visit/);
    assert.match(vbSrc, /<CssImportDialog key=\{visit\} reportPath=\{report\.path\}/);
  });

  test('M1: save blurs focused inspector field, awaits blur edit, and aborts cleanly if edit fails or times out', async () => {
    const studioSrc = readWeb('hooks/useStudio.tsx');
    const saveSrc = extractBlock(studioSrc, 'async function save(', 'function openSaveAs()');

    // Case 1: blur triggers edit and save waits for it before calling api.save
    {
      const h = openSession();
      const order = [];
      let status = '';
      const activeEl = {
        tagName: 'TEXTAREA',
        matches: (sel) => sel.includes('textarea'),
        closest: () => null,
        blur: () => order.push('blur'),
      };
      const save = runScoped(
        {
          held: h,
          report: snapshotA,
          codePanelRef: ref(null),
          isHere: () => true,
          changeSaveAs: noop,
          setErrorMsg: noop,
          applyDrafts: async () => [],
          editMark: () => 0,
          waitEdits: async () => { order.push('waitEdits'); return { settled: true, failed: false }; },
          api: { save: async () => { order.push('save'); return { ok: true, path: snapshotA.path, revision: snapshotA.revision }; } },
          changeDrafts: noop,
          tell: h.send,
          recordRecent: noop,
          setStatusMsg: (x) => { status = x; },
          setRenderVersion: noop,
          logEvent: noop,
          t: { saved: 'Saved', unsavedChanges: 'Unsaved', editStillPending: 'Pending', typedNotSaved: 'Not saved', journal: { saved: '' } },
          dirty,
          document: { activeElement: activeEl },
        },
        `${saveSrc}\nreturn save;`,
      );
      const ok = await save({});
      assert.equal(ok, true);
      assert.deepEqual(order, ['blur', 'waitEdits', 'save']);
      assert.equal(status, 'Saved report.rptdesign');
    }

    // Case 2: blur edit fails -> save aborts and never calls api.save
    {
      const h = openSession();
      let saveCalled = false;
      let errMsg = null;
      const save = runScoped(
        {
          held: h,
          report: snapshotA,
          codePanelRef: ref(null),
          isHere: () => true,
          changeSaveAs: noop,
          setErrorMsg: (m) => { errMsg = m; },
          applyDrafts: async () => [],
          editMark: () => 0,
          waitEdits: async () => ({ settled: true, failed: true, error: 'Invalid dimension' }),
          api: { save: async () => { saveCalled = true; return { ok: true, path: snapshotA.path, revision: snapshotA.revision }; } },
          changeDrafts: noop,
          tell: h.send,
          recordRecent: noop,
          setStatusMsg: noop,
          setRenderVersion: noop,
          logEvent: noop,
          t: { saved: 'Saved', unsavedChanges: 'Unsaved', editStillPending: 'Pending', typedNotSaved: 'Not saved', journal: { saved: '' } },
          dirty,
          document: { activeElement: { tagName: 'INPUT', blur: noop } },
        },
        `${saveSrc}\nreturn save;`,
      );
      const ok = await save({});
      assert.equal(ok, false);
      assert.equal(saveCalled, false);
      assert.equal(errMsg, 'Invalid dimension');
      assert.equal(h.state.task, null, 'save task must be released in finally');
    }
  });

  test('M2: CodePanel flushPending awaits in-flight X1 and flushes newer X2 with X1 acknowledged revision', async () => {
    const codeSrc = readWeb('components/CodePanel.tsx');
    const applyBlock = extractBlock(codeSrc, 'function handleApplyXml');
    const handleBlock = extractBlock(codeSrc, 'useImperativeHandle(ref, () => ({');
    const wait1 = Promise.withResolvers();
    const calls = [];
    let editor;
    const typedRef = ref({ text: 'X1', dirty: true });
    const xmlRef = ref('X0');
    runScoped(
      {
        typedRef,
        xmlRef,
        inFlight: ref(null),
        inFlightTextRef: ref(null),
        ackRevisionRef: ref(undefined),
        keepRef: ref(null),
        failedRef: ref(null),
        ref: null,
        useImperativeHandle: (_, f) => { editor = f(); },
        setApplying: noop,
        setError: noop,
        onMoved: noop,
        showText: (text, isDirty) => { typedRef.current = { text, dirty: isDirty }; },
        onApplyXml: async (xml, receive, baseRevision) => {
          calls.push({ xml, baseRevision });
          if (xml === 'X1') {
            await wait1.promise;
            receive('X1', 'rev-1');
            xmlRef.current = 'X1';
          } else {
            receive('X2', 'rev-2');
            xmlRef.current = 'X2';
          }
        },
      },
      `${applyBlock}\n${handleBlock}\nhandleApplyXml();`,
    );
    typedRef.current = { text: 'X2', dirty: true };
    const flushing = editor.flushPending();
    wait1.resolve();
    assert.equal(await flushing, true);
    assert.deepEqual(calls, [
      { xml: 'X1', baseRevision: undefined },
      { xml: 'X2', baseRevision: 'rev-1' },
    ]);
    assert.deepEqual(typedRef.current, { text: 'X2', dirty: false });
  });

  test('M3: ReportNotes save does not close a newer composer or one edited during save', async () => {
    const notesSrc = readWeb('components/ReportNotes.tsx');
    const saveSrc = extractBlock(notesSrc, 'async function save(');

    // Case 1: another composer opened while first save was in flight
    {
      const box1 = { token: 1, note: { id: 'one', text: 'old' }, at: {} };
      const box2 = { token: 2, target: { elementId: 8 }, at: {} };
      let current = box1;
      const typedVersion = ref(1);
      const wait = Promise.withResolvers();
      const save = runScoped(
        {
          box: box1,
          typedVersion,
          setBox: (next) => { current = typeof next === 'function' ? next(current) : next; },
          actions: { change: () => wait.promise, send: noop },
          nextNumber: () => 1,
          labelOf: () => 'Label',
        },
        `${saveSrc}\nreturn save;`,
      );
      const pending = save('first', false);
      current = box2;
      typedVersion.current = 2;
      wait.resolve([{ id: 'one', text: 'first' }]);
      await pending;
      assert.equal(current, box2, 'newer composer must remain open');
    }

    // Case 2: unchanged composer closes cleanly
    {
      const box1 = { token: 1, note: { id: 'one', text: 'old' }, at: {} };
      let current = box1;
      const typedVersion = ref(1);
      const save = runScoped(
        {
          box: box1,
          typedVersion,
          setBox: (next) => { current = typeof next === 'function' ? next(current) : next; },
          actions: { change: async () => [{ id: 'one', text: 'first' }], send: noop },
          nextNumber: () => 1,
          labelOf: () => 'Label',
        },
        `${saveSrc}\nreturn save;`,
      );
      await save('first', false);
      assert.equal(current, null);
    }
  });

  test('M4: DetachedPreview clears pages when another path shares the same filename, but keeps them on reload', () => {
    const detSrc = readWeb('components/DetachedPreview.tsx');
    const linkBlock = extractBlock(detSrc, 'const link = openPreviewLink(');
    let shown = null;
    const receive = runScoped(
      {
        shownAt: ref(0),
        shownReport: ref(''),
        shownPath: ref(''),
        setReport: noop,
        setSnapshot: (x) => { shown = x; },
        setStatus: noop,
        setConnected: noop,
        followed: ref('main'),
        heard: ref(0),
        ASK_EVERY: 2000,
        openPreviewLink: (fn) => fn,
      },
      `${linkBlock}\nreturn link;`,
    );
    receive({
      type: 'snapshot',
      from: 'main',
      report: 'report.rptdesign',
      path: '/a/report.rptdesign',
      status: 'idle',
      snapshot: { at: 1, report: 'report.rptdesign', path: '/a/report.rptdesign', format: 'HTML', html: 'A' },
    });
    assert.equal(shown?.html, 'A');
    // Reload on the same path retains A's pages
    receive({ type: 'snapshot', from: 'main', report: 'report.rptdesign', path: '/a/report.rptdesign', status: 'idle', snapshot: null });
    assert.equal(shown?.html, 'A');
    // Switching to /b/report.rptdesign (same filename, different path) clears A's pages
    receive({ type: 'snapshot', from: 'main', report: 'report.rptdesign', path: '/b/report.rptdesign', status: 'idle', snapshot: null });
    assert.equal(shown, null);
  });

  test('M5: untouched parameter defaults follow report edits while explicit user overrides survive', () => {
    const pEast = [{ name: 'region', defaultValue: 'East' }];
    const pWest = [{ name: 'region', defaultValue: 'West' }];
    let overrides = {};
    let resolved = startingParams(pEast, overrides, true);
    assert.deepEqual(resolved, { region: 'East' });
    // Edit default in report without typing an override -> picks up new default West
    resolved = startingParams(pWest, overrides, true);
    assert.deepEqual(resolved, { region: 'West' });
    // Explicit user answer overrides default and survives further default edits
    overrides = answered(pWest, overrides, 'region', 'North');
    assert.deepEqual(startingParams([{ name: 'region', defaultValue: 'South' }], overrides, true), { region: 'North' });
  });

  test('M6: SSE listener reconciles with daemon on reconnect after connect or error', () => {
    const studioSrc = readWeb('hooks/useStudio.tsx');
    const sseBlock = extractBlock(studioSrc, 'const es = new EventSource(', 'async function openPicker');
    const listeners = new Map();
    class FakeEventSource {
      addEventListener(key, fn) { listeners.set(key, fn); }
      close() {}
    }
    const told = [];
    runScoped(
      {
        EventSource: FakeEventSource,
        tell: (e) => told.push(e),
        t: {},
        setOutsideAsks: noop,
        held: { state: { doc: null } },
      },
      sseBlock.slice(0, sseBlock.lastIndexOf('return () => es.close();')),
    );
    assert.ok(listeners.has('connected'), 'must listen for connected event');
    // Initial connect does not issue redundant reconcile
    listeners.get('connected')();
    assert.deepEqual(told, []);
    // Drop and reconnect reconciles via coalesced event
    listeners.get('error')();
    listeners.get('connected')();
    assert.deepEqual(told, [{ type: 'event' }]);
  });

  test('L1: changedOff clears pausedOff when returning to madeFrom, preserving other pause reasons', () => {
    const base = [
      { type: 'started', run: { id: 'a', since: 0, target: 'PDF', at: 0 }, from: 'PDF 1' },
      { type: 'done', id: 'a', pages: { format: 'PDF', url: 'v1', areas: [], blob: new Blob(['a']), ms: 1, fonts: [], at: 1 }, said: null },
      { type: 'changedOff', from: 'HTML 1' },
    ].reduce(renderStep, nothingRendered);
    assert.deepEqual(base.next, { step: 'paused', why: 'pausedOff' });
    const returned = renderStep(base, { type: 'changedOff', from: 'PDF 1' });
    assert.equal(returned.next, null);

    for (const why of ['pausedDatabase', 'pausedWrites', 'pausedTrust', 'pausedStopped']) {
      const otherPause = { ...base, next: { step: 'paused', why } };
      assert.deepEqual(renderStep(otherPause, { type: 'changedOff', from: 'PDF 1' }).next, { step: 'paused', why }, why);
    }
  });
});

describe('Daemon regressions for H1, H3, and H6', () => {
  let stack;
  let dir;

  const reportXml = (text, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
  ${extra}
  <page-setup><simple-master-page name="Simple" id="2"/></page-setup>
  <body><label id="7"><text-property name="text">${text}</text-property></label></body>
</report>`;

  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-120-')));
    stack = await startTestStack({ daemonPort: 4870, bridgePort: 4871 });
  });

  after(async () => {
    await stack?.stop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  async function call(route, json, headers = {}) {
    const res = await stack.bridgeFetch(route, { method: 'POST', json, headers });
    const data = await res.json();
    return { status: res.status, data };
  }

  test('H1 daemon: POST /api/trust rejects mismatched path or revision with 409 REPORT_CHANGED and accepts matching or omitted fields', async () => {
    const fileA = path.join(dir, 'trust-a.rptdesign');
    const fileB = path.join(dir, 'trust-b.rptdesign');
    writeFileSync(fileA, reportXml('A', '<property name="eventHandlerClass">evil.A</property>'));
    writeFileSync(fileB, reportXml('B', '<property name="eventHandlerClass">evil.B</property>'));

    const openA = await call('/api/open', { path: fileA });
    const revA = openA.data.revision;
    const openB = await call('/api/open', { path: fileB });
    const revB = openB.data.revision;

    // Stale path for A while B is open -> 409
    const wrongPath = await call('/api/trust', { path: fileA, revision: revA });
    assert.deepEqual([wrongPath.status, wrongPath.data.code], [409, 'REPORT_CHANGED']);
    assert.equal((await (await stack.bridgeFetch('/api/report')).json()).trusted, false);

    // Matching path for B, stale revision -> 409
    const wrongRev = await call('/api/trust', { path: fileB, revision: revA });
    assert.deepEqual([wrongRev.status, wrongRev.data.code], [409, 'REPORT_CHANGED']);
    assert.equal((await (await stack.bridgeFetch('/api/report')).json()).trusted, false);

    // Matching path and revision -> 200
    const ok = await call('/api/trust', { path: fileB, revision: revB });
    assert.equal(ok.status, 200);
    assert.equal((await (await stack.bridgeFetch('/api/report')).json()).trusted, true);

    // Legacy empty body remains backward compatible
    await call('/api/open', { path: fileA });
    const legacy = await call('/api/trust', {});
    assert.equal(legacy.status, 200);
    assert.equal((await (await stack.bridgeFetch('/api/report')).json()).trusted, true);
  });

  test('H3 daemon: checked label edits reject stale writes with 409 CHANGED and support checked clears', async () => {
    const file = path.join(dir, 'label-conflict.rptdesign');
    writeFileSync(file, reportXml('Old'));
    await call('/api/open', { path: file });

    // Tab 1 writes "First" with matching was="Old"
    const first = await call('/api/element/7/property', {
      name: 'text',
      value: { value: 'First', was: 'Old', report: file },
      clear: false,
    });
    assert.equal(first.status, 200);

    // Stale Tab 2 tries to write "New" with stale was="Old" -> 409 CHANGED
    const stale = await call('/api/element/7/property', {
      name: 'text',
      value: { value: 'New', was: 'Old', report: file },
      clear: false,
    });
    assert.deepEqual([stale.status, stale.data.code], [409, 'CHANGED']);
    const afterStale = await (await stack.bridgeFetch('/api/report')).json();
    assert.equal(afterStale.body[0].text, 'First');

    // Checked clear with wrong was is rejected even if clear=true
    const staleClear = await call('/api/element/7/property', {
      name: 'text',
      value: { value: '', was: 'Old', report: file },
      clear: true,
    });
    assert.deepEqual([staleClear.status, staleClear.data.code], [409, 'CHANGED']);

    // Checked clear with matching was="First" clears the label cleanly
    const cleared = await call('/api/element/7/property', {
      name: 'text',
      value: { value: '', was: 'First', report: file },
      clear: false,
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.data.report.body[0].text ?? null, null);
  });

  test('H6 daemon: CSS import bound to report A via X-Birt-Report is refused after switching to B', async () => {
    const fileA = path.join(dir, 'css-a.rptdesign');
    const fileB = path.join(dir, 'css-b.rptdesign');
    writeFileSync(fileA, reportXml('A'));
    writeFileSync(fileB, reportXml('B'));
    await call('/api/open', { path: fileA });
    await call('/api/open', { path: fileB });

    const refused = await call(
      '/api/styles/css',
      { css: '.heading { color: #ff0000; }', names: ['heading'], replace: true },
      { 'X-Birt-Report': encodeURIComponent(fileA) },
    );
    assert.deepEqual([refused.status, refused.data.code], [409, 'REPORT_CHANGED']);
    const reportB = await (await stack.bridgeFetch('/api/report')).json();
    assert.equal(reportB.styles.some((s) => s.name === 'heading'), false);
  });
});
