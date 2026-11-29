import { useCallback, useSyncExternalStore } from 'react';

// Suit une requête média dans les deux sens (redimensionnement, rotation). Sans matchMedia : faux.
export function useMediaQuery(query) {
  const subscribe = useCallback(onChange => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const list = window.matchMedia(query);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  const read = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  return useSyncExternalStore(subscribe, read, () => false);
}
