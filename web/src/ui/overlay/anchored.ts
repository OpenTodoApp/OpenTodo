// Anchored placement (OpenSpec change `mobile-layout`, design D1) with Floating UI: the
// panel opens on its preferred side of the trigger, flips to the other side when that
// side has no room, and shifts to stay inside the viewport. `fit` also caps it to the
// room on its side, so a tall panel scrolls instead of running off the screen.
import { autoUpdate, computePosition, flip, offset, platform, shift, size, type Padding, type Placement, type ReferenceElement } from '@floating-ui/dom'
import { type RefObject, useLayoutEffect, useRef, useState } from 'react'
import { isRtl } from '../../lib/direction'

export interface AnchorOptions {
  placement: Placement
  /** Gap between the trigger and the panel. */
  gap: number
  /** Minimum distance from the viewport edges; a function is read on every placement (the safe areas). */
  padding: Padding | (() => Padding)
  /** Places tried when the preferred one has no room; the opposite side by default. */
  fallback?: Placement[]
  /** Cap the panel's width and height to the room it has. */
  fit?: boolean
  /** Start and end, and left and right, follow the trigger's direction: swapped right to left (arabic-rtl D3). */
  logical?: boolean
  /** Follow outer scrolls and window resizes too, not only size changes of the trigger and the panel. */
  follow?: boolean
  /** false: stay by the trigger even inside the add bar at the bottom (a tooltip). */
  barAware?: boolean
}

const MIRROR: Record<string, string> = { left: 'right', right: 'left' }
const side = (p: Placement, rtl: boolean) => (rtl ? p.replace(/^(left|right)/, (s) => MIRROR[s]) as Placement : p)

/**
 * The panel's viewport position while `open` is truthy (null until the first placement).
 * A new `open` value (another anchor, a new caret) places it afresh.
 */
/** Room between the add bar and a panel opened from it, in px (bottom-bar D2). */
const BAR_GAP = 8

/** The add bar's surface when the anchor sits inside the add bar at the bottom (bottom-bar D2), else null. */
export function barOf(anchor: ReferenceElement): Element | null {
  const host = anchor instanceof Element ? anchor : anchor.contextElement
  const bar = host?.closest('[data-bottom-bar]')
  return bar ? bar.querySelector('.quick-add-surface') ?? bar : null
}

export function useAnchored(open: unknown, anchor: RefObject<ReferenceElement | null>, panel: RefObject<HTMLElement | null>, options: AnchorOptions) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const opts = useRef(options)
  useLayoutEffect(() => { opts.current = options })
  const { placement } = options

  useLayoutEffect(() => {
    const a = anchor.current, el = panel.current
    if (!open || !a || !el) { setPos(null); return }
    let live = true
    const update = () => {
      // A trigger that left the page (a row re-rendered) keeps the panel where it was.
      if (a instanceof Element && !a.isConnected) return
      const { gap, fallback, fit, logical } = opts.current
      const rtl = !!logical && a instanceof Element && isRtl(a)
      const padding = typeof opts.current.padding === 'function' ? opts.current.padding() : opts.current.padding
      // The layout viewport, as before: pinch zoom does not move panels.
      const bounds = { padding, rootBoundary: 'layoutViewport' as const }
      // Measure the natural size: drop the previous caps first, and keep the panel's own scroll.
      const scrolled = el.scrollTop
      // A panel opened from the add bar at the bottom opens in one place: above the bar, at its
      // start edge, capped to the room above, and never flips, so it cannot jump while it resizes (bottom-bar D2).
      const bar = opts.current.barAware === false ? null : barOf(a)
      el.toggleAttribute('data-from-bar', !!bar)
      if (fit || bar) Object.assign(el.style, { maxWidth: '', maxHeight: '' })
      void computePosition(bar ?? a, el, {
        strategy: 'fixed',
        placement: side(bar ? 'top-start' : opts.current.placement, rtl),
        platform: { ...platform, isRTL: () => rtl },
        middleware: [
          offset(bar ? BAR_GAP : gap),
          !bar && flip({ ...bounds, crossAxis: false, fallbackPlacements: fallback?.map((p) => side(p, rtl)) }),
          shift(bounds),
          (fit || bar) && size({ ...bounds, apply({ availableWidth, availableHeight, elements }) {
            Object.assign(elements.floating.style, { maxWidth: `${Math.max(0, availableWidth)}px`, maxHeight: `${Math.max(0, availableHeight)}px` })
            elements.floating.scrollTop = scrolled
          } }),
        ],
      }).then(({ x, y }) => {
        if (live) setPos((cur) => (cur && cur.top === y && cur.left === x ? cur : { top: y, left: x }))
      })
    }
    // Size changes of the trigger and the panel place it again in the next frame, not inside
    // the ResizeObserver callback: placing drops and sets the panel's caps, which resizes what
    // the observer watches and, in the same frame, is a ResizeObserver loop (WebKit at 768 px).
    let frame = 0
    const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update) }) : null
    // A virtual anchor (the editor's caret) is tracked through its contextElement, as autoUpdate does.
    const watched = a instanceof Element ? a : a.contextElement
    if (watched) resized?.observe(watched)
    resized?.observe(el)
    const stop = autoUpdate(a, el, update, { elementResize: false, ...(opts.current.follow ? {} : { ancestorScroll: false, ancestorResize: false, layoutShift: false }) })
    // A panel that opens inside an ancestor still sliding in (the docked task panel) is fixed to
    // that ancestor while its transform runs; when the motion ends, its box is the viewport's
    // again, so the panel is placed once more or it lands off by the ancestor's offset.
    const settled = (e: Event) => { if (e.target instanceof Node && e.target.contains(el)) { cancelAnimationFrame(frame); frame = requestAnimationFrame(update) } }
    document.addEventListener('animationend', settled, true)
    document.addEventListener('transitionend', settled, true)
    return () => {
      live = false; stop(); resized?.disconnect(); cancelAnimationFrame(frame)
      document.removeEventListener('animationend', settled, true)
      document.removeEventListener('transitionend', settled, true)
    }
  }, [open, anchor, panel, placement])

  return pos
}
