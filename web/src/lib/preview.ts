// Pure helpers for the preview panel.
import type { ElementNode, ParamValue } from '../types';

type Param = { name?: string | null; defaultValue?: string | null; defaultValues?: string[]; multiple?: boolean; after?: string; group?: { id: number }; concealed?: boolean };
type Values = Record<string, ParamValue>;

/** One answer, whatever is kept */
export const oneAnswer = (value: ParamValue | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';
/** All the answers, whatever is kept */
export const allAnswers = (value: ParamValue | undefined) => (Array.isArray(value) ? value : value ? [value] : []);

const defaultOf = (p: Param): ParamValue => (p.multiple ? (p.defaultValues?.length ? p.defaultValues : '') : p.defaultValue ?? '');

/** The values with a new answer. The lists that depend on it are asked again. */
export function answered(params: Param[], values: Values, name: string, value: ParamValue): Values {
  const next = { ...values, [name]: value.length ? value : '' };
  const at = params.findIndex((p) => p.name === name);
  const chain = params[at]?.group?.id;
  // In a chain each list comes after the one it depends on
  if (chain !== undefined) for (const p of params.slice(at + 1)) if (p.group?.id === chain && p.after && p.name) next[p.name] = '';
  return next;
}

/** Hidden while typed, and never kept */
export const isSecret = (p: Param) => p.concealed || /password|passwd|pwd|mot.?de.?passe/i.test(p.name || '');

const VALUES_KEY = 'birt-studio-param-values';
const MAX_REPORTS = 50;
type Kept = [path: string, values: Values][];

function readKept(): Kept {
  try {
    const kept = JSON.parse(localStorage.getItem(VALUES_KEY) || '[]');
    return Array.isArray(kept) ? kept : [];
  } catch {
    return [];
  }
}

/** Neighbours of the same group together, in the order of the report */
export function byGroup<P extends { group?: { id: number; label: string } }>(params: P[]): { id: number | null; label: string; params: P[] }[] {
  const out: { id: number | null; label: string; params: P[] }[] = [];
  for (const p of params) {
    const id = p.group?.id ?? null;
    if (out.at(-1)?.id === id && out.length) out.at(-1)!.params.push(p);
    else out.push({ id, label: p.group?.label ?? '', params: [p] });
  }
  return out;
}

/** The values typed for a report before the page was reloaded, without those of parameters it no longer has */
export function keptParams(path: string | undefined, params: Param[]): Values {
  const values = readKept().find(([p]) => p === path)?.[1] || {};
  return Object.fromEntries(params.flatMap((p) => (p.name && !isSecret(p) && (typeof values[p.name] === 'string' || Array.isArray(values[p.name])) ? [[p.name, values[p.name]]] : [])));
}

/** Keeps what differs from the report's own values. Passwords are left out. */
export function keepParams(path: string, params: Param[], values: Values) {
  const typed = params.flatMap((p) => (p.name && !isSecret(p) && String(values[p.name] ?? '') !== String(defaultOf(p)) ? [[p.name, values[p.name] ?? '']] : []));
  const others = readKept().filter(([p]) => p !== path);
  localStorage.setItem(VALUES_KEY, JSON.stringify((typed.length ? [[path, Object.fromEntries(typed)], ...others] : others).slice(0, MAX_REPORTS)));
}

/** Values sent to the report: explicit user overrides are kept while editing, never carried to another report. */
export function startingParams(params: Param[], typed: Values, sameReport: boolean): Values {
  const defaults: Values = {};
  const names = new Set<string>();
  for (const p of params) {
    if (!p.name) continue;
    names.add(p.name);
    if (defaultOf(p)) defaults[p.name] = defaultOf(p);
  }
  if (!sameReport) return defaults;
  const kept: Values = {};
  for (const [name, value] of Object.entries(typed)) {
    if (names.has(name)) kept[name] = value;
  }
  return { ...defaults, ...kept };
}

/** The names a script reads without being parameters of the report: Axelor gives them itself, so the preview has to ask */
export function undeclaredParameters(xml: string, declared: Param[], note: string): ElementNode[] {
  const names = new Set([...xml.matchAll(/\bparams\[(?:"|&quot;|')([^"'&\]]+)(?:"|&quot;|')\]/g)].map((m) => m[1]));
  names.delete('__locale');
  for (const p of declared) names.delete(p.name || '');
  return [...names].map((name, i) => ({ id: -1 - i, type: 'ScalarParameter', name, dataType: 'string', promptText: note }) as ElementNode);
}

/** Name of the required parameter BIRT is waiting for, if that is why the render failed. */
export function missingParameter(error: string): string | null {
  return error.match(/Required parameter (\S+) is not set/)?.[1] || null;
}
