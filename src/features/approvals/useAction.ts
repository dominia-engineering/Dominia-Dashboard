import { useRef, useState } from 'react';
import { changeFailed } from '../../shared/api-error';
import { CodeCancelled, useSession } from '../../shared/session';

/**
 * Runs one decision at a time. After it succeeds the buttons stay off: the page is about to load
 * the decided request, and a second press must not reach it.
 */
export function useAction() {
  const { withFreshCode } = useSession();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** Shows a problem, if there is one, and lets the person try again. */
  function fail(text: string | null) {
    setProblem(text);
    running.current = false;
    setBusy(false);
  }

  /** `failed` starts the message, for example "Not approved." Returns whether it worked. */
  async function run(action: () => Promise<void>, failed: string): Promise<boolean> {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await withFreshCode(action);
      return true;
    } catch (error) {
      if (!(error instanceof CodeCancelled)) fail(changeFailed(failed, error));
      else fail(null);
      return false;
    }
  }

  return { busy, problem, run, fail };
}
