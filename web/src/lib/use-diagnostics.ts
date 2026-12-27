// The check before delivery: asked for once, then kept up to date while the report changes.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Diagnostics } from '../types';

const RECHECK_MS = 500;

export interface DiagnosticsState {
  /** Null until the first check of this report */
  result: Diagnostics | null;
  busy: boolean;
  error: string | null;
  run: () => Promise<void>;
}

const NOTHING = { path: '', result: null, busy: false, error: null } as { path: string; result: Diagnostics | null; busy: boolean; error: string | null };

export function useDiagnostics(path: string | undefined, xml: string | undefined, axelor: boolean): DiagnosticsState {
  const [state, setState] = useState(NOTHING);
  // Only the last answer counts: the report may have changed since the others were asked for
  const asked = useRef(0);
  const run = useCallback(async () => {
    if (!path) return;
    const mine = ++asked.current;
    setState((old) => ({ path, result: old.path === path ? old.result : null, busy: true, error: null }));
    try {
      const result = await api.getDiagnostics(axelor);
      if (mine === asked.current) setState({ path, result, busy: false, error: null });
    } catch (e) {
      if (mine === asked.current) setState((old) => ({ ...old, busy: false, error: (e as Error).message }));
    }
  }, [path, axelor]);

  // Invalidate immediately, including during the debounce before the next check.
  useEffect(() => () => { asked.current++; }, [xml, run]);

  const checked = state.path !== '' && state.path === path;
  useEffect(() => {
    if (!checked) return;
    const timer = window.setTimeout(() => void run(), RECHECK_MS);
    return () => clearTimeout(timer);
    // A change of the report or of the Axelor mode, not the check itself
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xml, run]);

  return { result: checked ? state.result : null, busy: checked && state.busy, error: checked ? state.error : null, run };
}
