// The settings in a file, to have the same ones on another computer.
import { SETTINGS, isDefault, setSetting, getSetting, type SettingName } from './settings.ts';

const KIND = 'birt-studio-settings';
/** Folders of this computer mean nothing on another one, and the browser asks again for its messages */
const LOCAL: readonly SettingName[] = ['folders', 'notifyDone'];

const names = () => (Object.keys(SETTINGS) as SettingName[]).filter((name) => !LOCAL.includes(name));

/** Only what was changed: the rest follows the defaults of the other computer */
export function settingsToText(): string {
  const settings: Record<string, string> = {};
  for (const name of names()) {
    if (!isDefault(name)) settings[name] = (SETTINGS[name].format as (value: unknown) => string)(getSetting(name));
  }
  return JSON.stringify({ kind: KIND, version: 1, settings }, null, 2);
}

/** Null when it is another file. The settings that it does not name are left as they are. */
export function settingsFromText(text: string): { loaded: number; skipped: number } | null {
  let file: { kind?: unknown; settings?: unknown };
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (file?.kind !== KIND || !file.settings || typeof file.settings !== 'object') return null;
  const known = new Set<string>(names());
  let loaded = 0;
  let skipped = 0;
  for (const [name, raw] of Object.entries(file.settings)) {
    const value = known.has(name) && typeof raw === 'string' ? SETTINGS[name as SettingName].parse(raw) : undefined;
    if (value === undefined) {
      skipped++;
      continue;
    }
    setSetting(name as SettingName, value as never);
    loaded++;
  }
  return { loaded, skipped };
}
