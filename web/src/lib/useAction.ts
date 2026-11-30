import { useCallback, useRef, useState } from 'react'
import { errorText } from './errorText'

/** How useAction reports a failure. */
export interface ActionOptions {
  /** Called as an action starts, to clear screen state beside the error (a field error, a notice). */
  onStart?: () => void
  /** The text shown for a failure; null leaves no error (a cancelled prompt). Default errorText. */
  describe?: (err: unknown) => string | null
  /** Called with every failure before its text is shown (for example "server unreachable"). */
  onError?: (err: unknown) => void
  /** Stay busy after a success, for an action that closes its screen or leaves the page; a failure still ends it. */
  holdOnSuccess?: boolean
  /** Let calls overlap, for an action that only reports errors and leaves its controls enabled (a label toggle, a reaction). */
  concurrent?: boolean
}

/** The pending and error state of a screen's async actions (useAction). */
export interface Action {
  busy: boolean
  error: string | null
  setError: (error: string | null) => void
  /**
   * Runs fn with busy on and the error cleared; a failure becomes `error` and resolves undefined.
   * A call while one is in flight (or held by holdOnSuccess) is ignored and resolves undefined.
   */
  run: <T>(fn: () => Promise<T>) => Promise<T | undefined>
  /** As run, but a failure is also rethrown, for callers that react to it. */
  act: <T>(fn: () => Promise<T>) => Promise<T | undefined>
}

/**
 * Busy and error state for a button's async action: the one wrapper behind the
 * settings panels and dialogs that each wrote `setBusy(true); setError(null);
 * try … catch … finally setBusy(false)` by hand.
 */
export function useAction(options: ActionOptions = {}): Action {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The latest options without making run change identity on every render.
  const opts = useRef(options)
  opts.current = options
  // Busy as of this tick: state lags a render, so a second click in the same tick would start a second run.
  const running = useRef(false)

  const act = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (running.current && !opts.current.concurrent) return undefined
    running.current = true
    setBusy(true)
    setError(null)
    opts.current.onStart?.()
    try {
      const result = await fn()
      if (!opts.current.holdOnSuccess) {
        running.current = false
        setBusy(false)
      }
      return result
    } catch (err) {
      running.current = false
      setBusy(false)
      opts.current.onError?.(err)
      setError((opts.current.describe ?? errorText)(err))
      throw err
    }
  }, [])
  const run = useCallback(<T,>(fn: () => Promise<T>) => act(fn).catch(() => undefined), [act])
  return { busy, error, setError, run, act }
}
