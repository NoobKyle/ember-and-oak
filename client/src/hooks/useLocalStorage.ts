import { useCallback, useState } from 'react';

/** Per-browser preference (e.g. sidebar collapsed). Falls back silently when storage is unavailable. */
export function useLocalStorage<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // storage blocked: keep the in-memory value
      }
    },
    [key],
  );

  return [value, update];
}
