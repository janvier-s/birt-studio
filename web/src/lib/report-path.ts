export const REPORT_EXT_RE = /\.(rptdesign|rpttemplate|rptlibrary)$/i;

/** The file name typed in "save as", with the extension the user should not have to know */
export function withReportExtension(typed: string): string {
  const path = typed.trim();
  return !path || path.endsWith('/') || REPORT_EXT_RE.test(path) ? path : `${path.replace(/\.+$/, '')}.rptdesign`;
}

/** "Save as" asks for a name and a folder. A whole path typed or pasted as the name wins over the folder. */
export function saveAsPathOf(folder: string, name: string): string {
  const file = withReportExtension(name);
  if (!file || file.endsWith('/')) return '';
  if (/^(\/|~|[a-z]:[\\/])/i.test(file)) return file;
  const dir = folder.trim();
  if (!dir) return '';
  return /[\\/]$/.test(dir) ? dir + file : `${dir}${dir.includes('\\') && !dir.includes('/') ? '\\' : '/'}${file}`;
}
