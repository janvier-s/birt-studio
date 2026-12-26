// /api/templates: the list, a new report from one, and the user's own ones made from the open report.

export function templateRoutes({ templates, daemonJson, readJson, sendJson }) {
  /** The open report, when it is the one of the page */
  async function openReport(req) {
    const report = await daemonJson('/api/report');
    const meant = req.headers['x-birt-report'];
    if (meant && decodeURIComponent(meant) !== report.path) throw Object.assign(new Error('Another report is open now'), { code: 'REPORT_CHANGED', status: 409 });
    return report.xml;
  }
  const answers = {
    'GET ': () => templates.list(),
    'GET check': async (req) => templates.check(await openReport(req)),
    'POST create': async (_req, body) => templates.create(body),
    'POST demo': () => templates.demo(),
    'POST save': async (req, body) => ({ ...templates.save(body, await openReport(req)), ...templates.list() }),
    'POST remove': async (_req, body) => {
      templates.remove(body.id);
      return templates.list();
    },
  };

  /** True when the request was for a template */
  return async function handle(req, res, pathname) {
    if (pathname !== '/api/templates' && !pathname.startsWith('/api/templates/')) return false;
    const name = pathname.slice('/api/templates'.length).replace(/^\//, '');
    try {
      if (req.method === 'GET' && name.startsWith('picture/')) {
        const picture = templates.picture(name.slice('picture/'.length));
        if (!picture) sendJson(res, 404, { ok: false, error: 'No picture' });
        else {
          res.writeHead(200, { 'Content-Type': picture.type, 'Cache-Control': 'private, no-cache' });
          res.end(picture.body);
        }
        return true;
      }
      const answer = answers[`${req.method} ${name}`];
      if (!answer) sendJson(res, 404, { ok: false, error: 'Unknown address' });
      else sendJson(res, 200, { ok: true, ...(await answer(req, req.method === 'POST' ? await readJson(req) : null)) });
    } catch (err) {
      sendJson(res, err.status || 400, { ok: false, code: err.code, detail: err.detail, error: err.message });
    }
    return true;
  };
}
