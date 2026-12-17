// Where a note's formatting row sticks while a long note scrolls (#2014, #3001): just
// under the page's own sticky header (the page header, or the phone's header), or at
// the very top of the scroller when nothing sticks there. Sticky offsets count from the
// scroller's padding edge, so a scroller's top padding is taken back: no line of text
// shows above the row. Measured, and again when the header changes size.
import { type RefObject, useLayoutEffect, useState } from 'react'

/** The nearest ancestor that scrolls vertically (or may, once the note grows), or null for the page. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY
    if (y === 'auto' || y === 'scroll') return p
  }
  return null
}

/** The row's sticky `top` in px for the note frame `frame`; 0 until measured. */
export function rowTop(frame: HTMLElement): number {
  const header = frame.closest('[data-page-body]')?.querySelector<HTMLElement>('[data-page-header], [data-phone-header]')
  const cs = header ? getComputedStyle(header) : null
  if (header && cs?.position === 'sticky') return (parseFloat(cs.top) || 0) + header.offsetHeight
  const box = scroller(frame)
  return box ? -(parseFloat(getComputedStyle(box).paddingTop) || 0) : 0
}

export function useNotesRowTop(frame: RefObject<HTMLElement | null>, active: boolean): number {
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const el = frame.current
    if (!active || !el) return
    const measure = () => setTop(rowTop(el))
    measure()
    const header = el.closest('[data-page-body]')?.querySelector<HTMLElement>('[data-page-header], [data-phone-header]')
    if (!header || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(header)
    return () => ro.disconnect()
  }, [frame, active])
  return top
}
