import { resettable } from '../../lib/moduleState'
import { visibleFocusRect } from '../../lib/focusClearance'
import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

/**
 * Toast region (OpenSpec change `mobile-layout`): bottom-centred across the screen on
 * phones, bottom-right from 640 px up, clear of the home indicator and the on-screen
 * keyboard. Children are the toasts; only they take taps. `side="start"` moves it to
 * the bottom left from 640 px (the toast primitive, moments-and-onboarding D9). From 768 px
 * it sits above the sidebar column, which it covers there (accessibility-aa), and under dialogs.
 */
/**
 * One column of toasts (state-fixes): every region on screen is stacked with the others on
 * its side, the toast shown last nearest the edge and the earlier ones pushed up (down from
 * the top), 8 px apart, so two toasts (a reminder and an Undo) never overlap. Each region keeps
 * its own place in the DOM; only its offset, `--toast-stack`, is set from here.
 */
const shown = new Map<HTMLElement, number>()
let shownCount = 0
resettable('toastStack', () => { shown.clear(); shownCount = 0 })
const TOAST_GAP = 8

function restack() {
  const bySide = new Map<string, HTMLElement[]>()
  for (const el of shown.keys()) {
    const side = el.dataset.toastSide ?? 'end'
    bySide.set(side, [...(bySide.get(side) ?? []), el])
  }
  for (const els of bySide.values()) {
    let offset = 0
    for (const el of els.sort((a, b) => shown.get(b)! - shown.get(a)!)) {
      el.style.setProperty('--toast-stack', `${offset}px`)
      const h = el.getBoundingClientRect().height
      if (h > 0) offset += h + TOAST_GAP
    }
  }
}

function useToastStack(ref: RefObject<HTMLDivElement | null>, side: ToastSide) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let had = el.getBoundingClientRect().height > 0
    shown.set(el, had ? ++shownCount : 0)
    restack()
    if (typeof ResizeObserver === 'undefined') return () => { shown.delete(el); restack() }
    const ro = new ResizeObserver(() => {
      const has = el.getBoundingClientRect().height > 0
      // A region that starts showing a toast is the newest: it takes the edge.
      if (has && !had) shown.set(el, ++shownCount)
      had = has
      restack()
    })
    ro.observe(el)
    return () => { ro.disconnect(); shown.delete(el); el.style.removeProperty('--toast-stack'); restack() }
  }, [ref])
  useLayoutEffect(() => { restack() }, [side])
}

export function ToastRegion({ children, live = 'polite', label, side, regionRef }: {
  children: ReactNode
  live?: 'polite' | 'assertive'
  label?: string
  /** Set by a host that keeps its own clearance; otherwise the region keeps clear of the focus itself. */
  side?: ToastSide
  regionRef?: RefObject<HTMLDivElement | null>
}) {
  const own = useRef<HTMLDivElement | null>(null)
  const ref = regionRef ?? own
  const kept = useToastClearance(ref, side === undefined && Children.count(children) > 0, false)
  const at = side ?? kept
  // 'top' (accessibility-aa): on a phone, a toast that would still cover the focused element
  // after scrolling moves under the top bar until the focus leaves it.
  const top = at === 'top'
  useToastStack(ref, at)
  return (
    <div ref={ref} role="region" aria-live={live} aria-label={label} data-toast-region data-toast-side={at}
      className={`pointer-events-none fixed inset-x-0 z-bar md:z-toast flex flex-col items-stretch gap-2 ps-[max(0.75rem,var(--safe-start))] pe-[max(0.75rem,var(--safe-end))] sm:w-[22rem] sm:px-0 ${at === 'start' ? 'sm:inset-s-[calc(1rem+var(--safe-start))] sm:inset-e-auto' : 'sm:inset-s-auto sm:inset-e-[calc(1rem+var(--safe-end))]'}`}
      style={top ? { top: 'calc(var(--safe-top) + 4rem + var(--toast-stack, 0px))' } : { bottom: 'calc(var(--vv-bottom, 0px) + var(--toast-lift, 0px) + var(--selection-lift, 0px) + max(1rem, var(--safe-bottom)) + var(--toast-stack, 0px))' }}>
      {children}
    </div>
  )
}

export type ToastSide = 'end' | 'start' | 'top'

/** Where a phone's toast sits when it moves to the top: under the bar with the page title. */
const TOP_OFFSET = 64

const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * A toast never covers the element that has focus (WCAG 2.2, 2.4.11; design-system
 * "Toast primitive"). The content column keeps a bottom scroll padding taller than a
 * toast (`--list-scroll-pad`, rows-v2 D7), so while `active` a focused element under
 * the region is scrolled into view with `block: 'nearest'`; one still under it (a tall
 * reminder, the last row of a list) is scrolled clear by the overlap where its scroller
 * can go further. From 640 px up, one still covered sends the toast to the opposite
 * corner; on a phone, to the top (accessibility-aa). Returns the side. `pointer`: also
 * for focus a tap or click moved (the action toasts, as before); without it only keyboard
 * focus is followed, and nothing is measured for a click (a reminder shown while someone
 * works through a long list must not cost every click a layout).
 */
export function useToastClearance(region: RefObject<HTMLDivElement | null>, active: boolean, pointer = true): ToastSide {
  const [side, setSide] = useState<ToastSide>('end')
  // The gap under the toast at the bottom (the tab bar and the home indicator), last measured there.
  const endGap = useRef(72)
  useEffect(() => {
    if (!active) { setSide('end'); return }
    /** On a phone: the bottom when the focus is clear of it there, else the top when clear there, else as it is. */
    const phoneSide = (f: DOMRect, box: DOMRect, current: ToastSide): ToastSide => {
      const h = box.height
      const clear = (top: number, bottom: number) => f.bottom <= top || f.top >= bottom
      if (clear(window.innerHeight - endGap.current - h, window.innerHeight - endGap.current)) return 'end'
      if (clear(TOP_OFFSET, TOP_OFFSET + h)) return 'top'
      return current
    }
    /**
     * Back to its own place: a phone's toast at the top goes back to the bottom, and a region that follows only
     * keyboard focus also leaves the other corner; it moved only while keyboard focus would be under it there.
     */
    const down = () => setSide((s) => (s === 'top' || (!pointer && s === 'start') ? 'end' : s))
    const check = () => {
      const el = region.current
      const focused = document.activeElement as HTMLElement | null
      if (!el) return
      // Focus in the toast, or in a menu the toast opened (a reminder's Snooze choices): it stays.
      if (el.contains(focused) || el.querySelector('[aria-expanded="true"]')) return
      // Nothing focused, or focus a tap moved: a toast that moved goes back, without measuring.
      if (!focused || focused === document.body) { down(); return }
      if (!pointer && !keyboardFocus(focused)) { down(); return }
      let box = el.getBoundingClientRect()
      const wide = window.matchMedia?.('(min-width: 40rem)').matches ?? false
      if (!wide && el.dataset.toastSide !== 'top') endGap.current = Math.max(0, window.innerHeight - box.bottom)
      if (!overlaps(visibleFocusRect(focused), box)) {
        // Back to the bottom once the focus is clear of where the toast would sit there.
        if (!wide) setSide((s) => (s === 'top' ? phoneSide(visibleFocusRect(focused), box, s) : s))
        return
      }
      focused.scrollIntoView?.({ block: 'nearest' })
      box = el.getBoundingClientRect()
      // Keyboard focus only from here (WCAG 2.4.11 is about it): a tap or click focuses what the
      // person already sees, and moving the toast under their finger would get in the way.
      if (!keyboardFocus(focused)) { if (wide && overlaps(visibleFocusRect(focused), box)) setSide((s) => (s === 'end' ? 'start' : 'end')); return }
      const still = visibleFocusRect(focused)
      if (overlaps(still, box)) scrollerOf(focused)?.scrollBy?.({ top: still.bottom - box.top + 8, behavior: 'instant' })
      if (!overlaps(visibleFocusRect(focused), el.getBoundingClientRect())) return
      if (wide) setSide((s) => (s === 'end' ? 'start' : 'end'))
      else setSide((s) => phoneSide(visibleFocusRect(focused), el.getBoundingClientRect(), s))
    }
    // Focus that leaves for nothing (Escape from a menu, a removed control) fires no focusin.
    const onFocusOut = (e: FocusEvent) => { if (!e.relatedTarget) requestAnimationFrame(check) }
    // A tap or click anywhere but the toast: the person is not following keyboard focus.
    const onPointer = (e: PointerEvent) => { if (!region.current?.contains(e.target as Node)) down() }
    check()
    // Capture: an overlay stops focus events at its root (ui/overlay isolate), a bubbling listener here would miss them.
    document.addEventListener('focusin', check, true)
    document.addEventListener('focusout', onFocusOut, true)
    document.addEventListener('pointerdown', onPointer, true)
    return () => {
      document.removeEventListener('focusin', check, true)
      document.removeEventListener('focusout', onFocusOut, true)
      document.removeEventListener('pointerdown', onPointer, true)
    }
  }, [region, active, pointer])
  return side
}

/** Focus the keyboard moved (`:focus-visible`; an engine without it counts as the keyboard). */
function keyboardFocus(el: HTMLElement): boolean {
  try { return el.matches(':focus-visible') } catch { return true }
}

/** The nearest ancestor that scrolls vertically. */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let a = el.parentElement; a; a = a.parentElement) {
    const y = getComputedStyle(a).overflowY
    if ((y === 'auto' || y === 'scroll') && a.scrollHeight > a.clientHeight) return a
  }
  return document.scrollingElement as HTMLElement | null
}
