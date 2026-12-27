export function maskSecrets(text) {
  return String(text)
    .replace(/(\bBearer[ \t]+)[^\s"',;]+/gi, '$1***')
    .replace(/((?:password|passwd|pwd|secret|token|key)\s*=\s*)[^;&?\s]+/gi, '$1***')
    .replace(/(\/\/[^/@:\s]+:)[^@/\s]+@/g, '$1***@')
    .replace(/(jdbc:oracle:\w+:[^/@\s]+\/)[^@\s]+@/gi, '$1***@');
}

const SECRET = '(?:password|passwd|pwd|passphrase|secret|token|api[_-]?key|private[_-]?key|access[_-]?key)';

const NAMED = `\\bname="[^"<>]{0,80}${SECRET}[^"<>]{0,80}"`;
const any = (source) => new RegExp(source, 'gi');
// Each part has a longest length: without it, some texts would take minutes and stop the server
const IN_NAMED = any(`(<([\\w-]{1,40})\\s[^<>]{0,300}${NAMED}[^<>]{0,300}>)(?!\\s{0,50}<)[^<]*(</\\2>)`);
const PARAMETER = any(`<scalar-parameter\\s[^<>]{0,300}${NAMED}[\\s\\S]{0,20000}?</scalar-parameter>`);
const IN_TAG = any(`(<([\\w.:-]{0,60}${SECRET}[\\w.:-]{0,60})(?:\\s[^<>]{0,300})?>)(?!\\s{0,50}<)[^<]*(</\\2>)`);
const QUOTED = any(`(${SECRET}[\\w.-]{0,60}["']?\\s{0,20}[:=]\\s{0,20})("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*')`);
const PLAIN = any(`(${SECRET}[\\w.-]{0,60}["']?[ \\t]{0,20}[:=][ \\t]{0,20})(?!["']?\\*\\*\\*)[^\\s;,&}]+`);

/** The passwords and keys of a text, in the usual ways of writing them: XML of a report, JSON, YAML, properties, addresses. */
export function maskText(text) {
  const kept = String(text)
    .replace(/-----BEGIN ([A-Z ]{0,30}PRIVATE KEY)-----[\s\S]*?(-----END \1-----|$)/g, '-----BEGIN $1-----\n***\n-----END $1-----')
    // <property name="odaPassword">x</property>, also "encrypted" ones: base64 is not a secret
    .replace(IN_NAMED, '$1***$3')
    // The default value of a parameter named so
    .replace(PARAMETER, (one) => one.replace(/(<value(?:\s[^<>]{0,300})?>)[^<]*(<\/value>)/gi, '$1***$2').replace(/(<property name="defaultValue"[^<>]{0,300}>)[^<]*(<\/property>)/gi, '$1***$2'))
    // <password>x</password>
    .replace(IN_TAG, '$1***$3')
    // "password": "x", password = 'a b'
    .replace(QUOTED, (_, start, value) => `${start}${value[0]}***${value[0]}`)
    // password: x, db.password=x
    .replace(PLAIN, '$1***');
  return maskSecrets(kept).replace(/\*{4,}/g, '***');
}
