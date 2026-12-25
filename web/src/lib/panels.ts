export type PanelKey = 'code' | 'visual' | 'preview' | 'ai';

export const PANEL_KEYS: PanelKey[] = ['code', 'visual', 'preview', 'ai'];

/** A narrow window shows this many panels at most */
export const NARROW_PANELS = 2;

/**
 * The panels the user opened, the oldest first, and those a narrow window has put aside.
 * They stay in the choice, so a wide window shows them again.
 */
export interface Panels {
  open: PanelKey[];
  aside: PanelKey[];
}

export const shownPanels = ({ open, aside }: Panels, narrow: boolean): PanelKey[] => (narrow ? open.filter((key) => !aside.includes(key)) : open);

/** Puts the oldest panels aside until the window has room */
export function fitPanels(panels: Panels, narrow: boolean): Panels {
  if (!narrow) return { open: panels.open, aside: [] };
  const extra = shownPanels(panels, true).slice(0, -NARROW_PANELS);
  return extra.length ? { open: panels.open, aside: [...panels.aside, ...extra] } : panels;
}

/** Opens or closes a panel. The last one shown stays. */
export function togglePanel(panels: Panels, key: PanelKey, narrow: boolean): Panels {
  const shown = shownPanels(panels, narrow);
  const rest = { open: panels.open.filter((k) => k !== key), aside: panels.aside.filter((k) => k !== key) };
  if (shown.includes(key)) return shown.length === 1 ? panels : rest;
  return fitPanels({ open: [...rest.open, key], aside: rest.aside }, narrow);
}

/** From the browser: an object of true and false, whose keys are in the order of opening */
export function readPanels(raw: string | null): PanelKey[] {
  try {
    const saved = JSON.parse(raw ?? 'null');
    const open = Object.keys(saved ?? {}).filter((key): key is PanelKey => PANEL_KEYS.includes(key as PanelKey) && Boolean(saved[key]));
    if (open.length) return open;
  } catch {
    // Not ours: the usual panels
  }
  return ['code', 'visual'];
}

export const writePanels = (open: PanelKey[]) =>
  JSON.stringify(Object.fromEntries([...open, ...PANEL_KEYS.filter((key) => !open.includes(key))].map((key) => [key, open.includes(key)])));
