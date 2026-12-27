import http from 'node:http';

/** Like `fetch` for a program on this computer, but it waits as long as it takes: `fetch` gives up after 5 minutes. */
export function patientFetch(url, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, headers, agent: false }, (res) => {
      const parts = [];
      res.on('data', (part) => parts.push(part));
      res.on('error', reject);
      res.on('end', () => {
        try {
          const status = res.statusCode;
          const empty = method === 'HEAD' || [204, 205, 304].includes(status);
          const headers = Object.entries(res.headers).map(([k, v]) => [k, String(v)]);
          resolve(new Response(empty ? null : Buffer.concat(parts), { status, headers }));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}
