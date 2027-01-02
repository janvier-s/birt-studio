import { hideSecrets } from './ai-permissions.mjs';
import { maskText } from './redact.mjs';
import { patientFetch } from './patient-fetch.mjs';
import { recordProxyUsage } from './feature-usage.mjs';

// Long, or without effect on the report: the AI does not wait for them
const NO_CHANGE = /^\/api\/(render|render\/stop|element\/\d+\/copy|expression\/check|data\/dataset\/\d+\/preview|data\/parameter-choices|data\/connection-test|data\/source\/\d+\/schema)$/;

export async function proxyDaemon(req, res, url, {
  daemonFetch, DAEMON_URL, openReport, connections, gate, broadcast, clearSelection, readBody, sendJson,
}) {
  const { pathname } = url;
  try {
    let body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : undefined;
    if (req.method === 'POST' && /^\/api\/(render|data\/dataset|data\/parameter-choices|data\/source\/\d+\/schema$)/.test(pathname)) {
      let asked;
      try {
        asked = JSON.parse(String(body) || '{}');
      } catch {
        return sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
      }
      const report = await openReport();
      try {
        body = JSON.stringify(connections.withConnection(pathname, asked, report, 'page'));
      } catch (err) {
        if (!err.code) throw err;
        return sendJson(res, err.status || 400, { ok: false, code: err.code, error: err.message });
      }
    }
    const send = async () => {
      const answer = await daemonFetch(`${pathname}${url.search}`, {
        method: req.method,
        headers: {
          ...(body && { 'Content-Type': req.headers['content-type'] || 'application/json' }),
          // The report the page means: the daemon refuses a change when another one is open
          ...(req.headers['x-birt-report'] && { 'X-Birt-Report': req.headers['x-birt-report'] }),
        },
        body,
      }, pathname === '/api/render' ? patientFetch : fetch); // A long render is stopped by the user, not by a clock
      const bytes = Buffer.from(await answer.arrayBuffer());
      // A driver can put its connection string in an error or its nested details.
      if (!answer.ok && /json/i.test(answer.headers.get('content-type') || '')) {
        const text = bytes.toString('utf8');
        try {
          return [answer, Buffer.from(JSON.stringify(hideSecrets(JSON.parse(text))))];
        } catch {
          return [answer, Buffer.from(maskText(text))];
        }
      }
      return [answer, bytes];
    };
    const changes = req.method !== 'GET' && !NO_CHANGE.test(pathname);
    const [upstream, buf] = await (changes ? gate.fromPage(send) : send());
    // The other tabs still show the report of before
    if (pathname === '/api/close' && upstream.ok) {
      clearSelection();
      broadcast('report-closed', {});
    }
    if (pathname === '/api/open' && upstream.ok) broadcast('report-opened', {});
    const headers = {
      'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
      'Content-Length': buf.length,
    };
    if (upstream.headers.has('x-render-ms')) headers['X-Render-Ms'] = upstream.headers.get('x-render-ms');
    if (upstream.headers.has('x-render-trusted')) headers['X-Render-Trusted'] = upstream.headers.get('x-render-trusted');
    if (upstream.headers.has('x-render-errors')) headers['X-Render-Errors'] = upstream.headers.get('x-render-errors');
    if (upstream.headers.has('x-render-problems')) headers['X-Render-Problems'] = upstream.headers.get('x-render-problems');
    if (upstream.headers.has('x-render-missing-fonts')) headers['X-Render-Missing-Fonts'] = upstream.headers.get('x-render-missing-fonts');
    if (upstream.headers.has('x-render-phase')) headers['X-Render-Phase'] = upstream.headers.get('x-render-phase');
    if (upstream.headers.has('x-render-map')) headers['X-Render-Map'] = upstream.headers.get('x-render-map');
    recordProxyUsage({
      method: req.method,
      pathname,
      status: upstream.status,
      resHeaders: upstream.headers,
      reqBody: body,
      resBody: /json/i.test(upstream.headers.get('content-type') || '') ? buf : undefined,
    });
    res.writeHead(upstream.status, headers);
    return res.end(buf);
  } catch (err) {
    // Refused here: the daemon was not asked
    if (err.status === 413) return sendJson(res, 413, { ok: false, code: err.code, error: err.message });
    return sendJson(res, 502, { ok: false, error: `BIRT daemon unreachable (${DAEMON_URL}): ${err.message}` });
  }
}
