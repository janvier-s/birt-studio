// A template is made to be copied and given away: what is secret in a report must not go with it. Works on the XML as BIRT writes it.

const SECRET_NAME = /password|passwd|\bpwd\b|passphrase|secret|token|mot.?de.?passe/i;
const PLAIN = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => PLAIN[name]);
const nameIn = (tag) => decode(/\bname="([^"]*)"/.exec(tag)?.[1] ?? '');

/** The elements that hold a value, with the name of what holds them: a connection, a data set, a parameter */
const OWNER = /<((?:oda|script|derived|joint|cube)-data-source|(?:oda|script|derived|joint)-data-set|scalar-parameter)\b[^>]*>[\s\S]*?<\/\1>/g;

/** { xml, found }: the report without its passwords, and where they were (names of connections, data sets and parameters; '' for the rest). `each` is given every value and where it was: a value is never to be shown */
export function withoutSecrets(source, each = () => {}) {
  const found = new Set();
  const clean = (part, owner) => {
    const drop = (whole, value) => {
      if (!value.trim()) return whole;
      found.add(owner);
      each(value, owner);
      return '';
    };
    return part
      // <property name="odaPassword">, also written encrypted by BIRT, which anyone can read back
      .replace(/<((?:encrypted-|text-|xml-)?property|expression)\b([^>]*)>([\s\S]*?)<\/\1>/g, (whole, _tag, attributes, value) => (SECRET_NAME.test(nameIn(attributes)) ? drop(whole, value) : whole))
      // A property of the driver, and one bound to a formula: its name is beside its value
      .replace(/<(ex-property|structure)\b[^>]*>(?:(?!<\/?\1\b)[\s\S])*<\/\1>/g, (whole, tag) => {
        const name = tag === 'structure' ? /<property name="(?:name|paramName|variableName)">([^<]*)</.exec(whole)?.[1] : /<name>([^<]*)</.exec(whole)?.[1];
        return SECRET_NAME.test(name ?? '') && /<(value|expression)\b[^>]*>\s*[^<\s]/.test(whole) ? drop(whole, /<(value|expression)\b[^>]*>([^<]*)/.exec(whole)[2]) : whole;
      })
      // Inside an address: jdbc:...?password=x and //user:x@server
      .replace(/((?:password|passwd|pwd|secret|token)\s*=\s*)([^;&?\s"'<>]+)/gi, (whole, start, value) => {
        if (/^(null|true|false|\$\{)/.test(value) || !/jdbc:|:\/\//i.test(part)) return whole;
        found.add(owner);
        each(value, owner);
        return start;
      })
      .replace(/(\/\/[^/@:\s"'<>]+):([^@/\s"'<>]+)@/g, (_, start, value) => (found.add(owner), each(value, owner), `${start}@`))
      .replace(/(jdbc:oracle:\w+:[^/@\s"'<>]+)\/([^@\s"'<>]+)@/gi, (_, start, value) => (found.add(owner), each(value, owner), `${start}@`))
      // A script or a formula: setPassword("x"), password = "x", params["password"] = "x", "password", "x"
      .replace(/((?:password|passwd|\bpwd|passphrase|secret|token|mot_?de_?passe)\w*(?:"|'|&quot;)?\]?\s*(?:=|:|\(|,)\s*)("|'|&quot;)((?:(?!\2)[^\n])+)\2/gi, (_, start, quote, value) => (found.add(owner), each(value, owner), `${start}${quote}${quote}`));
  };
  const parameter = (whole, owner) => {
    if (!SECRET_NAME.test(owner) && !/<property name="concealValue">true</.test(whole)) return whole;
    return whole.replace(/<(simple-property-list|expression|property) name="defaultValue"[^>]*>([\s\S]*?)<\/\1>/g, (list, _tag, value) => {
      const text = value.replace(/<[^>]*>/g, '');
      if (!text.trim()) return list;
      found.add(owner);
      each(text, owner);
      return '';
    });
  };
  let at = 0;
  let xml = '';
  for (const m of source.matchAll(OWNER)) {
    const owner = nameIn(/^<[^>]*>/.exec(m[0])[0]);
    xml += clean(source.slice(at, m.index), '') + clean(m[1] === 'scalar-parameter' ? parameter(m[0], owner) : m[0], owner);
    at = m.index + m[0].length;
  }
  return { xml: xml + clean(source.slice(at), ''), found: [...found] };
}

// Wider than in a report: "db.pass", "api.key"
const SECRET_KEY = /password|passwd|pwd|passphrase|secret|token|mot.?de.?passe|(^|[^a-z])(pass|mdp)($|[^a-z])|api.?key/i;
/** "password=Password" is the text of a label, not a password. Only words that go with it, and a capital first: asking once too often is safer */
const LABEL = /^(?:(?:an?|the|your|new|old|current|user|database|enter|type|repeat|confirm|le|la|un|votre|vos|nouveau|ancien|saisir|saisissez|entrer|entrez|confirmer|confirmez|répéter|répétez)\s+)*(?:password|passphrase|secret|token|jeton|mot de passe)(?:\s+(?:actuel|utilisateur))?[\s:*]*$/i;
const isLabel = (value) => /^\p{Lu}/u.test(value) && LABEL.test(value.replace(/\s+/g, ' '));

/** The lines of a .properties file as Java reads them: { key, value, written }. `written`: the value as it is in the file, whole and by line */
function* properties(text) {
  const plain = (part) => part.replace(/\\(?:u([0-9a-f]{4})|([\s\S]))/gi, (_, code, one) => (code ? String.fromCharCode(parseInt(code, 16)) : { t: '\t', n: '\n', r: '\r', f: '\f' }[one] ?? one));
  const rows = text.split(/\r\n|\n|\r/);
  for (let i = 0; i < rows.length; i++) {
    let line = rows[i].replace(/^[ \t\f]+/, '');
    if (!line || /^[#!]/.test(line)) continue;
    const ends = []; // Where each row ends in the line
    while (/(?:^|[^\\])(?:\\\\)*\\$/.test(line) && i + 1 < rows.length) {
      line = line.slice(0, -1);
      ends.push(line.length);
      line += rows[++i].replace(/^[ \t\f]+/, '');
    }
    const key = /^(?:\\[\s\S]|[^\\=: \t\f])*/.exec(line)[0];
    const start = key.length + /^[ \t\f]*[=:]?[ \t\f]*/.exec(line.slice(key.length))[0].length;
    const cuts = [start, ...ends.filter((end) => end > start), line.length];
    yield { key: plain(key), value: plain(line.slice(start)).trim(), written: [line.slice(start), ...cuts.slice(1).map((end, n) => line.slice(cuts[n], end))].map((one) => one.trim()) };
  }
}

/** As `withoutSecrets`, for any text file that goes with a report. `name`: a file of messages or settings has lines "name=value" */
export function secretsIn(text, name, each) {
  withoutSecrets(text, each);
  if (!/\.properties$/i.test(name)) return;
  for (const { key, value, written } of properties(text)) {
    // An address can be written with escapes: jdbc\:mysql\://
    if (value !== written[0]) withoutSecrets(value, (one) => each(one, ''));
    if (!SECRET_KEY.test(key) || !value || isLabel(value) || /^(true|false|null|\$\{[^:}]*\})$/.test(value)) continue;
    // Each form, for what a check of the team can print
    for (const one of new Set([value, ...written])) if (one) each(one, '');
  }
}

const PLACE = /^([a-z][\w+.-]+:|[\\/]|[a-z]:)/i;

/** The files the report reads, as it names them: images, libraries, style sheets, scripts and messages. Not those of the web. */
export function filesUsed(xml) {
  const names = [
    ...xml.matchAll(/<list-property name="(?:libraries|cssStyleSheets|includeScripts)">([\s\S]*?)<\/list-property>/g),
  ].flatMap((m) => [...m[1].matchAll(/<property name="fileName">([^<]*)</g)].map((f) => f[1]));
  for (const m of xml.matchAll(/<image\b[\s\S]*?<\/image>/g)) {
    if (!/<property name="source">file</.test(m[0])) continue;
    const [, attributes, uri] = /<expression name="uri"([^>]*)>\s*([^<]*)/.exec(m[0]) ?? [];
    if (/type="constant"/.test(attributes ?? '')) names.push(uri.trim());
    else if (uri) names.push(/^("|'|&quot;|&apos;)([\s\S]+?)\1/.exec(uri)?.[2] ?? '');
  }
  for (const m of xml.matchAll(/<simple-property-list name="includeResource">([\s\S]*?)<\/simple-property-list>/g)) {
    for (const [, name] of m[1].matchAll(/<value\b[^>]*>([^<]*)</g)) if (name.trim()) names.push(`${name.trim().replace(/\.properties$/i, '')}.properties`);
  }
  return [...new Set(names.map(decode))].filter((name) => name && (!/^[a-z][\w+.-]+:/i.test(name) || /^file:/i.test(name)));
}

/** Those the report reads from beside it: a copy in another folder does not find them */
export const filesBeside = (xml) => filesUsed(xml).filter((name) => !PLACE.test(name));
