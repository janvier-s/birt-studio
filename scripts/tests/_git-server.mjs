// A Git server on this computer only, for the tests: `git http-backend` behind a name and a password.
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';

const execPath = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();

/**
 * Serves the bare repositories of `folder`. `login`: "name:password", or null for everyone. `env`: that of the test.
 * `cut(req)`: true to take what is sent and close the line without an answer.
 */
export async function startGitServer(folder, { login = null, env = process.env, cut = () => false } = {}) {
  let requests = 0;
  const server = http.createServer((req, res) => {
    requests++;
    const given = Buffer.from((req.headers.authorization ?? '').replace(/^Basic /, ''), 'base64').toString('utf8');
    if (login && given !== login) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="test"' });
      return res.end();
    }
    const url = new URL(req.url, 'http://127.0.0.1');
    const child = spawn(path.join(execPath, 'git-http-backend'), [], {
      env: {
        ...env, GIT_PROJECT_ROOT: folder, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: url.pathname, QUERY_STRING: url.search.slice(1), REQUEST_METHOD: req.method,
        CONTENT_TYPE: req.headers['content-type'] ?? '', REMOTE_USER: login?.split(':')[0] ?? 'anyone', REMOTE_ADDR: '127.0.0.1',
        ...(req.headers['content-encoding'] && { HTTP_CONTENT_ENCODING: req.headers['content-encoding'] }),
        ...(req.headers['git-protocol'] && { GIT_PROTOCOL: req.headers['git-protocol'] }),
        ...(req.headers['content-length'] && { CONTENT_LENGTH: req.headers['content-length'] }),
      },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    child.stdin.on('error', () => {});
    req.pipe(child.stdin);
    if (cut(req)) {
      child.stdout.resume();
      child.on('close', () => req.socket.destroy());
      return undefined;
    }
    let head = Buffer.alloc(0);
    let isBody = false;
    child.stdout.on('data', (chunk) => {
      if (isBody) return res.write(chunk);
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf('\r\n\r\n');
      if (end < 0) return undefined;
      isBody = true;
      const headers = head.toString('latin1', 0, end).split('\r\n').map((line) => /^([^:]+):\s*(.*)$/.exec(line).slice(1));
      const status = headers.find(([name]) => name.toLowerCase() === 'status')?.[1];
      res.writeHead(status ? parseInt(status, 10) : 200, Object.fromEntries(headers.filter(([name]) => name.toLowerCase() !== 'status')));
      return res.write(head.subarray(end + 4));
    });
    child.stdout.on('end', () => res.end());
    return undefined;
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    port,
    url: (name, user = '') => `http://${user && `${user}@`}127.0.0.1:${port}/${name}`,
    requests: () => requests,
    stop: () => new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    }),
  };
}
