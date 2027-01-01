// The movement of a row under a swiping finger (OpenSpec changes phone-v2, design D3, D4,
// and people-list, design D3): the hook that moves it, the edge it uncovers and the
// one-time cue. Task rows and people's rows share it.
// Moves are applied to the row's children directly, so a gesture re-renders the
// row once (when it locks a direction), not on every pixel.
import { type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readString, writeString } from '../lib/deviceStorage'
import { inlineDelta } from '../lib/direction'
import { showBulkToast } from './bulk/toastStore'
import { prefersReducedMotion, tick } from './motion'
import { beginSwipe, revealed, SWIPE, type SwipeDir } from './rowSwipe'

const EDGE = 'data-swipe-edge'

/** Every child of the row but the edge: what the finger moves. */
const movable = (row: HTMLElement) => [...row.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.hasAttribute(EDGE))

function place(row: HTMLElement, offset: number, animate: boolean) {
  const ease = animate ? `transform ${SWIPE.returnMs}ms var(--ease-calm)` : ''
  for (const c of movable(row)) { c.style.transition = ease; c.style.transform = offset ? `translateX(${inlineDelta(offset, row)}px)` : '' }
  const edge = row.querySelector<HTMLElement>(`[${EDGE}]`)
  if (edge) {
    edge.style.transition = animate ? `width ${SWIPE.returnMs}ms var(--ease-calm)` : ''
    edge.style.width = `${Math.abs(offset)}px`
    edge.toggleAttribute('data-revealed', revealed(offset))
    edge.toggleAttribute('data-full-swipe', offset <= -SWIPE.commit)
  }
}

export interface SwipeActions {
  enabled: boolean
  /** What letting go does on each side; a side without an action does not move. */
  onRight?: () => void
  onLeft?: () => void
  /** A short swipe to the left edits the title. */
  onEditTitle?: () => void
  /** Stories: hold the row at this offset. */
  force?: number
  rowEl?: RefObject<HTMLElement | null>
}

/** Moves a touch row with the finger; `dir` is the side it uncovers while a swipe runs. */
export function useSwipe({ enabled, onRight, onLeft, onEditTitle, force, rowEl }: SwipeActions): { onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void; dir: SwipeDir | null } {
  const [dir, setDir] = useState<SwipeDir | null>(force ? (force > 0 ? 'right' : 'left') : null)
  useLayoutEffect(() => {
    const el = rowEl?.current
    if (!force || !el) return
    el.style.overflow = 'hidden'
    place(el, force, false)
  }, [force, rowEl, dir])
  // A long press that ticked the row turns swipes off mid-gesture; the lock reads the latest value.
  const live = useRef(enabled)
  live.current = enabled
  // Whether the row is at the distance where letting go acts: reaching it ticks (phone-ease D8).
  const armed = useRef(false)
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled) return
    const el = e.currentTarget
    beginSwipe(e, {
      titleOnLeft: !!onEditTitle,
      canStart: () => live.current,
      onLock: (d) => { el.style.overflow = 'hidden'; setDir(d) },
      onMove: (to) => {
        const offset = (to > 0 ? onRight : onLeft) ? to : 0
        const at = Math.abs(offset) >= SWIPE.commit
        if (at && !armed.current) tick()
        armed.current = at
        place(el, offset, false)
      },
      onEnd: (fire) => {
        armed.current = false
        const reduced = prefersReducedMotion()
        place(el, 0, !reduced && !fire)
        const done = () => { el.style.overflow = ''; for (const c of movable(el)) { c.style.transition = ''; c.style.transform = '' }; setDir(null) }
        if (fire || reduced) done()
        else setTimeout(done, SWIPE.returnMs)
        if (fire === 'right') onRight?.()
        if (fire === 'left') onLeft?.()
        if (fire === 'edit-title' && live.current) onEditTitle?.()
      },
    })
  }, [enabled, onRight, onLeft, onEditTitle])
  return { onPointerDown, dir }
}

/** The tinted edge a swipe uncovers: the icon over its word, so both fit from the reveal distance (64 px) on. */
export function SwipeEdge({ dir, tone, children }: { dir: SwipeDir; tone: string; children: ReactNode }) {
  return (
    <span aria-hidden="true" {...{ [EDGE]: dir }}
      className={`group/edge pointer-events-none absolute inset-y-0 flex w-0 flex-col items-center justify-center gap-0.5 overflow-hidden px-1 text-hint font-medium ${dir === 'right' ? 'inset-s-0' : 'inset-e-0'} ${tone}`}>
      {children}
    </span>
  )
}

/** The word of an edge, shown once the action would be named. */
export const SwipeWord = ({ children }: { children: ReactNode }) => (
  <span className="whitespace-nowrap opacity-0 transition-opacity duration-(--duration-ui) group-data-revealed/edge:opacity-100">{children}</span>
)

/**
 * The one-time cue (phone-v2 D4): on the first touch list with a swipeable row, the
 * first row peeks 40 px right and back over 400 ms, then a toast names the gesture
 * and its menu twin. Once per device and `key`; under reduced motion only the toast.
 */
export function useCue(root: RefObject<HTMLElement | null>, enabled: boolean, rowCount: number, key: string, words: string): void {
  const shown = useRef(false)
  useEffect(() => {
    if (!enabled || rowCount === 0 || shown.current) return
    if (readString(key) === '1') return // private mode: show it
    // The rows may land a frame after the count (large lists render in steps): look a few times.
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      const first = root.current?.querySelector<HTMLElement>('[data-swipeable]')
      if (!first) { if (++tries < 10) timer = setTimeout(look, 50); return }
      shown.current = true
      writeString(key, '1')
      if (!prefersReducedMotion()) {
        const peek = inlineDelta(40, first)
        for (const c of movable(first)) c.animate?.([{ transform: 'translateX(0)' }, { transform: `translateX(${peek}px)` }, { transform: 'translateX(0)' }], { duration: 400, easing: 'ease-in-out' })
      }
      showBulkToast(words, null)
    }
    look()
    return () => clearTimeout(timer)
  }, [root, enabled, rowCount, key, words])
}
