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
  /** Let calls overlap: controls that stay enabled while busy must set this (a label toggle, a reaction, a paste). */
  concurrent?: boolean
}

/** The pending and error state of a screen's async actions (useAction). */
export interface Action {
  busy: boolean
  error: string | null
  setError: (error: string | null) => void
  /**
   * Runs fn with busy on and the error cleared; a failure becomes `error` and resolves undefined.
   * A call while one is in flight (or held by holdOnSuccess) does not run fn: it settles with the
   * running call, resolving undefined on its success (the value is that call's) and failing with it.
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
  // The latest run, which an ignored call settles with.
  const last = useRef<Promise<unknown>>(Promise.resolve())

  const act = useCallback(<T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (running.current && !opts.current.concurrent) return last.current.then(() => undefined)
    running.current = true
    const result = (async () => {
      setBusy(true)
      setError(null)
      try {
        opts.current.onStart?.()
        const value = await fn()
        if (!opts.current.holdOnSuccess) {
          running.current = false
          setBusy(false)
        }
        return value
      } catch (err) {
        running.current = false
        setBusy(false)
        opts.current.onError?.(err)
        setError((opts.current.describe ?? errorText)(err))
        throw err
      }
    })()
    last.current = result
    return result
  }, [])
  const run = useCallback(<T,>(fn: () => Promise<T>) => act(fn).catch(() => undefined), [act])
  return { busy, error, setError, run, act }
}
