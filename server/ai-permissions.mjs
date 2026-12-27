// What each BIRT tool may do, and what always needs the user's agreement. No side effect here: the bridge decides
// with it (ai-gate.mjs). When something is not recognised, it asks.
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';

// A tool without a class is refused
export const TOOL_CLASSES = {
  birt_search_docs: 'read',
  birt_get_state: 'read',
  birt_get_element: 'read',
  birt_get_expression_context: 'read',
  birt_check_expression: 'read',
  birt_check_report: 'read',
  // They run the queries of the report
  birt_preview_data: 'run',
  birt_render_preview: 'run',
  birt_rename_element: 'change',
  birt_batch_rename: 'change',
  birt_rename_binding: 'change',
  birt_save_style: 'change',
  birt_import_css: 'change',
  birt_set_property: 'change',
  birt_mutate_structure: 'change',
  birt_add_element: 'change',
  birt_add_master_page: 'change',
  birt_move_element: 'change',
  birt_duplicate_element: 'change',
  birt_table_op: 'change',
  birt_create_data_set: 'change',
  birt_create_parameter: 'change',
  birt_change_parameter: 'change',
  birt_connect_query: 'change',
  birt_manage_dataset_rule: 'change',
  birt_manage_page_variable: 'change',
  birt_bind_column: 'change',
  birt_manage_table_group: 'change',
  birt_undo: 'change',
  birt_clean_axelor_logins: 'change',
  birt_create_data_source: 'always',
  birt_delete_element: 'always',
  birt_save: 'always',
};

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
// Known functions that write, or that read files or other servers
const WRITE_CALLS =
  /\b(nextval|setval|lo_\w+|dblink\w*|pg_(?:read|write|ls|terminate|cancel|reload|rotate|advisory|switch|create|drop|file|stat_file)\w*|query_to_xml\w*|load_file|load_extension|sys_\w+|xp_\w+|sp_\w+|csvwrite|file_write|file_read|link_schema|set_config|utl_\w+|dbms_\w+|sleep|pg_sleep|benchmark)\s*\(/i;

/** True only for one plain SELECT, or WITH ... SELECT. Doubt means false: a question costs little. */
export function isReadQuery(sql) {
  if (typeof sql !== 'string') return false;
  // MySQL runs what is inside /*! ... */
  if (/\/\*[!+M]/i.test(sql) || sql.includes('\0')) return false;
  // The words are looked for in the whole text, comments and quotes included: no way to hide one there
  if (WRITE_WORDS.test(sql) || WRITE_CALLS.test(sql)) return false;
  const bare = sql.replace(/^(\s+|--[^\n]*(\n|$)|\/\*[\s\S]*?\*\/)+/, '');
  if (!/^(SELECT|WITH)\b/i.test(bare)) return false;
  return !bare.replace(/;\s*$/, '').includes(';');
}

// Drivers that only read files
const FILE_DATA_SET = /oda\.(flatfile|xml|excel)/i;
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

/** A Text can hold code in <VALUE-OF>, and HTML that loads files. */
function isPlainText(text) {
  if (ACTIVE_HTML.test(text)) return false;
  let codes = 0;
  const rest = text.replace(/<(viewtime-)?value-of\b[^>]*>([\s\S]*?)<\/\1?value-of\s*>/gi, (_, _v, code) => {
    codes += isSimpleExpression(plainXml(code)) ? 0 : 1;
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

export function maskSecrets(text) {
  return String(text)
    .replace(/((?:password|passwd|pwd|secret|token|key)\s*=\s*)[^;&?\s]+/gi, '$1***')
    .replace(/(\/\/[^/@:\s]+:)[^@/\s]+@/g, '$1***@')
    .replace(/(jdbc:oracle:\w+:[^/@\s]+\/)[^@\s]+@/gi, '$1***@');
}

const SECRET_FIELD = /password|passwd|secret|token/i;

/** The agent never receives a password stored in the report. */
export function hideSecrets(value, name = '') {
  if (Array.isArray(value)) return value.map((v) => hideSecrets(v, name));
  if (value && typeof value === 'object') {
    const secret = SECRET_FIELD.test(value.name || '');
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, (secret && /^(value|localValue|defaultValue)$/.test(k)) || SECRET_FIELD.test(k) ? (v ? '***' : v) : hideSecrets(v, k)]),
    );
  }
  return typeof value === 'string' && /jdbc:|:\/\//i.test(value) ? maskSecrets(value) : value;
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

/**
 * What the action would do: { target, changes: [{ field, before, after }], reasons }. `reasons` is what always needs an
 * agreement. `ctx`: { report, element(id), workspace }.
 */
export async function describeAction(name, args, ctx) {
  const { report } = ctx;
  const place = { reportPath: report.path, workspace: ctx.workspace };
  const out = { target: null, changes: [], reasons: [] };
  const target = async (id) => {
    const el = await ctx.element(id);
    out.target = describe(el);
    return el;
  };
  const check = (field, type, value) => out.reasons.push(...fieldReasons(field, type, value, place));
  const change = (field, before, after) => out.changes.push({ field, before: show(field, before), after: show(field, after) });

  switch (name) {
    case 'birt_preview_data': {
      const d = (report.dataSets || []).find((x) => x.id === args.id);
      if (!d) throw new Error(`Element #${args.id} is not a data set`);
      out.target = describe(d);
      if (args.mode !== 'mock') {
        // A joint data set runs others
        const all = d.type === 'JointDataSet' || d.type === 'DerivedDataSet' ? report.dataSets : [d];
        out.reasons.push(...queryReasons(report, all));
      }
      return out;
    }
    case 'birt_render_preview':
      out.reasons.push(...queryReasons(report, report.dataSets || []));
      return out;

    case 'birt_save':
      out.reasons.push({ kind: 'save', text: report.path, ...(args.force ? { force: true } : {}) });
      return out;

    case 'birt_delete_element': {
      const el = await target(args.id);
      out.reasons.push({ kind: 'delete', text: `${el.type} #${el.id}${out.target.name ? ` · ${out.target.name}` : ''}` });
      return out;
    }

    case 'birt_rename_element': {
      await target(args.id);
      change('name', out.target.name, args.name);
      return out;
    }
    case 'birt_batch_rename':
      for (const item of args.items) {
        const el = await ctx.element(item.id);
        change(`${el.type} #${item.id}`, describe(el).name, item.name);
      }
      return out;

    case 'birt_set_property': {
      const el = await target(args.id);
      const prop = propertyOf(el, args.name);
      const empty = args.clear || args.value === undefined || args.value === null || args.value === '' || (Array.isArray(args.value) && !args.value.length);
      change(args.name, prop?.value, empty ? '' : args.value);
      if (/DataSource$/.test(el.type)) {
        out.reasons.push({ kind: 'connection', text: `${args.name} = ${show(args.name, args.value)}`, source: out.target.name });
      } else if (!prop) {
        out.reasons.push({ kind: 'unknown', text: `${args.name} = ${show(args.name, args.value)}`, source: args.name });
      } else if (empty) {
        const held = Array.isArray(prop.value) ? prop.value.length : 0;
        if (held) out.reasons.push({ kind: 'delete', text: `${args.name} (${held}) · ${el.type} #${el.id}` });
      } else if (/DataSet$/.test(el.type) && args.name === 'queryText') {
        if (!isReadQuery(args.value)) out.reasons.push({ kind: 'sql', text: String(args.value), source: `${el.name} · ${connectionOf(report, propertyOf(el, 'dataSource')?.value)}` });
      } else {
        check(args.name, prop.type, args.value);
      }
      return out;
    }

    case 'birt_mutate_structure': {
      const el = await target(args.id);
      const prop = propertyOf(el, args.name);
      const entry = Array.isArray(prop?.value) ? prop.value[args.index ?? -1] : undefined;
      if (args.action === 'remove') {
        out.reasons.push({ kind: 'delete', text: `${args.name} [${args.index}] · ${el.type} #${el.id}\n${show('', entry)}` });
        return out;
      }
      for (const [key, value] of Object.entries(args.item || {})) {
        change(`${args.name}.${key}`, args.action === 'update' ? entry?.[key] : '', value);
        const member = (prop?.structMembers || []).find((m) => m.name === key.split('.')[0]);
        if (!LISTS.has(args.name) || !member) out.reasons.push({ kind: 'unknown', text: `${args.name}.${key} = ${show(key, value)}`, source: args.name });
        else check(key, key.includes('.') ? 'expression' : member.type, value);
      }
      return out;
    }

    case 'birt_add_element':
      if (args.parentId != null) await target(args.parentId);
      change(args.type, '', args.text ?? '');
      if (args.text && args.type === 'Text' && !isPlainText(args.text)) out.reasons.push({ kind: 'script', text: args.text, source: 'Text' });
      if (args.text && args.type === 'TextData') check('valueExpr', 'expression', args.text);
      return out;

    case 'birt_add_master_page':
      if (args.from != null) await target(args.from);
      change('MasterPage', '', [args.name, args.orientation].filter(Boolean).join(' '));
      return out;

    case 'birt_rename_binding':
      await target(args.id);
      change('name', args.name, args.newName);
      // The name is written inside expressions
      if (/["'\\\]\n;]/.test(args.newName)) out.reasons.push({ kind: 'script', text: args.newName, source: 'newName' });
      return out;

    case 'birt_save_style': {
      const el = args.id != null ? await target(args.id) : null;
      if (args.name !== undefined) change('name', out.target?.name ?? '', args.name);
      for (const [key, value] of Object.entries(args.properties || {})) {
        change(key, el ? propertyOf(el, key)?.value : '', value);
        check(key, 'string', value);
      }
      if (args.stripes || args.removeStripes) change('stripes', '', args.removeStripes ? '' : args.stripes);
      return out;
    }

    case 'birt_import_css':
      change('CSS', '', args.names?.length ? args.names.join(', ') : args.css);
      for (const [, , file] of args.css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) check('backgroundImage', 'uri', file);
      return out;

    case 'birt_move_element':
    case 'birt_duplicate_element': {
      await target(args.id);
      const to = args.targetParentId != null ? describe(await ctx.element(args.targetParentId)) : null;
      change(name === 'birt_move_element' ? 'move' : 'duplicate', '', to ? `${to.type} #${to.id}${args.position != null ? ` [${args.position}]` : ''}` : '');
      return out;
    }

    case 'birt_table_op': {
      const el = await target(args.id);
      change(args.op, '', [args.slotName, args.direction, args.rowIndex, args.colIndex].filter((v) => v != null).join(' '));
      if (args.op === 'deleteRow' || args.op === 'deleteColumn') {
        out.reasons.push({ kind: 'delete', text: `${args.op} · ${el.type} #${el.id}${args.colIndex != null ? ` [${args.colIndex}]` : ''}` });
      }
      return out;
    }

    case 'birt_bind_column': {
      await target(args.id);
      change(args.bindingName || args.columnName, '', args.expression || [args.aggregateFunction, args.columnName].filter(Boolean).join(' '));
      for (const key of ['expression', 'filterExpr']) check(key, 'expression', args[key]);
      for (const key of ['columnName', 'bindingName', 'aggregateOn', 'aggregateFunction', 'dataSetName']) {
        // These names are written inside an expression
        if (/["'\\\]\n;]/.test(args[key] || '')) out.reasons.push({ kind: 'script', text: args[key], source: key });
      }
      return out;
    }

    case 'birt_manage_table_group': {
      const el = await target(args.id);
      if (args.action === 'remove') out.reasons.push({ kind: 'delete', text: `TableGroup #${args.groupId ?? '?'} · ${el.type} #${el.id}` });
      for (const [key, value] of Object.entries(args)) if (!['id', 'action', 'groupId'].includes(key)) change(key, '', value);
      check('keyExpr', 'expression', args.keyExpr);
      return out;
    }

    case 'birt_create_data_set': {
      change('DataSet', '', args.name);
      if (args.queryText !== undefined) change('queryText', '', args.queryText);
      const source = (report.dataSources || []).find((s) => s.name === args.dataSource);
      const files = FILE_DATA_SET.test(source?.extensionId || '') && !args.extensionId;
      if (args.kind === 'oda' && args.queryText && !files && !isReadQuery(args.queryText)) {
        out.reasons.push({ kind: 'sql', text: args.queryText, source: connectionOf(report, args.dataSource) });
      }
      for (const key of ['openScript', 'fetchScript']) if (args[key]) out.reasons.push({ kind: 'script', text: args[key], source: key });
      return out;
    }

    case 'birt_create_parameter': {
      for (const [key, value] of Object.entries(args)) change(key === 'name' ? 'Parameter' : key, '', listText(value));
      return out;
    }

    case 'birt_change_parameter': {
      const el = await target(args.id);
      for (const [key, value] of Object.entries(args)) if (key !== 'id') change(key, key === 'list' || key === 'choices' ? '' : propertyOf(el, PARAMETER_PROPERTY[key] ?? key)?.value ?? '', listText(value));
      if (args.removeList === true) out.reasons.push({ kind: 'delete', text: `list · ${el.type} #${el.id}` });
      return out;
    }

    case 'birt_connect_query': {
      const el = await target(args.id);
      for (const one of Array.isArray(args.inputs) ? args.inputs : []) change(`? ${one?.position}`, '', one?.parameter ?? one?.column);
      for (const one of Array.isArray(args.among) ? args.among : []) change(String(one?.column), '', one?.parameter);
      if (Array.isArray(args.among)) {
        // An entry left out is removed
        const kept = args.among.map((one) => JSON.stringify([one?.column, one?.parameter]));
        for (const f of propertyOf(el, 'filter')?.value || []) {
          const column = /^\s*(?:row|dataSetRow)\[\s*(["'])(.*)\1\s*\]\s*$/.exec(f?.expr ?? '')?.[2];
          const parameter = /^\s*params\[\s*(["'])(.*)\1\s*\](?:\.value)?\s*$/.exec(String(f?.value1 ?? ''))?.[2];
          if (f?.operator === 'in' && column && parameter && !kept.includes(JSON.stringify([column, parameter]))) {
            out.reasons.push({ kind: 'delete', text: `filter ${column} : ${parameter} · ${el.type} #${el.id}` });
          }
        }
      }
      return out;
    }

    case 'birt_manage_dataset_rule': {
      const el = await target(args.id);
      const kept = propertyOf(el, args.rule === 'filter' ? 'filter' : 'computedColumns')?.value;
      const entry = Array.isArray(kept) ? kept[args.index ?? -1] : undefined;
      if (args.op === 'remove') {
        out.reasons.push({ kind: 'delete', text: `${args.rule} [${args.index}] · ${el.type} #${el.id}\n${show('', entry)}` });
        return out;
      }
      const stored = { filterExpression: 'filterExpr' };
      for (const [key, value] of Object.entries(args)) if (!['id', 'rule', 'op', 'index'].includes(key)) change(key, args.op === 'update' ? entry?.[stored[key] ?? key] : '', value);
      for (const key of ['expression', 'filterExpression', 'expr', 'value1', 'value2']) check(key, 'expression', args[key]);
      // The new name is written inside the expressions that read the column
      if (args.op === 'update' && /["'\\\]\n;]/.test(args.name || '')) out.reasons.push({ kind: 'script', text: args.name, source: 'name' });
      return out;
    }

    case 'birt_manage_page_variable': {
      const known = (report.pageVariables || []).find((v) => v.name === (args.oldName ?? args.name));
      out.target = { id: report.id, type: 'Variable', name: known?.name ?? args.name ?? '' };
      if (args.op === 'remove') {
        out.reasons.push({ kind: 'delete', text: `Variable · ${out.target.name}` });
        return out;
      }
      for (const key of ['name', 'type', 'value']) if (args[key] !== undefined) change(key, args.op === 'update' ? known?.[key] : '', args[key]);
      check('value', 'expression', args.value);
      if (args.op === 'update' && /["'\\\]\n;]/.test(args.name || '')) out.reasons.push({ kind: 'script', text: args.name, source: 'name' });
      return out;
    }

    case 'birt_create_data_source': {
      const address = args.odaURL || args.homeFolder || args.xmlFile || '';
      out.reasons.push({
        kind: 'connection',
        text: [args.name, args.kind, args.odaDriverClass, maskSecrets(address), args.odaUser, args.odaPassword ? '***' : ''].filter(Boolean).join('\n'),
        source: args.name,
      });
      for (const key of ['homeFolder', 'xmlFile']) check(key, 'uri', args[key]);
      return out;
    }

    case 'birt_clean_axelor_logins':
      for (const { place } of report.axelorLogins ?? []) change(place, '***', '');
      out.reasons.push({ kind: 'connection', text: (report.axelorLogins ?? []).map((x) => x.place).join(', '), source: report.fileName ?? '' });
      return out;

    case 'birt_undo':
      change('undo', '', report.undoLabel || '');
      return out;

    default:
      throw new Error(`${name} has no permission class`);
  }
}
