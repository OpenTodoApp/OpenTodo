import { type DependencyList, type Dispatch, type SetStateAction, useCallback, useEffect, useRef, useState } from 'react'

/** What useLoaded reads and when. */
export interface LoadedOptions<T> {
  /** The data before the first answer (and after `reset`). */
  initial: T
  /** Load only while true (online, the owner, an id to read); false keeps the data and loads nothing. Default true. */
  when?: boolean
  /** Go back to `initial` as each load starts, instead of showing the last answer until the next one. */
  reset?: boolean
}

/** A screen's read of one server answer (useLoaded). */
export interface Loaded<T> {
  data: T
  /** Replaces the data, for actions that answer with the new value. */
  setData: Dispatch<SetStateAction<T>>
  /** The last load's failure; null once a load succeeds. */
  error: unknown
  /** A load is in flight. */
  loading: boolean
  /** Loads again with the same inputs. */
  reload: () => void
}

/**
 * Loads data when `deps` change and keeps only the latest answer: the read side
 * beside useAction, for the effects that each wrote `let live = true … return
 * () => { live = false }` by hand. A load that deps or an unmount left behind
 * is aborted through its signal and its answer, or failure, is ignored.
 */
export function useLoaded<T>(load: (signal: AbortSignal) => Promise<T>, deps: DependencyList, options: LoadedOptions<T>): Loaded<T> {
  const { initial, when = true, reset = false } = options
  const [data, setData] = useState<T>(initial)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(when)
  const [attempt, setAttempt] = useState(0)
  // The latest load and initial, read when a load starts, so callers pass them inline.
  const latest = useRef({ load, initial })
  latest.current = { load, initial }

  useEffect(() => {
    if (!when) { setLoading(false); return }
    const controller = new AbortController()
    if (reset) setData(latest.current.initial)
    setLoading(true)
    latest.current.load(controller.signal).then((value) => {
      if (controller.signal.aborted) return
      setData(value)
      setError(null)
      setLoading(false)
    }, (err: unknown) => {
      if (controller.signal.aborted) return
      setError(err)
      setLoading(false)
    })
    return () => controller.abort()
    // deps are the caller's, checked by exhaustive-deps (additionalHooks) at the call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, when, reset, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { data, setData, error, loading, reload }
}
