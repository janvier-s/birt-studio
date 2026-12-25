import { useEffect, useState } from 'react';
import { api } from '../api';
import { setPrintable } from './font-names';

let request: Promise<string[]> | null = null;

/** The fonts the PDF can print, or null while they are being read. */
export function useFonts(): string[] | null {
  const [families, setFamilies] = useState<string[] | null>(null);
  useEffect(() => {
    let current = true;
    request ??= api.fonts().then((res) => {
      setPrintable(res.families);
      return res.families;
    });
    request.then(
      (list) => current && setFamilies(list),
      // Asked again the next time
      () => (request = null),
    );
    return () => {
      current = false;
    };
  }, []);
  return families;
}
