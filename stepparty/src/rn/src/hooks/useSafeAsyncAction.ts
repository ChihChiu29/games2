import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Single-flight, unmount-safe async action hook for genuinely server-gated operations
 * (e.g., Gacha RNG draw, postcard photo baking, kick-vote threshold resolution).
 * Prevents double-submit and avoids state updates or `onClose()` calls after unmount.
 */
export function useSafeAsyncAction() {
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(async <R,>(fn: (isMounted: () => boolean) => Promise<R>): Promise<R | undefined> => {
    if (inFlightRef.current) return undefined;
    inFlightRef.current = true;
    if (mountedRef.current) setRunning(true);
    try {
      return await fn(() => mountedRef.current);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setRunning(false);
    }
  }, []);

  return { running, run, mountedRef };
}
