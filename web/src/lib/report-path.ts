export const REPORT_EXT_RE = /\.(rptdesign|rpttemplate|rptlibrary)$/i;

/** The file name typed in "save as", with the extension the user should not have to know */
export function withReportExtension(typed: string): string {
  const path = typed.trim();
  return !path || path.endsWith('/') || REPORT_EXT_RE.test(path) ? path : `${path.replace(/\.+$/, '')}.rptdesign`;
}
