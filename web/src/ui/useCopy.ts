// The one "Copy, then say Copied" state (CopyButton and every hand-made copy control).
// `copy` puts the text on the clipboard through lib/clipboard (with its fallback for
// pages without the Clipboard API) and resolves whether it worked, so a caller adds
// its own manual-copy hint on failure. With `resetMs` the state clears itself after
// that long; without it, it stays until `reset` or the next copy. `reset` also
// drops a copy still in flight and its timer, so a late settle cannot say Copied
// about text that was replaced. The timer is cleared on unmount.
import { useCallback, useEffect, useRef, useState } from 'react'
import { copyText } from '../lib/clipboard'

export interface UseCopyOptions {
  /** Clear the state this long after a copy; omitted, it stays until `reset` or the next copy. */
  resetMs?: number
}

export interface CopyState {
  /** Copies `text` (or what the function resolves to); resolves whether it reached the clipboard. */
  copy: (text: string | (() => string | Promise<string>), target?: string) => Promise<boolean>
  /** The last copy worked. */
  copied: boolean
  /** The last copy was refused. */
  failed: boolean
  /** The `target` of the last copy, for one state shared by several buttons. */
  target: string | null
  /** Back to the start (a new link replaced the one copied), dropping a copy in flight. It bumps a ref and clears the timer, so call it from an event or an effect, not while rendering. */
  reset: () => void
}

type Last = { ok: boolean; target: string | null } | null

export function useCopy({ resetMs }: UseCopyOptions = {}): CopyState {
  const [last, setLast] = useState<Last>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mounted = useRef(true)
  // Bumped by `reset` and by each copy: a copy whose number is no longer current settles silently.
  const generation = useRef(0)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])
  const copy = useCallback(async (text: string | (() => string | Promise<string>), target?: string) => {
    const mine = ++generation.current
    let ok = true
    try {
      await copyText(typeof text === 'function' ? await text() : text)
    } catch {
      ok = false
    }
    if (!mounted.current || mine !== generation.current) return ok
    if (timer.current) clearTimeout(timer.current)
    timer.current = resetMs === undefined ? null : setTimeout(() => setLast(null), resetMs)
    setLast({ ok, target: target ?? null })
    return ok
  }, [resetMs])
  const reset = useCallback(() => {
    generation.current++
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setLast(null)
  }, [])
  return { copy, copied: last?.ok === true, failed: last?.ok === false, target: last?.target ?? null, reset }
}
