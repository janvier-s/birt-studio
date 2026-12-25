// Pure helpers for the preview panel.
type Param = { name?: string | null; defaultValue?: string | null; concealed?: boolean };

/** Hidden while typed, and never kept */
export const isSecret = (p: Param) => p.concealed || /password|passwd|pwd|mot.?de.?passe/i.test(p.name || '');

const VALUES_KEY = 'birt-studio-param-values';
const MAX_REPORTS = 50;
type Kept = [path: string, values: Record<string, string>][];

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
export function keptParams(path: string | undefined, params: Param[]): Record<string, string> {
  const values = readKept().find(([p]) => p === path)?.[1] || {};
  return Object.fromEntries(params.flatMap((p) => (p.name && !isSecret(p) && typeof values[p.name] === 'string' ? [[p.name, values[p.name]]] : [])));
}

/** Keeps what differs from the report's own values. Passwords are left out. */
export function keepParams(path: string, params: Param[], values: Record<string, string>) {
  const typed = params.flatMap((p) => (p.name && !isSecret(p) && (values[p.name] ?? '') !== (p.defaultValue ?? '') ? [[p.name, values[p.name] ?? '']] : []));
  const others = readKept().filter(([p]) => p !== path);
  localStorage.setItem(VALUES_KEY, JSON.stringify((typed.length ? [[path, Object.fromEntries(typed)], ...others] : others).slice(0, MAX_REPORTS)));
}

/** Values sent to the report: typed ones are kept while editing, never carried to another report. */
export function startingParams(params: Param[], typed: Record<string, string>, sameReport: boolean) {
  const defaults: Record<string, string> = {};
  for (const p of params) {
    if (p.name && p.defaultValue) defaults[p.name] = p.defaultValue;
  }
  return sameReport ? { ...defaults, ...typed } : defaults;
}

/** Name of the required parameter BIRT is waiting for, if that is why the render failed. */
export function missingParameter(error: string): string | null {
  return error.match(/Required parameter (\S+) is not set/)?.[1] || null;
}
