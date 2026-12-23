import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { messageOf } from './api';
import type { Text } from './i18n';
import { getSession } from './session';

// What was loaded last, so that going back to a screen shows something at once.
const MAX_KEPT = 30;
const FRESH_MS = 30_000;
const kept = new Map<string, { data: unknown; at: number }>();

function keep(key: string, data: unknown) {
  kept.delete(key);
  kept.set(key, { data, at: Date.now() });
  if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
}

export const forgetAll = () => kept.clear();
/** The next screen that shows this asks the server again. */
export const forget = (key: string) => { kept.delete(key); };

/**
 * Loads data when the screen is shown, unless it did so a moment ago. "key" tells what the data is.
 * When the key changes, the old data stays until the new arrives, and "isCurrent" is false meanwhile.
 * With "every" it loads again after that many milliseconds, but only while the screen is visible.
 */
export function useLoad<Data>(key: string, load: () => Promise<Data>, every?: (data: Data) => number | null) {
  const [shown, setShown] = useState(() => ({ key, data: kept.get(key)?.data as Data | undefined }));
  const [error, setError] = useState<Text | null>(null);
  const [pulling, setPulling] = useState(false);
  const latest = useRef({ key, load, every });
  latest.current = { key, load, every };
  const count = useRef(0);
  const focusedKey = useRef(key);

  const change = useCallback((next: Data) => {
    keep(key, next);
    // An answer that comes after the key has changed is not for this screen any more.
    if (latest.current.key !== key) return;
    count.current += 1;
    setShown({ key, data: next });
  }, [key]);

  const reload = useCallback(async () => {
    count.current += 1;
    const own = count.current;
    try {
      const next = await latest.current.load();
      if (own !== count.current) return;
      setError(null);
      change(next);
    } catch (problem) {
      if (own === count.current && getSession()) setError(messageOf(problem));
    }
  }, [change]);

  const pull = useCallback(async () => {
    setPulling(true);
    await reload();
    setPulling(false);
  }, [reload]);

  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isShown = true;
    const again = () => {
      const now = kept.get(key)?.data as Data | undefined;
      const pause = now === undefined ? null : latest.current.every?.(now);
      if (isShown && pause) timer = setTimeout(() => void reload().then(again), pause);
    };
    const hasChanged = focusedKey.current !== key;
    focusedKey.current = key;
    if (hasChanged && kept.has(key)) setShown({ key, data: kept.get(key)!.data as Data });
    if (hasChanged || Date.now() - (kept.get(key)?.at ?? 0) > FRESH_MS) void reload().then(again);
    else again();
    return () => {
      isShown = false;
      clearTimeout(timer);
    };
  }, [key, reload]));

  return { data: shown.data, isCurrent: shown.key === key, error, pulling, reload, pull, change };
}
