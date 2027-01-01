import { useCallback, useEffect, useRef } from 'react';
import type { Animated } from 'react-native';

export interface TapAnimationQueueOptions<T = void> {
  /** Idle duration after last tap before emptying queue and stopping immediately. Default: 200ms. */
  idleStopMs?: number;
  /** Maximum queued animation steps (excess taps replace the tail). Default: 4. */
  maxQueue?: number;
  /**
   * Starts a single animation step for `payload`.
   * Return the primary `Animated.CompositeAnimation` (which drives queue advancement)
   * and optional secondary animations to stop on cancel/unmount.
   */
  runStep: (
    payload: T,
    onStepComplete: () => void,
  ) => {
    primary: Animated.CompositeAnimation;
    secondary?: Animated.CompositeAnimation | null;
  };
  /** Called synchronously when stopping/resetting (e.g. reset Animated.Values & transient labels). */
  onReset: (isMounted: boolean) => void;
}

/**
 * Reusable animation-only queue hook:
 * - State/data mutations MUST happen synchronously outside this hook.
 * - Only visual animations queue (bounded by `maxQueue`).
 * - Once the user stops tapping (`idleStopMs`), closes the dialog, or unmounts,
 *   the remaining queue is emptied and active animations stop immediately.
 */
export function useTapAnimationQueue<T = void>({
  idleStopMs = 200,
  maxQueue = 4,
  runStep,
  onReset,
}: TapAnimationQueueOptions<T>) {
  const queueRef = useRef<T[]>([]);
  const runningRef = useRef(false);
  const mountedRef = useRef(true);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const primaryAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const secondaryAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const runStepRef = useRef(runStep);
  runStepRef.current = runStep;
  const onResetRef = useRef(onReset);
  onResetRef.current = onReset;

  const stopAll = useCallback(() => {
    queueRef.current.length = 0;
    runningRef.current = false;
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (primaryAnimRef.current) {
      primaryAnimRef.current.stop();
      primaryAnimRef.current = null;
    }
    if (secondaryAnimRef.current) {
      secondaryAnimRef.current.stop();
      secondaryAnimRef.current = null;
    }
    onResetRef.current(mountedRef.current);
  }, []);

  const playNext = useCallback(() => {
    if (!mountedRef.current || queueRef.current.length === 0) {
      runningRef.current = false;
      return;
    }
    const nextPayload = queueRef.current.shift() as T;
    runningRef.current = true;

    if (secondaryAnimRef.current) {
      secondaryAnimRef.current.stop();
      secondaryAnimRef.current = null;
    }

    let stepPrimary: Animated.CompositeAnimation | null = null;
    const { primary, secondary } = runStepRef.current(nextPayload, () => {
      if (mountedRef.current && primaryAnimRef.current === stepPrimary) {
        primaryAnimRef.current = null;
        playNext();
      }
    });
    stepPrimary = primary;
    primaryAnimRef.current = primary;
    if (secondary) {
      secondaryAnimRef.current = secondary;
    }
  }, []);

  const enqueue = useCallback(
    (payload: T) => {
      if (!mountedRef.current) return;
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = setTimeout(() => {
        idleTimerRef.current = null;
        stopAll();
      }, idleStopMs);

      if (queueRef.current.length < maxQueue) {
        queueRef.current.push(payload);
      } else {
        queueRef.current[queueRef.current.length - 1] = payload;
      }
      if (!runningRef.current) {
        playNext();
      }
    },
    [idleStopMs, maxQueue, playNext, stopAll],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAll();
    };
  }, [stopAll]);

  return { enqueue, stopAll, mountedRef };
}
