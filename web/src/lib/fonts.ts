import { useSyncExternalStore } from 'react';
import { api } from '../api';
import { setPrintable } from './font-names';
import { showDownloadedFonts } from './font-library';

let request: Promise<void> | null = null;
let families: string[] | null = null;
const listeners = new Set<() => void>();

function read(): Promise<void> {
  const asked = api.fonts().then((res) => {
    // A font was added or removed meanwhile: the later answer counts
    if (request !== asked) return;
    setPrintable(res.families);
    families = res.families;
    listeners.forEach((listener) => listener());
  });
  request = asked;
  // Asked again the next time
  asked.catch(() => request === asked && (request = null));
  return asked;
}

/** After a font was added or removed: every font menu follows */
export const readFontsAgain = () => read();

/** Resolves once the fonts are known, and fails when they cannot be read */
export const fontsRead = () => request ?? read();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!request) {
    read().catch(() => {});
    void api.fontLibrary().then((library) => showDownloadedFonts(library.fonts), () => {});
  }
  return () => void listeners.delete(listener);
}

/** The fonts the PDF can print, or null while they are being read. */
export const useFonts = (): string[] | null => useSyncExternalStore(subscribe, () => families);
