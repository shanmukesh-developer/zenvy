import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Owner, 28 Nov 2026: "images are crashing instead of refreshing lively".
 *
 * A photo that failed to load ONCE (a network blip, or the server restarting during a deploy) used to switch to the
 * placeholder for good: the URL never changes, so neither a live refresh nor a refetch brought it back.
 *
 * Now a failed photo retries by itself after RETRY_DELAYS_MS, and every failed photo retries at once when the app
 * comes back to the foreground or the live connection reconnects (bumpImageRetry, called from useLiveSync).
 * A retry remounts the image (new `retryKey`), so expo-image fetches the same URL again.
 */
const RETRY_DELAYS_MS = [2000, 6000, 15000, 40000];

let epoch = 0;
const listeners = new Set<() => void>();
let appStateHooked = false;

/** Every failed photo on screen tries again now (app reconnected / came back to the foreground). */
export function bumpImageRetry() {
  epoch += 1;
  listeners.forEach((fn) => { try { fn(); } catch {} });
}

const hookAppState = () => {
  if (appStateHooked) return;
  appStateHooked = true;
  let last = AppState.currentState;
  try {
    AppState.addEventListener('change', (next) => {
      if (next === 'active' && last !== 'active') bumpImageRetry();
      last = next;
    });
  } catch {}
};

/**
 * failed: show the placeholder now. retryKey: put it in the image's `key` so a retry remounts it.
 * onError: pass to the image's onError. Everything resets when `uri` changes.
 */
export function useImageRetry(uri: string | null) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failedRef = useRef(false);
  const attemptRef = useRef(0);

  const clearTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const retryNow = useCallback(() => {
    clearTimer();
    if (!failedRef.current) return;
    failedRef.current = false;
    attemptRef.current += 1;
    setFailed(false);
    setAttempt(attemptRef.current);
  }, []);

  useEffect(() => {
    clearTimer();
    failedRef.current = false;
    attemptRef.current = 0;
    setFailed(false);
    setAttempt(0);
  }, [uri]);

  useEffect(() => {
    hookAppState();
    listeners.add(retryNow);
    return () => { listeners.delete(retryNow); clearTimer(); };
  }, [retryNow]);

  const onError = useCallback(() => {
    if (failedRef.current) return;
    failedRef.current = true;
    setFailed(true);
    const delay = RETRY_DELAYS_MS[attemptRef.current];
    // After the last timed retry, the photo waits for the next reconnect / foreground (bumpImageRetry).
    if (delay !== undefined) timer.current = setTimeout(retryNow, delay);
  }, [retryNow]);

  return { failed, retryKey: `${uri || ''}#${attempt}`, onError };
}
