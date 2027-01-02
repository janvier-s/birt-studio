// The saved connections: databases the user chose, kept on this computer beside the other settings and never in a report.
// Each run of a report gets the one chosen for it. The page and the AI see its name, never its password.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { writePrivate } from './studio-home.mjs';

/** What a run may do to the database: refuse, ask each time, or go on without asking */
export const WRITES = ['never', 'ask', 'allow'];
/** The requests that reach a database */
const RUNS = /^\/api\/(render|data\/parameter-choices|data\/source\/\d+\/schema|data\/dataset(\/\d+(\/(preview|inputs))?)?)$/;

const refuse = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
const text = (value, max = 2000) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
/** For the page: everything but the password */
const shown = ({ password, ...rest }) => ({ ...rest, hasPassword: Boolean(password) });

export function createConnections(file) {
  function read() {
    let raw;
    try {
      raw = readFileSync(file, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return { connections: [], reports: {} };
      throw err;
    }
    try {
      const data = JSON.parse(raw);
      if (Array.isArray(data.connections)) return { connections: data.connections, reports: data.reports ?? {} };
    } catch {
      // Below: a damaged file is told, not replaced
    }
    throw refuse('DAMAGED', `The file of the saved connections cannot be read: ${file}`, 500);
  }
  const write = (data) => writePrivate(file, `${JSON.stringify(data, null, 2)}\n`);

  function forReport(report) {
    if (!report) return null;
    const { connections, reports } = read();
    return connections.find((c) => c.id === reports[report]) ?? null;
  }

  return {
    list(report) {
      const { connections, reports } = read();
      const chosen = connections.some((c) => c.id === reports[report]) ? reports[report] : null;
      return { connections: connections.map(shown), chosen };
    },
    save(given) {
      const data = read();
      const old = data.connections.find((c) => c.id === given.id);
      const next = {
        id: old?.id ?? randomUUID(),
        name: text(given.name, 80),
        driver: text(given.driver, 200),
        url: text(given.url),
        user: text(given.user, 200),
        // Not given: the page does not know it, it stays
        password: typeof given.password === 'string' ? given.password : (old?.password ?? ''),
        writes: WRITES.includes(given.writes) ? given.writes : 'ask',
        aiWrites: given.writes === 'allow' && given.aiWrites === true,
      };
      if (!next.name) throw refuse('NAME', 'A name is required.');
      if (!/^jdbc:/i.test(next.url)) throw refuse('ADDRESS', 'The address must start with jdbc:');
      if (!next.driver) throw refuse('DRIVER', 'A driver is required.');
      if (data.connections.some((c) => c.id !== next.id && c.name.toLowerCase() === next.name.toLowerCase())) throw refuse('NAME_TAKEN', 'This name is taken.');
      data.connections = old ? data.connections.map((c) => (c.id === next.id ? next : c)) : [...data.connections, next];
      write(data);
      return shown(next);
    },
    remove(id) {
      const data = read();
      data.connections = data.connections.filter((c) => c.id !== id);
      data.reports = Object.fromEntries(Object.entries(data.reports).filter(([, used]) => used !== id));
      write(data);
    },
    /** `id` null: the report uses its own address */
    choose(report, id) {
      const data = read();
      if (id && !data.connections.some((c) => c.id === id)) throw refuse('UNKNOWN', 'This connection no longer exists.', 404);
      if (id) data.reports[report] = id;
      else delete data.reports[report];
      write(data);
    },
    /** What a test needs. A password that was not typed again is the saved one. */
    login(given) {
      const old = given.id ? read().connections.find((c) => c.id === given.id) : null;
      const from = (key) => (typeof given[key] === 'string' ? given[key] : (old?.[key] ?? ''));
      return { odaDriverClass: from('driver'), odaURL: from('url'), odaUser: from('user'), odaPassword: from('password') };
    },
    forReport,
    /** The body of a request with the connection of its report. `who`: "page" or "ai", whose right to write is decided by its gate. */
    withConnection(url, body, report, who) {
      if (!RUNS.test(url)) return body;
      const { connection: _never, connectionId, ...asked } = body;
      // The page may look at another saved database than the one of the report
      const c = connectionId && who === 'page' ? read().connections.find((one) => one.id === connectionId) : forReport(report);
      if (connectionId && who === 'page' && !c) throw refuse('UNKNOWN', 'This connection no longer exists.', 404);
      if (!c) return asked;
      const next = { ...asked, connection: { driver: c.driver, url: c.url, user: c.user, password: c.password, readOnly: c.writes === 'never' } };
      if (c.writes === 'never') {
        delete next.allowDdl;
        delete next.acceptWrites;
      } else if (c.writes === 'allow' && who === 'page') next.allowDdl = true;
      return next;
    },
    /** True when the user let the AI write in the database of this report without a question */
    aiMayWrite: (report) => {
      const c = forReport(report);
      return Boolean(c && c.writes === 'allow' && c.aiWrites);
    },
  };
}

/** Answers /api/connections. False for any other address. */
export function connectionRoutes({ connections, openReport, test, readJson, sendJson }) {
  return async function handle(req, res, pathname) {
    if (pathname !== '/api/connections' && !pathname.startsWith('/api/connections/')) return false;
    const rest = pathname.slice('/api/connections/'.length);
    try {
      const body = req.method === 'POST' ? await readJson(req) : null;
      const report = async () => (await openReport().catch(() => null)) ?? '';
      if (req.method === 'GET' && !rest) sendJson(res, 200, { ok: true, ...connections.list(await report()) });
      else if (req.method === 'POST' && !rest) sendJson(res, 200, { ok: true, connection: connections.save(body) });
      else if (req.method === 'POST' && rest === 'choose') {
        const now = await report();
        if (!now) throw refuse('NO_REPORT', 'No report is open.', 409);
        connections.choose(now, body.id ?? null);
        sendJson(res, 200, { ok: true, ...connections.list(now) });
      } else if (req.method === 'POST' && rest === 'test') sendJson(res, 200, await test(connections.login(body)));
      else if (req.method === 'DELETE' && rest) {
        connections.remove(rest);
        sendJson(res, 200, { ok: true, ...connections.list(await report()) });
      } else sendJson(res, 404, { ok: false, error: 'Unknown address' });
    } catch (err) {
      sendJson(res, err.status || 400, { ok: false, code: err.code, error: err.message });
    }
    return true;
  };
}
