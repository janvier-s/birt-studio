// The HTML that BIRT made, ready for the frame of the preview. The report wrote some of it: it may load nothing from
// elsewhere, and change neither the rules of the page nor where its links lead.

/** The downloaded fonts come from the app, the pictures are in the page itself, and BIRT writes its styles in it */
export const PREVIEW_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self' data:; base-uri 'none'; form-action 'none';";
/** A trusted report may also show remote http(s) pictures in the HTML preview */
export const PREVIEW_POLICY_TRUSTED = "default-src 'none'; style-src 'unsafe-inline'; img-src data: http: https:; font-src 'self' data:; base-uri 'none'; form-action 'none';";

const REFUSED = new Set(['refresh', 'content-security-policy', 'content-security-policy-report-only']);

/** "&#114;efresh" is "refresh" for a browser */
const decoded = (value: string) =>
  value.replace(/&#(?:x([0-9a-f]{1,6})|(\d{1,7}));?/gi, (whole, hex, decimal) => {
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

// Each one starts where the last one ended, so that a long broken tag costs nothing more than its length
const GAP = /[\s/]*/y;
const NAME = /[^\s/>][^\s/>=]*/y;
const VALUE = /\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"'][^\s>]*)?)/y;

const MAX_ATTRIBUTES = 40;

/** Reads the attributes of a tag as a browser does: a ">" between quotes does not end it. Null when it has no end, or too many. */
function readTag(html: string, from: number): { end: number; attributes: [string, string][] } | null {
  const attributes: [string, string][] = [];
  let at = from;
  const next = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const found = pattern.exec(html);
    if (found) at = pattern.lastIndex;
    return found;
  };
  while (at < html.length && attributes.length < MAX_ATTRIBUTES) {
    next(GAP);
    if (html[at] === '>') return { end: at + 1, attributes };
    const name = next(NAME);
    if (!name) return null;
    const value = next(VALUE);
    attributes.push([name[0].toLowerCase(), value?.[1] ?? value?.[2] ?? value?.[3] ?? '']);
  }
  return null;
}

/** Without `<base>`, and without the `<meta>` that leave the page or set a policy */
function withoutPageOrders(html: string): string {
  let out = '';
  let kept = 0;
  const opening = /<(base|meta)(?=[\s/>])/gi;
  for (let found = opening.exec(html); found; found = opening.exec(html)) {
    const tag = readTag(html, opening.lastIndex);
    const refused = !tag || found[1].toLowerCase() === 'base' || tag.attributes.some(([name, value]) => name === 'http-equiv' && REFUSED.has(decoded(value).trim().toLowerCase()));
    if (!refused) continue;
    // A space in its place: what is around it must not become a new tag
    out += `${html.slice(kept, found.index)} `;
    kept = opening.lastIndex = tag?.end ?? opening.lastIndex;
  }
  return out + html.slice(kept);
}

/**
 * For the `srcDoc` of a preview. The policy comes right after the doctype, before anything of the report: a browser puts it
 * in the head by itself, and a `<head>` written in a comment or a text cannot take it away.
 */
export function previewHtml(html: string, trusted = false): string {
  const clean = withoutPageOrders(html);
  const doctype = /^\s*<!doctype[^>]*>/i.exec(clean)?.[0] ?? '';
  const policy = trusted ? PREVIEW_POLICY_TRUSTED : PREVIEW_POLICY;
  return `${doctype}<meta http-equiv="Content-Security-Policy" content="${policy}">${clean.slice(doctype.length)}`;
}

/** The address of a link that may open in the browser: whole, and of the web or of a mail. Null for any other. */
export function outsideLink(href: string): URL | null {
  if (!/^\s*(https?:\/\/|mailto:)/i.test(href) || !URL.canParse(href)) return null;
  const url = new URL(href);
  return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url : null;
}
