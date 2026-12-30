// What each BIRT tool may do, and what always needs the user's agreement. No side effect here: the bridge decides
// with it (ai-gate.mjs). When something is not recognised, it asks.
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { maskSecrets, maskText } from './redact.mjs';
export { TOOL_CLASSES } from './mcp-tools.mjs';
export { maskSecrets };

// ---- Arguments ----

/** Only the declared fields, with the declared types: an ID such as "5/../../save" would reach another address. */
export function cleanArguments(schema, args, where = '') {
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error(`${where || 'arguments'} must be an object`);
  const out = {};
  for (const [key, spec] of Object.entries(schema.properties || {})) {
    const value = args[key];
    if (value === undefined || value === null) continue;
    out[key] = cleanValue(spec, value, where ? `${where}.${key}` : key);
  }
  for (const key of schema.required || []) {
    if (out[key] === undefined) throw new Error(`${where ? `${where}.` : ''}${key} is required`);
  }
  return out;
}

function cleanValue(spec, value, name) {
  if (spec.type === 'number') {
    const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${name} must be a whole number`);
    return n;
  }
  if (spec.type === 'array') {
    if (!Array.isArray(value)) throw new Error(`${name} must be a list`);
    return value.map((v, i) => (spec.items?.type === 'object' ? cleanArguments(spec.items, v, `${name}[${i}]`) : v));
  }
  if (spec.type === 'object') {
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name} must be an object`);
    return spec.properties ? cleanArguments(spec, value, name) : value;
  }
  if (spec.type && typeof value !== spec.type) throw new Error(`${name} must be a ${spec.type}`);
  if (spec.enum && !spec.enum.includes(value)) throw new Error(`${name} must be one of: ${spec.enum.join(', ')}`);
  return value;
}

// ---- SQL ----

const WRITE_WORDS =
  /\b(INSERT|UPDATE|DELETE|MERGE|UPSERT|INTO|DROP|CREATE|ALTER|TRUNCATE|CALL|EXEC|EXECUTE|GRANT|REVOKE|DENY|LOCK|BACKUP|RESTORE|SHUTDOWN|KILL|DBCC|BULK|RECONFIGURE|OPENROWSET|OPENQUERY|OPENDATASOURCE|WAITFOR|HANDLER|DECLARE|BEGIN|COMMIT|ROLLBACK)\b/i;
const SQL_DOT_MEMBER = String.raw`(?:["\x60\]]?\s*\.\s*["\x60\[]?\w+)?`;
const SQL_DBLINK = String.raw`(?:\s*@\s*["\x60\[]?\w+(?:\.\w+)*["\x60\]]?)?`;
const WRITE_CALL_NAMES = String.raw`nextval|setval|lo_\w+|dblink\w*|pg_(?:read|write|ls|terminate|cancel|reload|rotate|advisory|switch|create|drop|file|stat_file)\w*|query_to_xml\w*|load_file|load_extension|sys_\w+|xp_\w+|sp_\w+|csvwrite|file_write|file_read|link_schema|set_config|utl_\w+${SQL_DOT_MEMBER}|dbms_\w+${SQL_DOT_MEMBER}|sleep|pg_sleep|benchmark`;
// Known functions that write, or that read files or other servers (checked after linear comment stripping)
const WRITE_CALLS = new RegExp(String.raw`\b(?:${WRITE_CALL_NAMES})["\x60\]]?${SQL_DBLINK}\s*\(`, 'i');

/** Linear-time SQL comment stripper supporting nested block comments, quotes, and PostgreSQL dollar quotes. */
function stripSqlComments(sql) {
  let out = '';
  let depth = 0;
  let quote = '';
  let dollarTag = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        out += dollarTag;
        i += dollarTag.length - 1;
        dollarTag = '';
      } else {
        out += ch;
      }
      continue;
    }
    if (quote) {
      out += ch;
      if (quote === "'" && ch === '\\' && next !== undefined) { out += next; i++; }
      else if (ch === quote && next === quote) { out += next; i++; }
      else if (ch === quote) quote = '';
      continue;
    }
    if (depth > 0) {
      if (ch === '/' && next === '*') { depth++; i++; }
      else if (ch === '*' && next === '/') { depth--; i++; if (depth === 0) out += ' '; }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; out += ch; continue; }
    if (ch === '$') {
      const m = /^\$(?:[A-Za-z_]\w*)?\$/.exec(sql.slice(i));
      if (m) {
        dollarTag = m[0];
        out += dollarTag;
        i += dollarTag.length - 1;
        continue;
      }
    }
    if (ch === '/' && next === '*') { depth = 1; i++; continue; }
    if ((ch === '-' && next === '-') || ch === '#') {
      out += ' ';
      while (i < sql.length && sql[i] !== '\n') i++;
      if (i < sql.length) out += '\n';
      continue;
    }
    out += ch;
  }
  return out;
}

/** True only for one plain SELECT, or WITH ... SELECT. Doubt means false: a question costs little. */
export function isReadQuery(sql) {
  if (typeof sql !== 'string') return false;
  // MySQL runs what is inside /*! ... */; PostgreSQL U&"..." can hide identifier characters
  if (/\/\*[!+M]/i.test(sql) || /\bU&"/i.test(sql) || sql.includes('\0')) return false;
  // The words are looked for in the whole text, comments and quotes included: no way to hide one there
  if (WRITE_WORDS.test(sql) || WRITE_CALLS.test(sql)) return false;
  const stripped = stripSqlComments(sql);
  if (WRITE_CALLS.test(stripped)) return false;
  const bare = stripped.trimStart();
  if (!/^(SELECT|WITH)\b/i.test(bare)) return false;
  return !bare.replace(/;\s*$/, '').includes(';');
}

// Drivers that only read files
const FILE_DATA_SET = /oda\.(flatfile|xml|excel)/i;
// The only one whose query names the file: the others keep it in their source
const FLAT_FILE = /oda\.flatfile/i;
// Code of a report that can change its own queries, or reach Java
const RISKY_SCRIPT = /queryText|Packages|\bjava\b|javax|importPackage|importClass|JavaImporter|getDesignHandle|extensionProperties|execute/i;

const connectionOf = (report, name) => {
  const source = (report.dataSources || []).find((s) => s.name === name);
  return [name || '?', maskSecrets(source?.odaURL || '')].filter(Boolean).join(' · ');
};

const scriptsIn = (xml = '') => [...xml.matchAll(/<method\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/method>/g)].map((m) => ({ name: m[1], code: plainXml(m[2]) }));
const computedQuery = (xml = '') =>
  [...xml.matchAll(/<list-property name="propertyBindings">[\s\S]*?<\/list-property>/g)].some((m) => />\s*queryText\s*</.test(m[0]));

function plainXml(text) {
  return text.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e]);
}

/** Reasons to ask before running the queries of these data sets. */
function queryReasons(report, dataSets) {
  const reasons = [];
  for (const d of dataSets) {
    if (d.type === 'JointDataSet' || d.type === 'ScriptDataSet' || FILE_DATA_SET.test(d.extensionId || '')) continue;
    if (!isReadQuery(d.queryText)) reasons.push({ kind: 'sql', text: d.queryText || '', source: `${d.name} · ${connectionOf(report, d.dataSource)}` });
  }
  if (computedQuery(report.xml)) reasons.push({ kind: 'sql', text: '', source: dataSets.map((d) => d.name).join(', '), computed: true });
  for (const s of scriptsIn(report.xml)) if (RISKY_SCRIPT.test(s.code)) reasons.push({ kind: 'run-script', text: s.code, source: s.name });
  return reasons;
}

// ---- Expressions and texts ----

const STRING = String.raw`"(?:[^"\\\n]|\\["'\\nrt/])*"|'(?:[^'\\\n]|\\["'\\nrt/])*'`;
const VALUE = new RegExp(
  String.raw`^(?:(?:row|dataSetRow)(?:\._outer)*(?:\[(?:${STRING}|\d+)\]|\.(?!_outer\b|constructor\b|__)[A-Za-z_]\w*)|(?:params|vars)\[(?:${STRING})\](?:\.(?:value|displayText)\b)?|${STRING}|\d+(?:\.\d+)?|(?:true|false|null)\b)`,
);
const CALL = /^(?:BirtMath|BirtStr|BirtDateTime|BirtComp|BirtDuration|Finance|Total)\.(?!constructor|getClass|eval|call|apply|bind|prototype|__)[A-Za-z]\w*\s*(?=\()/;
const OPERATOR = /^(?:===|!==|==|!=|<=|>=|&&|\|\||[-+*%<>!?:,()]|\/(?![/*]))/;

/** Columns, parameters, literals, operators and BIRT's own functions: nothing that can reach Java or the disk. */
export function isSimpleExpression(text) {
  let rest = String(text).trim().replace(/;$/, '').trim();
  let afterValue = false;
  while (rest) {
    let m = CALL.exec(rest);
    if (m && !afterValue) {
      rest = rest.slice(m[0].length + 1);
      continue; // The parenthesis is taken with the name
    }
    m = VALUE.exec(rest);
    if (m && !afterValue) {
      afterValue = true;
    } else {
      m = OPERATOR.exec(rest);
      // "x(" would call x
      if (!m || (m[0] === '(' && afterValue)) return false;
      afterValue = m[0] === ')';
    }
    rest = rest.slice(m[0].length).trimStart();
  }
  return true;
}

const ACTIVE_HTML = /<\s*\/?\s*(script|iframe|object|embed|link|img|image|meta|base|form|svg|style|video|audio|source)\b|\bon\w+\s*=|javascript:|url\s*\(/i;
const ACTIVE_HTML_SCHEMES = /javascript:|url\s*\(/i;
const SAFE_HTML_TAG = /<\/?(?:b|i|u|em|strong|small|sub|sup|br|hr|p|div|span|ul|ol|li|h[1-6]|table|thead|tbody|tr|td|th)\s*\/?>/gi;

function decodeHtmlEntities(text) {
  return text
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(?:x([0-9a-f]+)|(\d+));?/gi, (_, hex, dec) => {
      const code = hex ? parseInt(hex, 16) : parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function unescapeJsString(text) {
  return text.replace(/\\(["'\\nrt/])/g, (_, ch) => ({ n: '\n', r: '\r', t: '\t' })[ch] ?? ch);
}

function matchesActiveHtml(text) {
  if (ACTIVE_HTML.test(text)) return true;
  const decoded = decodeHtmlEntities(text);
  if (ACTIVE_HTML.test(decoded)) return true;
  // Browsers strip ASCII control chars (tab/LF/CR) inside URL schemes such as java\tscript:
  return ACTIVE_HTML_SCHEMES.test(decoded.replace(/[\x00-\x1f]+/g, ''));
}

/** True when HTML text (or a JS expression building HTML) contains active tags, handlers, split HTML tags, javascript: or url(). */
function hasActiveHtml(text, isExpr = false) {
  const s = String(text);
  if (matchesActiveHtml(s)) return true;
  if (!isExpr) return false;
  const literals = [];
  const unescaped = s.replace(new RegExp(STRING, 'g'), (lit) => {
    const val = unescapeJsString(lit.slice(1, -1));
    literals.push(val);
    return `"${val}"`;
  });
  for (const val of literals) {
    if (matchesActiveHtml(val)) return true;
    // Block dynamic tag assembly (e.g. "<" + (true ? "script" : "") + ">"): only complete benign tags may use "<"
    const withoutSafeTags = decodeHtmlEntities(val).replace(SAFE_HTML_TAG, '');
    if (withoutSafeTags.includes('<')) return true;
  }
  const folded = unescaped.replace(/"\s*(?:\)\s*)?(?:\+|,)\s*(?:\(\s*)?"/g, '');
  return matchesActiveHtml(folded);
}

/** A Text can hold code in <VALUE-OF>, and HTML that loads files. */
function isPlainText(text) {
  if (hasActiveHtml(text)) return false;
  let codes = 0;
  const rest = text.replace(/<(viewtime-)?value-of\b([^>]*)>([\s\S]*?)<\/\1?value-of\s*>/gi, (_, _v, attrs, code) => {
    const expr = plainXml(code);
    const htmlFormat = /\bformat\s*=\s*["']?html\b/i.test(attrs || '');
    codes += isSimpleExpression(expr) && (!htmlFormat || !hasActiveHtml(expr, true)) ? 0 : 1;
    return '';
  });
  return codes === 0 && !/value-of/i.test(rest);
}

// ---- Files and connections ----

const PATH_FIELD = /^(uri|file|fileName|imageName|backgroundImage|home|homeFolder|xmlFile|fileList|schemaFileList|resourceFolder|includeResource|location)$|(Path|Folder|Location)$/i;
const CODE_FIELD = /handlerClass|scriptLib|includeScripts/i;

/** Where the file really is, after links and "..". */
function realPlace(file) {
  let known = path.resolve(file);
  const missing = [];
  while (!existsSync(known) && path.dirname(known) !== known) {
    missing.unshift(path.basename(known));
    known = path.dirname(known);
  }
  try {
    known = realpathSync(known);
  } catch {
    // Not readable: keep the written path
  }
  return path.join(known, ...missing);
}

/** null when the file is in the reports folder, otherwise the place to show. */
export function outsidePath(value, { reportPath, workspace }) {
  const text = String(value).trim();
  if (/^(?!file:)[a-z][a-z0-9+.-]+:/i.test(text) || text.startsWith('//') || text.startsWith('\\\\')) return text;
  let file = text.replace(/^file:(\/\/(localhost)?(?=\/))?/i, '');
  try {
    file = decodeURIComponent(file);
  } catch {
    // Not encoded
  }
  const place = realPlace(path.resolve(path.dirname(reportPath || '/'), file));
  const root = workspace ? realPlace(workspace) : '';
  return root && (place === root || place.startsWith(root + path.sep)) ? null : place;
}

/** The file named by the query of a flat file, when it is outside the folder of its source and the reports. */
async function queryFileReasons(query, source, { element, place }) {
  if (!FLAT_FILE.test(source?.extensionId || '')) return [];
  const home = propertyOf((await element(source.id)) || {}, 'HOME')?.value;
  const folder = home ? path.resolve(path.dirname(place.reportPath || '/'), String(home)) : null;
  for (const { index, 0: from } of String(query ?? '').matchAll(/\bfrom\s+/gi)) {
    const rest = String(query).slice(index + from.length);
    const name = /^"((?:[^"\\]|\\.)*)"/.exec(rest)?.[1] ?? rest.replace(/\s*:\s*\{[\s\S]*$/, '').trim();
    for (const file of new Set([name, name.replaceAll('\\', '')])) {
      // The driver puts the folder before any name, also before "/x"
      const full = folder ? path.join(folder, file) : file;
      const outside = outsidePath(full, place);
      if (outside && !(folder && !outsidePath(full, { ...place, workspace: folder }))) return [{ kind: 'file', text: outside, source: 'queryText' }];
    }
  }
  return [];
}

const SECRET_FIELD = /password|passwd|passphrase|secret|token|(?:api|access|private)[_-]?key|^pwd$|^authorization$/i;

/** The agent never receives a password stored in the report. */
export function hideSecrets(value) {
  if (Array.isArray(value)) return value.map(hideSecrets);
  if (value && typeof value === 'object') {
    const secret = SECRET_FIELD.test(value.name || '');
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, (secret && /^(value|localValue|defaultValues?|values)$/.test(k)) || SECRET_FIELD.test(k) ? (v ? '***' : v) : hideSecrets(v)]),
    );
  }
  return typeof value === 'string' ? maskText(value) : value;
}

// ---- One field of an element ----

const PLAIN_TYPES = new Set(['number', 'integer', 'float', 'dimension', 'color', 'choice', 'boolean', 'name', 'elementRef', 'resourceKey', 'memberKey', 'locale', 'dateTime', 'structRef']);

function stringsIn(value) {
  if (value && typeof value === 'object') return Object.values(value).flatMap(stringsIn);
  return typeof value === 'string' ? [value] : [];
}

function fieldReasons(field, type, value, place) {
  const base = field.split('.')[0];
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every((k) => ['value', 'type', 'was'].includes(k))) {
    // "constant" only means something for a formula: a script stays a script, whatever the agent calls it
    if (value.type !== 'constant' || type === 'script' || CODE_FIELD.test(base)) return fieldReasons(field, type, value.value, place);
    if (PATH_FIELD.test(base)) return fieldReasons(field, 'uri', value.value, place);
    if (type === 'htmlExpression') return fieldReasons(field, 'html', value.value, place);
    return type === 'expression' ? [] : fieldReasons(field, type, value.value, place);
  }
  if (Array.isArray(value)) return value.flatMap((v) => fieldReasons(field, type, v, place));
  if (value === null || value === undefined || value === '' || typeof value === 'boolean' || typeof value === 'number') return [];
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (CODE_FIELD.test(base) || type === 'script') return [{ kind: 'script', text, source: field }];
  if (PATH_FIELD.test(base) || type === 'uri') {
    const literal = /^(["'])([^"'\\]*)\1$/.exec(text.trim());
    // Computed when the report runs: the place cannot be known now
    if (type === 'expression' && !literal) return [{ kind: isSimpleExpression(text) ? 'file' : 'script', text, source: field }];
    const outside = outsidePath(literal ? literal[2] : text, place);
    return outside ? [{ kind: 'file', text: outside, source: field }] : [];
  }
  if (type === 'struct' && !LISTS.has(base)) return [{ kind: 'unknown', text, source: field }];
  if (type === 'expression') return isSimpleExpression(text) ? [] : [{ kind: 'script', text, source: field }];
  if (type === 'htmlExpression') return isSimpleExpression(text) && !hasActiveHtml(text, true) ? [] : [{ kind: 'script', text, source: field }];
  if (typeof value === 'object') {
    return stringsIn(value).every((s) => isSimpleExpression(s) || /^[\w -]*$/.test(s)) ? [] : [{ kind: 'script', text, source: field }];
  }
  if (PLAIN_TYPES.has(type)) return [];
  if (type === 'string' || type === 'literalString' || type === 'html') return isPlainText(text) ? [] : [{ kind: 'script', text, source: field }];
  return [{ kind: 'unknown', text, source: field }];
}

const LISTS = new Set(['visibility', 'highlightRules', 'mapRules', 'boundDataColumns', 'filter', 'sort', 'paramBindings']);

const describe = (el) => ({ id: el.id, type: el.type, name: el.displayLabel || el.name || '' });

function propertyOf(el, name) {
  const all = [...(el.properties || []), ...(el.scripts || [])];
  const exact = all.find((p) => p.name === name);
  if (exact) return { ...exact, type: (el.scripts || []).includes(exact) ? 'script' : exact.type };
  // "toc.expressionValue", "pageVariables.x": one expression inside a property
  const parent = name.includes('.') && all.find((p) => p.name === name.split('.')[0] || p.name.startsWith(`${name.split('.')[0]}.`));
  return parent ? { ...parent, type: 'expression', value: null } : null;
}

const show = (field, value) => (SECRET_FIELD.test(field) ? '***' : maskSecrets(typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value)));

/** A list of choices as a person reads it */
function listText(value) {
  if (Array.isArray(value)) return value.map((v) => (v && typeof v === 'object' ? (v.label && v.label !== v.value ? `${v.label} (${v.value})` : v.value) : v)).join(', ');
  if (value && typeof value === 'object') return [value.dataSet, [value.valueColumn, value.labelColumn].filter(Boolean).join(' / '), value.after && `> ${value.after}`].filter(Boolean).join(' · ');
  return value;
}

/** The names of BIRT for what the tools call otherwise */
const PARAMETER_PROPERTY = { required: 'isRequired', multiple: 'paramType', defaultValues: 'defaultValue' };

/** Where an element, or a copy of it, would go */
async function describeCopy(field, args, { element, target, change }) {
  await target(args.id);
  const to = args.targetParentId != null ? describe(await element(args.targetParentId)) : null;
  change(field, '', to ? `${to.type} #${to.id}${args.position != null ? ` [${args.position}]` : ''}` : '');
}

/** What each tool would do, told to `about` (see describeAction) */
const DESCRIBERS = {
  birt_preview_data(args, { report, out, reason }) {
    const d = (report.dataSets || []).find((x) => x.id === args.id);
    if (!d) throw new Error(`Element #${args.id} is not a data set`);
    out.target = describe(d);
    if (args.mode !== 'mock') {
      // A joint data set runs others
      const all = d.type === 'JointDataSet' || d.type === 'DerivedDataSet' ? report.dataSets : [d];
      reason(...queryReasons(report, all));
    }
  },

  birt_render_preview(args, { report, reason }) {
    reason(...queryReasons(report, report.dataSets || []));
  },

  birt_save(args, { report, reason }) {
    reason({ kind: 'save', text: report.path, ...(args.force ? { force: true } : {}) });
  },

  async birt_delete_element(args, { out, target, reason }) {
    const el = await target(args.id);
    reason({ kind: 'delete', text: `${el.type} #${el.id}${out.target.name ? ` · ${out.target.name}` : ''}` });
  },

  async birt_rename_element(args, { out, target, change }) {
    await target(args.id);
    change('name', out.target.name, args.name);
  },

  async birt_batch_rename(args, { element, change }) {
    for (const item of args.items) {
      const el = await element(item.id);
      change(`${el.type} #${item.id}`, describe(el).name, item.name);
    }
  },

  async birt_set_property(args, { report, out, target, change, check, checkFile, reason }) {
    const el = await target(args.id);
    const prop = propertyOf(el, args.name);
    const empty = args.clear || args.value === undefined || args.value === null || args.value === '' || (Array.isArray(args.value) && !args.value.length);
    change(args.name, prop?.value, empty ? '' : args.value);
    if (/DataSource$/.test(el.type)) {
      reason({ kind: 'connection', text: `${args.name} = ${show(args.name, args.value)}`, source: out.target.name });
    } else if (!prop) {
      reason({ kind: 'unknown', text: `${args.name} = ${show(args.name, args.value)}`, source: args.name });
    } else if (empty) {
      const held = Array.isArray(prop.value) ? prop.value.length : 0;
      if (held) reason({ kind: 'delete', text: `${args.name} (${held}) · ${el.type} #${el.id}` });
    } else if (/DataSet$/.test(el.type) && args.name === 'queryText') {
      if (!isReadQuery(args.value)) reason({ kind: 'sql', text: String(args.value), source: `${el.name} · ${connectionOf(report, propertyOf(el, 'dataSource')?.value)}` });
      await checkFile(args.value, propertyOf(el, 'dataSource')?.value);
    } else if (el.type === 'TextData' && args.name.split('.')[0] === 'valueExpr') {
      check(args.name, 'htmlExpression', args.value);
    } else {
      check(args.name, prop.type, args.value);
    }
  },

  async birt_mutate_structure(args, { target, change, check, reason }) {
    const el = await target(args.id);
    const prop = propertyOf(el, args.name);
    const entry = Array.isArray(prop?.value) ? prop.value[args.index ?? -1] : undefined;
    if (args.action === 'remove') {
      reason({ kind: 'delete', text: `${args.name} [${args.index}] · ${el.type} #${el.id}\n${show('', entry)}` });
      return;
    }
    for (const [key, value] of Object.entries(args.item || {})) {
      change(`${args.name}.${key}`, args.action === 'update' ? entry?.[key] : '', value);
      const member = (prop?.structMembers || []).find((m) => m.name === key.split('.')[0]);
      if (!LISTS.has(args.name) || !member) reason({ kind: 'unknown', text: `${args.name}.${key} = ${show(key, value)}`, source: args.name });
      else check(key, key.includes('.') ? 'expression' : member.type, value);
    }
  },

  async birt_add_element(args, { target, change, check, reason }) {
    if (args.parentId != null) await target(args.parentId);
    change(args.type, '', args.text ?? '');
    if (args.text && args.type === 'Text' && !isPlainText(args.text)) reason({ kind: 'script', text: args.text, source: 'Text' });
    if (args.text && args.type === 'TextData') {
      if (hasActiveHtml(args.text, true)) reason({ kind: 'script', text: args.text, source: 'TextData' });
      else check('valueExpr', 'expression', args.text);
    }
  },

  async birt_add_master_page(args, { target, change }) {
    if (args.from != null) await target(args.from);
    change('MasterPage', '', [args.name, args.orientation].filter(Boolean).join(' '));
  },

  async birt_rename_binding(args, { target, change, checkName }) {
    await target(args.id);
    change('name', args.name, args.newName);
    // The name is written inside expressions
    checkName('newName', args.newName);
  },

  async birt_save_style(args, { out, target, change, check }) {
    const el = args.id != null ? await target(args.id) : null;
    if (args.name !== undefined) change('name', out.target?.name ?? '', args.name);
    for (const [key, value] of Object.entries(args.properties || {})) {
      change(key, el ? propertyOf(el, key)?.value : '', value);
      check(key, 'string', value);
    }
    if (args.stripes || args.removeStripes) change('stripes', '', args.removeStripes ? '' : args.stripes);
  },

  birt_import_css(args, { change, check }) {
    change('CSS', '', args.names?.length ? args.names.join(', ') : args.css);
    for (const [, , file] of args.css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) check('backgroundImage', 'uri', file);
  },

  birt_move_element: (args, about) => describeCopy('move', args, about),
  birt_duplicate_element: (args, about) => describeCopy('duplicate', args, about),

  async birt_table_op(args, { target, change, reason }) {
    const el = await target(args.id);
    change(args.op, '', [args.slotName, args.direction, args.rowIndex, args.colIndex].filter((v) => v != null).join(' '));
    if (args.op === 'deleteRow' || args.op === 'deleteColumn') {
      reason({ kind: 'delete', text: `${args.op} · ${el.type} #${el.id}${args.colIndex != null ? ` [${args.colIndex}]` : ''}` });
    }
  },

  async birt_bind_column(args, { target, change, check, checkName, reason }) {
    await target(args.id);
    change(args.bindingName || args.columnName, '', args.expression || [args.aggregateFunction, args.columnName].filter(Boolean).join(' '));
    for (const key of ['expression', 'filterExpr']) check(key, 'expression', args[key]);
    if (args.expression && matchesActiveHtml(String(args.expression))) reason({ kind: 'script', text: String(args.expression), source: 'expression' });
    // These names are written inside an expression
    for (const key of ['columnName', 'bindingName', 'aggregateOn', 'aggregateFunction', 'dataSetName']) checkName(key, args[key]);
  },

  async birt_manage_table_group(args, { target, change, check, reason }) {
    const el = await target(args.id);
    if (args.action === 'remove') reason({ kind: 'delete', text: `TableGroup #${args.groupId ?? '?'} · ${el.type} #${el.id}` });
    for (const [key, value] of Object.entries(args)) if (!['id', 'action', 'groupId'].includes(key)) change(key, '', value);
    check('keyExpr', 'expression', args.keyExpr);
  },

  async birt_create_data_set(args, { report, change, checkFile, reason }) {
    change('DataSet', '', args.name);
    if (args.queryText !== undefined) change('queryText', '', args.queryText);
    const source = (report.dataSources || []).find((s) => s.name === args.dataSource);
    const files = FILE_DATA_SET.test(source?.extensionId || '') && !args.extensionId;
    if (args.kind === 'oda') {
      if (!files && args.queryText && !isReadQuery(args.queryText)) {
        reason({ kind: 'sql', text: args.queryText, source: connectionOf(report, args.dataSource) });
      }
      await checkFile(args.queryText, args.dataSource);
      if (computedQuery(report.xml)) reason({ kind: 'sql', text: '', source: args.name || '', computed: true });
      for (const s of scriptsIn(report.xml)) if (RISKY_SCRIPT.test(s.code)) reason({ kind: 'run-script', text: s.code, source: s.name });
    }
    for (const key of ['openScript', 'fetchScript']) if (args[key]) reason({ kind: 'script', text: args[key], source: key });
  },

  birt_create_parameter(args, { change }) {
    for (const [key, value] of Object.entries(args)) change(key === 'name' ? 'Parameter' : key, '', listText(value));
  },

  async birt_change_parameter(args, { target, change, reason }) {
    const el = await target(args.id);
    for (const [key, value] of Object.entries(args)) if (key !== 'id') change(key, key === 'list' || key === 'choices' ? '' : propertyOf(el, PARAMETER_PROPERTY[key] ?? key)?.value ?? '', listText(value));
    if (args.removeList === true) reason({ kind: 'delete', text: `list · ${el.type} #${el.id}` });
  },

  async birt_connect_query(args, { report, target, change, reason }) {
    const el = await target(args.id);
    const ds = (report.dataSets || []).find((d) => d.id === args.id);
    reason(...queryReasons(report, ds ? [ds] : []));
    for (const one of Array.isArray(args.inputs) ? args.inputs : []) change(`? ${one?.position}`, '', one?.parameter ?? one?.column);
    for (const one of Array.isArray(args.among) ? args.among : []) change(String(one?.column), '', one?.parameter);
    if (Array.isArray(args.among)) {
      // An entry left out is removed
      const kept = args.among.map((one) => JSON.stringify([one?.column, one?.parameter]));
      for (const f of propertyOf(el, 'filter')?.value || []) {
        const column = /^\s*(?:row|dataSetRow)\[\s*(["'])(.*)\1\s*\]\s*$/.exec(f?.expr ?? '')?.[2];
        const parameter = /^\s*params\[\s*(["'])(.*)\1\s*\](?:\.value)?\s*$/.exec(String(f?.value1 ?? ''))?.[2];
        if (f?.operator === 'in' && column && parameter && !kept.includes(JSON.stringify([column, parameter]))) {
          reason({ kind: 'delete', text: `filter ${column} : ${parameter} · ${el.type} #${el.id}` });
        }
      }
    }
  },

  async birt_manage_dataset_rule(args, { target, change, check, checkName, reason }) {
    const el = await target(args.id);
    const kept = propertyOf(el, args.rule === 'filter' ? 'filter' : 'computedColumns')?.value;
    const entry = Array.isArray(kept) ? kept[args.index ?? -1] : undefined;
    if (args.op === 'remove') {
      reason({ kind: 'delete', text: `${args.rule} [${args.index}] · ${el.type} #${el.id}\n${show('', entry)}` });
      return;
    }
    const stored = { filterExpression: 'filterExpr' };
    for (const [key, value] of Object.entries(args)) if (!['id', 'rule', 'op', 'index'].includes(key)) change(key, args.op === 'update' ? entry?.[stored[key] ?? key] : '', value);
    for (const key of ['expression', 'filterExpression', 'expr', 'value1', 'value2']) check(key, 'expression', args[key]);
    // The new name is written inside the expressions that read the column
    if (args.op === 'update') checkName('name', args.name);
  },

  birt_manage_page_variable(args, { report, out, change, check, checkName, reason }) {
    const known = (report.pageVariables || []).find((v) => v.name === (args.oldName ?? args.name));
    out.target = { id: report.id, type: 'Variable', name: known?.name ?? args.name ?? '' };
    if (args.op === 'remove') {
      reason({ kind: 'delete', text: `Variable · ${out.target.name}` });
      return;
    }
    for (const key of ['name', 'type', 'value']) if (args[key] !== undefined) change(key, args.op === 'update' ? known?.[key] : '', args[key]);
    check('value', 'expression', args.value);
    if (args.value !== undefined && matchesActiveHtml(String(args.value))) reason({ kind: 'script', text: String(args.value), source: 'value' });
    if (args.op === 'update') checkName('name', args.name);
  },

  birt_create_data_source(args, { check, reason }) {
    const address = args.odaURL || args.homeFolder || args.xmlFile || '';
    reason({
      kind: 'connection',
      text: [args.name, args.kind, args.odaDriverClass, maskSecrets(address), args.odaUser, args.odaPassword ? '***' : ''].filter(Boolean).join('\n'),
      source: args.name,
    });
    for (const key of ['homeFolder', 'xmlFile']) check(key, 'uri', args[key]);
  },

  birt_clean_axelor_logins(args, { report, change, reason }) {
    for (const { place } of report.axelorLogins ?? []) change(place, '***', '');
    reason({ kind: 'connection', text: (report.axelorLogins ?? []).map((x) => x.place).join(', '), source: report.fileName ?? '' });
  },

  birt_undo(args, { report, change }) {
    change('undo', '', report.undoLabel || '');
  },
};

/**
 * What the action would do: { target, changes: [{ field, before, after }], reasons }. `reasons` is what always needs an
 * agreement. `ctx`: { report, element(id), workspace }.
 */
export async function describeAction(name, args, ctx) {
  const { report } = ctx;
  const place = { reportPath: report.path, workspace: ctx.workspace };
  const out = { target: null, changes: [], reasons: [] };
  if (!Object.hasOwn(DESCRIBERS, name)) throw new Error(`${name} has no permission class`);
  const element = (id) => ctx.element(id);
  const reason = (...reasons) => out.reasons.push(...reasons);
  await DESCRIBERS[name](args, {
    report,
    out,
    element,
    reason,
    async target(id) {
      const el = await element(id);
      out.target = describe(el);
      return el;
    },
    change: (field, before, after) => out.changes.push({ field, before: show(field, before), after: show(field, after) }),
    check: (field, type, value) => reason(...fieldReasons(field, type, value, place)),
    checkFile: async (query, sourceName) => reason(...(await queryFileReasons(query, (report.dataSources || []).find((s) => s.name === sourceName), { element, place }))),
    /** A name written inside an expression must not end it */
    checkName(field, text) {
      if (/["'\\\]\n;]/.test(text || '')) reason({ kind: 'script', text, source: field });
    },
  });
  return out;
}
