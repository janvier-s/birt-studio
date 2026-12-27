// Versions for the page, including automatic snapshots of successful saves and PDF renders.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { withoutSecrets } from './template-secrets.mjs';
import { commitReport, gitState, startRepository } from './user-git.mjs';
import { findGit, reportCommits, userRepository } from './versions.mjs';
import { summarize } from './version-summary.mjs';

const refuse = (code, message, status = 409) => Object.assign(new Error(message), { code, status });
const decode = (header) => (header ? decodeURIComponent(header) : null);

/**
 * `get`: asks the daemon. The answer goes on at once: a version is saved after it, on its own. A version that could not be
 * saved is told to the page through `failed(report, code)`, never to the one who asked for the PDF.
 */
export function watchDaemon(get, versions, failed) {
  async function pdfMade(key, errors) {
    if (!findGit() || !(await versions.settings()).auto) return;
    const source = await get(`/api/render-source/${key}`);
    if (!source.ok) return;
    const report = decode(source.headers.get('x-report-path'));
    const xml = Buffer.from(await source.arrayBuffer());
    await versions.save({ report, xml, kind: 'auto', errors }).catch((err) => failed(report, err));
  }

  async function saved({ path: report }, before, key) {
    if (!findGit() || !(await versions.settings()).auto) return versions.fileSaved(report);
    const copy = before && before !== report;
    try {
      const source = await get(key ? `/api/render-source/${key}` : '/api/report');
      if (!source.ok) throw new Error('Saved report unavailable');
      let xml;
      if (key) {
        if (decode(source.headers.get('x-report-path')) !== report) throw refuse('REPORT_CHANGED', 'Wrong save source');
        xml = Buffer.from(await source.arrayBuffer());
      } else {
        // An older daemon may still be running. Never include a later unsaved edit.
        const now = await source.json();
        if (now.path !== report || now.needsSave) throw refuse('REPORT_CHANGED', 'Saved report changed');
        xml = Buffer.from(now.xml);
      }
      await versions.save({ report, xml, kind: copy ? 'copy' : 'save', from: copy ? path.basename(before) : '' });
    } catch (err) {
      failed(report, err);
      await versions.fileSaved(report);
    }
  }

  return async (url, options = {}, how) => {
    const answer = await get(url, options, how);
    if (answer.ok && options.method === 'POST') {
      if (url === '/api/render' && answer.headers.has('x-render-source')) {
        void pdfMade(answer.headers.get('x-render-source'), Boolean(answer.headers.get('x-render-errors'))).catch(() => {});
      }
      if (url === '/api/save') void answer.clone().json().then((data) => saved(data, decode(options.headers?.['X-Birt-Report']), answer.headers.get('x-save-source'))).catch(() => {});
    }
    return answer;
  };
}

/** What holds a password that the last commit does not have: names only, '' for the rest of the report */
function newSecrets(texts, last) {
  const known = new Set();
  withoutSecrets(last ?? '', (value) => known.add(value.trim()));
  const names = new Set();
  for (const text of texts) withoutSecrets(text, (value, owner) => known.has(value.trim()) || names.add(owner));
  return [...names];
}

/** Answers /api/versions and /api/settings/versions. False for any other address. `changed(report)`: its Git history has. */
export function versionRoutes({ versions, daemonJson, readJson, sendJson, changed = () => {}, now = Date.now }) {
  /** The report open in the daemon, when it is the one the page means */
  async function openReport(req) {
    const current = await daemonJson('/api/report');
    const meant = decode(req.headers['x-birt-report']);
    if (meant && meant !== current.path) throw refuse('REPORT_CHANGED', 'This was meant for another report, which is no longer open.');
    return { report: current.path, xml: Buffer.from(current.xml), unsaved: current.needsSave };
  }

  /** The history of the user's own repository. Only a click in the page leads here: the AI has no route and no tool for it. */
  async function changeGit(req, [action, step]) {
    if (action === 'commit' && !step) {
      const { message, allowSecrets, allowPrograms } = await readJson(req);
      const { report, xml, unsaved } = await openReport(req);
      // The commit takes the file of the disk: it must be what the page shows, and still be it when its turn comes
      const bytes = await readFile(report).catch(() => null);
      const file = await daemonJson('/api/file-state');
      if (file.path !== report) throw refuse('REPORT_CHANGED', 'Another report is open now.');
      if (file.changed || file.missing || !bytes) throw refuse('FILE_CHANGED', 'Another program changed this file.');
      if (unsaved) throw refuse('UNSAVED', 'This report has changes that are not saved.');
      const state = await gitState(report);
      if (!state.repository) throw refuse('NO_REPOSITORY', 'This report is not in a Git repository');
      if (state.blocked) throw refuse(state.blocked, `Not possible now: ${state.blocked}`);
      const secrets = newSecrets([xml.toString('utf8'), bytes.toString('utf8')], state.last);
      if (secrets.length && allowSecrets !== true) throw Object.assign(refuse('ASK_SECRETS', 'This report holds a password'), { secrets });
      const made = await commitReport(report, { message, allowPrograms, content: createHash('sha256').update(bytes).digest('hex') });
      changed(report);
      return made;
    }
    if (action === 'start' && !step) {
      const { report } = await openReport(req);
      const made = await startRepository(report);
      changed(report);
      return made;
    }
    if (action && step === 'restore') {
      const { report, xml } = await openReport(req);
      const wanted = await reportCommits(report, action);
      await versions.save({ report, xml, kind: 'restore' });
      return { xml: wanted };
    }
    throw refuse('NOT_FOUND', 'Unknown address', 404);
  }

  async function settingsPage() {
    return { ...(await versions.settings()), git: Boolean(findGit()), folder: versions.folder, reports: await versions.overview() };
  }

  async function answer(req, url) {
    const { pathname, searchParams } = url;
    const { method } = req;
    if (pathname.startsWith('/api/settings/versions')) {
      if (method === 'POST') await versions.saveSettings(await readJson(req));
      // All of them, or those of one BIRT
      if (method === 'DELETE') await versions.removeStores(searchParams.get('store') ?? undefined);
      return settingsPage();
    }

    const [id, action, ...rest] = pathname.slice('/api/versions/'.length).split('/');
    if (method !== 'GET' && method !== 'DELETE') {
      if (!findGit()) throw refuse('NO_GIT', 'Git is not installed');
      if (!id) {
        const { name } = await readJson(req);
        const { version, isNew } = await versions.save({ ...(await openReport(req)), kind: 'manual', name });
        return { id: version.id, isNew };
      }
      if (id === 'git') return changeGit(req, [action, ...rest]);
      const { report, xml } = await openReport(req);
      if (id === 'adopt') await versions.adopt(report, String((await readJson(req)).from));
      else if (action === 'name') await versions.setName(report, id, (await readJson(req)).name);
      else if (action === 'restore') {
        // The text of the version first: if it is lost, nothing happens. Then the state of now, and only then the page applies it
        const wanted = await versions.content(report, id);
        await versions.save({ report, xml, kind: 'restore' });
        return { xml: wanted.xml.toString('utf8') };
      } else throw refuse('NOT_FOUND', 'Unknown address', 404);
      return {};
    }

    const report = searchParams.get('report') ?? '';
    if (!path.isAbsolute(report)) throw refuse('BAD_REQUEST', 'Report missing', 400);
    if (method === 'GET' && id === 'git') {
      const current = await daemonJson('/api/report');
      if (current.path !== report) throw refuse('REPORT_CHANGED', 'Another report is open now.');
      if (!action) return { commits: await reportCommits(report) };
      if (action === 'state') {
        const { last, ...state } = await gitState(report);
        if (!state.repository) return state;
        return { ...state, summary: last === null || state.state === 'unknown' ? null : summarize(last, current.xml), secrets: newSecrets([current.xml], last) };
      }
      const xml = await reportCommits(report, action);
      return { xml, current: current.xml, summary: summarize(current.xml, xml) };
    }
    if (method === 'DELETE') {
      await versions.remove(report, id);
      return {};
    }
    if (id) {
      const [{ version, xml }, current] = await Promise.all([versions.content(report, id), daemonJson('/api/report')]);
      if (current.path !== report) throw refuse('REPORT_CHANGED', 'Another report is open now.');
      const text = xml.toString('utf8');
      // From now to the version: what going back would do
      return { version: { id: version.id, at: version.at }, xml: text, current: current.xml, summary: summarize(current.xml, text) };
    }
    const git = Boolean(findGit());
    const [settings, repository] = await Promise.all([versions.settings(), git ? userRepository(report) : null]);
    if (!git) return { git, ...settings, versions: [], repository, lost: [] };
    const all = await versions.list(report);
    // Only asked for when it may help: this file has few versions and others lost their file
    const lost = all.length < 5 ? (await versions.overview()).filter((r) => !r.exists && r.count).slice(0, 8) : [];
    return { git, ...settings, versions: all, repository, lost: lost.map(({ id: store, name, path: at, count, latest }) => ({ id: store, name, path: at, count, latest })), now: now() };
  }

  return async function handle(req, res, url) {
    if (!/^\/api\/(settings\/)?versions(\/|$)/.test(url.pathname)) return false;
    try {
      sendJson(res, 200, { ok: true, ...(await answer(req, url)) });
    } catch (err) {
      sendJson(res, err.status ?? (err.code ? 409 : 400), { ok: false, error: err.message, code: err.code, said: err.said, programs: err.programs, secrets: err.secrets });
    }
    return true;
  };
}

