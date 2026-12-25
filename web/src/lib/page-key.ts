// The key of this browser, besides its cookie. A cookie goes to every program that listens on 127.0.0.1, whatever its
// port; this key only leaves the page in a header, for BIRT Studio. The sign-in link brings it after the "#".
const NAME = 'birt-studio-page-key';

const given = /^#key=([\w-]+)$/.exec(globalThis.location?.hash ?? '')?.[1];
if (given) {
  localStorage.setItem(NAME, given);
  history.replaceState(null, '', location.pathname + location.search);
}

/** `fetch` for the routes of BIRT Studio */
export function apiFetch(path: `/api/${string}`, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Birt-Page', localStorage.getItem(NAME) ?? '');
  return fetch(path, { ...init, headers });
}

/** A link in a report, a PDF or an answer must not open the app itself: its pages would run with the rights of the user */
export function isOwnAddress(href: string): boolean {
  if (!URL.canParse(href, location.href)) return false;
  const url = new URL(href, location.href);
  if (url.protocol === 'blob:') return true;
  const local = /^(localhost|.*\.localhost|127(\.\d+){3}|\[::1\]|\[::ffff:7f[0-9a-f:]+\]|0\.0\.0\.0|\[::\])\.?$/.test(url.hostname);
  return url.origin === location.origin || (local && url.port === location.port);
}
