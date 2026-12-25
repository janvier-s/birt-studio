// What the bridge obeys: the AI permissions and the instructions. Shared by the chat and the settings window.
import { useSyncExternalStore } from 'react';
import { api } from '../api';
import type { AiSettings } from '../types';

// Until the bridge has answered: the least
let current: AiSettings = { reportLevel: 'read', externalLevel: 'read', appMode: false, instructions: '' };
let asked = false;
const listeners = new Set<() => void>();

function set(next: AiSettings) {
  current = next;
  listeners.forEach((listener) => listener());
}

/** Fails with the message of the bridge. */
export async function saveAiSettings(change: Partial<Omit<AiSettings, 'problem'>>) {
  set(await api.saveAiSettings(change));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!asked) {
    asked = true;
    api.aiSettings().then(set).catch(() => { asked = false; });
  }
  return () => void listeners.delete(listener);
}

export const useAiSettings = () => useSyncExternalStore(subscribe, () => current);
