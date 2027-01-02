import { useEffect, useRef, useState } from 'react';
import { NARROW } from '../lib/app-zoom';
import { startDrag } from '../lib/drag';
import { fitPanels, NARROW_PANELS, PANEL_KEYS, readPanels, shownPanels, togglePanel as toggled, writePanels, type PanelKey, type Panels } from '../lib/panels';
import { getSetting } from '../lib/settings';
import { trackFeature } from '../lib/usage';

/** Under this window width, the sidebar stays closed until asked for, then lies over the panels */
const isNarrow = () => window.innerWidth < NARROW;
/** A panel is at least this wide, or this share of an equal split in a crowded window: there is always room to drag */
export const PANEL_MIN_PX = 240;
export const PANEL_MIN_SHARE = 0.8;

const DEFAULT_WEIGHTS: Record<PanelKey, number> = {
  code: 0.95,
  visual: 1.55,
  preview: 1.1,
  ai: 0.85,
};

const PANELS_KEY = 'birt-studio-panels-v1';
const SIDEBAR_KEY = 'birt-studio-sidebar-open';

function panelsAtStart(): PanelKey[] {
  const start = getSetting('startLayout');
  return start === 'last' ? readPanels(localStorage.getItem(PANELS_KEY)) : (start.split('+') as PanelKey[]);
}

function getInitialWeights(): Record<PanelKey, number> {
  try {
    const raw = localStorage.getItem('birt-studio-panel-weights');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const saved = Object.entries(parsed).filter(([, w]) => typeof w === 'number' && w > 0 && Number.isFinite(w));
        return { ...DEFAULT_WEIGHTS, ...Object.fromEntries(saved) };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_WEIGHTS;
}

export function usePanelLayout(onCrowded: () => void) {
  const mainRef = useRef<HTMLElement>(null);
  const [sidebarSlot, setSidebarSlot] = useState<HTMLElement | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const start = getSetting('startSidebar');
    return start === 'last' ? localStorage.getItem(SIDEBAR_KEY) !== 'off' : start === 'open';
  });
  useEffect(() => localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? 'on' : 'off'), [sidebarOpen]);
  const [openedWhenNarrow, setOpenedWhenNarrow] = useState(false);
  const [narrowWindow, setNarrowWindow] = useState(isNarrow);
  useEffect(() => {
    // Also sent when the zoom of the app changes
    const update = () => setNarrowWindow(isNarrow());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const sidebarShown = narrowWindow ? openedWhenNarrow : sidebarOpen;
  const showSidebar = (open: boolean) => {
    if (open && !sidebarShown) trackFeature('panel.files');
    (narrowWindow ? setOpenedWhenNarrow : setSidebarOpen)(open);
  };

  const [panels, setPanels] = useState<Panels>(() => fitPanels({ open: panelsAtStart(), aside: [] }, narrowWindow));
  useEffect(() => {
    trackFeature('session.start');
    for (const key of panelsAtStart()) trackFeature(`panel.${key}`);
  }, []);
  useEffect(() => setPanels((prev) => fitPanels(prev, narrowWindow)), [narrowWindow]);
  useEffect(() => localStorage.setItem(PANELS_KEY, writePanels(panels.open)), [panels]);
  const shownKeys = shownPanels(panels, narrowWindow);
  const visible = Object.fromEntries(PANEL_KEYS.map((k) => [k, shownKeys.includes(k)])) as Record<PanelKey, boolean>;
  const [panelWeights, setPanelWeights] = useState<Record<PanelKey, number>>(getInitialWeights);

  function togglePanel(key: PanelKey) {
    if (!visible[key]) trackFeature(`panel.${key}`);
    setPanels((prev) => toggled(prev, key, narrowWindow));
    if (narrowWindow && !visible[key] && shownKeys.length >= NARROW_PANELS) onCrowded();
  }

  function applyPreset(keys: PanelKey[]) {
    setPanels({ open: keys, aside: [] });
  }

  function startPanelResize(leftKey: PanelKey, rightKey: PanelKey, e: React.PointerEvent<HTMLElement>) {
    const main = mainRef.current;
    if (!main) return;
    const active = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);
    // Start from the widths on screen: a minimum width may hold a panel away from its weight
    const widths = Object.fromEntries(
      active.map((k) => [k, main.querySelector(`:scope > [data-panel="${k}"]`)!.getBoundingClientRect().width]),
    );
    const totalPx = active.reduce((acc, k) => acc + widths[k], 0);
    const totalWeight = active.reduce((acc, k) => acc + panelWeights[k], 0);
    const min = Math.min(PANEL_MIN_PX, (main.clientWidth * PANEL_MIN_SHARE) / active.length);
    const pair = widths[leftKey] + widths[rightKey];

    startDrag(e, (dx) => {
      const left = Math.max(min, Math.min(pair - min, widths[leftKey] + dx));
      const px: Record<string, number> = { ...widths, [leftKey]: left, [rightKey]: pair - left };
      setPanelWeights((prev) => {
        const next = { ...prev };
        for (const k of active) next[k] = (px[k] / totalPx) * totalWeight;
        localStorage.setItem('birt-studio-panel-weights', JSON.stringify(next));
        return next;
      });
    });
  }

  return { mainRef, sidebarSlot, setSidebarSlot, narrowWindow, sidebarShown, showSidebar, visible, panelWeights, togglePanel, applyPreset, startPanelResize };
}
