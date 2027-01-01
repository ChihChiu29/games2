/**
 * Shared single-flight KV hydration & serialized flush primitives (Single Source of Truth).
 * Eliminates hand-rolled `hydrationPromises` / `hydratedRooms` / `flushingRooms` boilerplate
 * and prevents:
 *  - Stale cached `Promise<T[]>` values resolved to `[]` at boot
 *  - Marking a key hydrated before `await kv.get(...)` finishes
 *  - Dropping a concurrent `flush()` triggered while a previous flush is finishing
 */

export interface KeyedHydrator {
  /** Ensures `loader(key)` has completed at least once. Always returns `Promise<void>` (never stale data). */
  ensure(key: string): Promise<void>;
  /** Returns true only after `loader(key)` has fully resolved. */
  isHydrated(key: string): boolean;
  /** Resets hydration state for `key` (e.g. on day rollover). */
  reset(key: string): void;
}

export function createKeyedHydrator(loader: (key: string) => Promise<void>): KeyedHydrator {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return {
    ensure(key: string): Promise<void> {
      if (!key || done.has(key)) return Promise.resolve();
      const existing = inFlight.get(key);
      if (existing) return existing;

      let p!: Promise<void>;
      p = (async () => {
        // Yield a microtask so `inFlight.set(key, p)` always runs before `try`/`finally`
        await Promise.resolve();
        try {
          await loader(key);
          // Only mark done if `reset(key)` did not invalidate this in-flight hydration
          if (inFlight.get(key) === p) {
            done.add(key);
          }
        } catch {
          // Leave unhydrated so a subsequent call can retry
        } finally {
          if (inFlight.get(key) === p) {
            inFlight.delete(key);
          }
        }
      })();
      inFlight.set(key, p);
      return p;
    },

    isHydrated(key: string): boolean {
      return Boolean(key) && done.has(key);
    },

    reset(key: string): void {
      done.delete(key);
      inFlight.delete(key);
    },
  };
}

export interface KeyedFlusher<TArgs extends unknown[], TResult> {
  /**
   * Runs `runner(key, ...args)` strictly one-at-a-time per `key`.
   * If called while a flush for `key` is already in flight, records a follow-up request
   * and automatically runs one more flush after the active one finishes (never drops taps/enqueues).
   */
  run(key: string, ...args: TArgs): Promise<TResult>;
  isFlushing(key: string): boolean;
}

export function createKeyedFlusher<TArgs extends unknown[], TResult>(
  runner: (key: string, ...args: TArgs) => Promise<TResult>,
  options: { fallbackResult: TResult; staleLockMs?: number },
): KeyedFlusher<TArgs, TResult> {
  const activeLocks = new Map<string, number>();
  const pendingFollowUp = new Map<string, TArgs>();
  const staleMs = options.staleLockMs ?? 45_000;

  const isLocked = (key: string): boolean => {
    const startedAt = activeLocks.get(key);
    if (!startedAt) return false;
    if (Date.now() - startedAt > staleMs) {
      activeLocks.delete(key);
      return false;
    }
    return true;
  };

  const run = async (key: string, ...args: TArgs): Promise<TResult> => {
    if (!key) return options.fallbackResult;
    if (isLocked(key)) {
      pendingFollowUp.set(key, args);
      return options.fallbackResult;
    }
    pendingFollowUp.delete(key);
    const token = Date.now();
    activeLocks.set(key, token);
    try {
      return await runner(key, ...args);
    } finally {
      if (activeLocks.get(key) === token) {
        activeLocks.delete(key);
      }
      const nextArgs = pendingFollowUp.get(key);
      if (nextArgs !== undefined) {
        pendingFollowUp.delete(key);
        run(key, ...nextArgs).catch(() => {});
      }
    }
  };

  return {
    run,
    isFlushing: isLocked,
  };
}
