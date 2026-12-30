// The report folders of the settings. The server keeps them, since it is what limits the "Files" list and the search to them.
// This browser has a copy, for what it shows.
import { api } from '../api';
import { getSetting, setSetting } from './settings';

/** The copy changes only once the server has taken the list */
export async function saveReportFolders(folders: readonly string[]): Promise<void> {
  setSetting('folders', (await api.saveReportFolders(folders)).folders);
}

/** At startup. Folders chosen before the server kept them are given to it once: later, its list is the right one. */
export async function loadReportFolders(): Promise<void> {
  let kept = await api.reportFolders();
  const own = getSetting('folders');
  if (!kept.saved && own.length) kept = await api.saveReportFolders(own, true);
  if (kept.saved) setSetting('folders', kept.folders);
}
