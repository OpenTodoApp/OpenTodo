import { type DependencyList, type Dispatch, type SetStateAction, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** What useLoaded reads and when. */
export interface LoadedOptions<T> {
  /** The data before the first answer (and after `reset`). */
  initial: T
  /** Load only while true (online, the owner, an id to read); false keeps the data and loads nothing. Default true. */
  when?: boolean
  /** Go back to `initial` when deps or `when` start a load, instead of showing the last answer until the next one; a reload keeps the data. */
  reset?: boolean
}

/** A screen's read of one server answer (useLoaded). */
export interface Loaded<T> {
  data: T
  /** Replaces the data, for actions that answer with the new value; a load in flight is dropped so the change wins. */
  setData: Dispatch<SetStateAction<T>>
  /** The last load's failure; null once a load succeeds. */
  error: unknown
  /** Records a failure as a load's own, for an action that found the server gone; the next successful load clears it. */
  setError: (error: unknown) => void
  /** A load is in flight, from the render whose deps or `when` start it. */
  loading: boolean
  /**
   * Loads again with the same inputs. Resolves, never rejects, once a load that starts after the call
   * has settled (its failure is in `error`): if deps change first, the newer load; nothing when `when`
   * is false, setData drops the load, or the screen closes.
   */
  reload: () => Promise<void>
}

type Key = readonly unknown[]
const same = (a: Key | null, b: Key) => a !== null && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))

/**
 * Loads data when `deps` change and keeps only the latest answer: the read side
 * beside useAction, for the effects that each wrote `let live = true … return
 * () => { live = false }` by hand. A load that deps or an unmount left behind
 * is aborted through its signal and its answer, or failure, is ignored.
 */
export function useLoaded<T>(load: (signal: AbortSignal) => Promise<T>, deps: DependencyList, options: LoadedOptions<T>): Loaded<T> {
  const { initial, when = true, reset = false } = options
  const [data, setState] = useState<T>(initial)
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  // The inputs of the last load that settled: loading is any other inputs while `when`.
  const key: Key = [...deps, when, attempt]
  // Mounted with `when` false, nothing is in flight: settled from the start, so it renders once.
  const [settled, setSettled] = useState<Key | null>(() => (when ? null : key))
  // The latest load and initial, read when a load starts, so callers pass them inline.
  const latest = useRef({ load, initial })
  useLayoutEffect(() => { latest.current = { load, initial } })
  // reload calls waiting for the next load, the load in flight with the calls it answers, the last deps that loaded.
  const [waiting] = useState<(() => void)[]>(() => [])
  const inflight = useRef<{ controller: AbortController; key: Key; waiters: (() => void)[] } | null>(null)
  const loadedDeps = useRef<Key | null>(null)
  const gone = useRef(false)

  useEffect(() => {
    const waiters = waiting.splice(0)
    const answer = () => { setSettled((prev) => (same(prev, key) ? prev : key)); waiters.splice(0).forEach((resolve) => resolve()) }
    const inputs = [...deps, when]
    const changed = !same(loadedDeps.current, inputs)
    loadedDeps.current = inputs
    if (!when) { answer(); return }
    const controller = new AbortController()
    const run = { controller, key, waiters }
    inflight.current = run
    if (reset && changed) setState(latest.current.initial)
    const done = () => {
      if (inflight.current === run) inflight.current = null
      answer()
    }
    // A load that throws before it returns a promise fails like one that rejects.
    new Promise<T>((resolve) => resolve(latest.current.load(controller.signal))).then((value) => {
      if (controller.signal.aborted) return
      setState(value)
      setError(null)
      done()
    }, (err: unknown) => {
      if (controller.signal.aborted) return
      setError(err)
      done()
    })
    return () => {
      controller.abort()
      if (inflight.current === run) inflight.current = null
      // Superseded: the reloads it owed wait for the next load (or the unmount below).
      waiting.unshift(...waiters.splice(0))
    }
    // deps are the caller's, checked by exhaustive-deps (additionalHooks) at the call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, when, reset, attempt])
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      waiting.splice(0).forEach((resolve) => resolve())
    }
  }, [waiting])

  const setData = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    const run = inflight.current
    if (run) {
      run.controller.abort()
      inflight.current = null
      setSettled((prev) => (same(prev, run.key) ? prev : run.key))
      run.waiters.splice(0).forEach((resolve) => resolve())
    }
    setState(next)
  }, [])
  const reload = useCallback(() => new Promise<void>((resolve) => {
    if (gone.current) return resolve()
    waiting.push(resolve)
    setAttempt((n) => n + 1)
  }), [waiting])
  // reset: inputs that start a load show `initial` from their first render, not the last answer for one frame.
  const fresh = !reset || !when || settled === null || same(settled.slice(0, -1), key.slice(0, -1))
  return { data: fresh ? data : initial, setData, error, setError, loading: when && !same(settled, key), reload }
}
