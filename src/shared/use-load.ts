import { useCallback, useEffect, useState } from 'react';
import { hasCode } from './api-error';

export type Loaded<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown; retry: () => void }
  | { status: 'ready'; data: T };

interface Result<T> {
  load: () => Promise<T>;
  attempt: number;
  outcome: { data: T } | { error: unknown };
}

/**
 * Loads data for a page and loads it again, without a flash, whenever `subscribe` reports a change.
 * When such a later load gets no answer, the page keeps what it has: a half-written form must not vanish.
 * `load` and `subscribe` must keep the same identity between renders.
 */
export function useLoad<T>(load: () => Promise<T>, subscribe?: (onChange: () => void) => () => void): Loaded<T> {
  const [result, setResult] = useState<Result<T> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    let latest = 0;
    const run = () => {
      const mine = ++latest;
      const finish = (outcome: Result<T>['outcome']) => {
        // An older answer must not replace a newer one.
        if (mine !== latest) return;
        const lost = 'error' in outcome && (hasCode(outcome.error, 'no-answer') || hasCode(outcome.error, 'unavailable'));
        setResult((current) => {
          const hasData = current?.load === load && current.attempt === attempt && 'data' in current.outcome;
          return lost && hasData ? current : { load, attempt, outcome };
        });
      };
      load().then(
        (data) => finish({ data }),
        (error: unknown) => finish({ error }),
      );
    };
    run();
    const stop = subscribe?.(run);
    return () => {
      latest = -1;
      stop?.();
    };
  }, [load, subscribe, attempt]);

  if (!result || result.load !== load || result.attempt !== attempt) return { status: 'loading' };
  if ('error' in result.outcome) return { status: 'error', error: result.outcome.error, retry };
  return { status: 'ready', data: result.outcome.data };
}
