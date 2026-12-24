// Pure helpers for the preview panel.
type Param = { name?: string | null; defaultValue?: string | null };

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
