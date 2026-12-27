import { useEffect, useRef, useState } from 'react';

/** A command and periodic reads share one status. Ignore reads that arrive out of order. */
export function usePolledStatus<T>() {
  const [state, setState] = useState<T | null>(null);
  const [failed, setFailed] = useState('');
  const issued = useRef(0);
  const settled = useRef(0);
  useEffect(() => () => { settled.current = issued.current; }, []);

  async function show(answer: Promise<T>) {
    const mine = ++issued.current;
    try {
      const next = await answer;
      if (mine <= settled.current) return;
      settled.current = mine;
      setState(next);
      setFailed('');
    } catch (e) {
      if (mine <= settled.current) return;
      settled.current = mine;
      setFailed((e as Error).message);
    }
  }

  return { state, failed, setFailed, show };
}
