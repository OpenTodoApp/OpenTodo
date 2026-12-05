// A media query as React state (OpenSpec change ux-overhaul, app-shell "No desktop
// top bar"): the page header and the shell's phone bar mount a page's actions in
// one place at a time, so a menu or a dialog never exists twice.
import { useSyncExternalStore } from 'react'
import { resettable } from '../lib/moduleState'

const live = (query: string): boolean => (typeof matchMedia === 'function' ? matchMedia(query).matches : true)

/*
 * Printing lays the page out again at the paper's width (GitHub issue #2422): a phone-width
 * window crosses 48rem, and re-rendering the other layout while the browser prints leaves
 * blank pages. While printing, every query keeps the value it had on screen; afterwards
 * the hooks read the live value again.
 */
const shown = new Map<string, boolean>()
const resync = new Set<() => void>()
let printing = false
resettable('media-query-print', () => { printing = false; shown.clear() })
const setPrinting = (on: boolean) => {
  if (printing === on) return
  printing = on
  if (!on) for (const f of [...resync]) f()
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeprint', () => setPrinting(true))
  window.addEventListener('afterprint', () => setPrinting(false))
  if (typeof matchMedia === 'function') matchMedia('print').addEventListener?.('change', (e) => setPrinting(e.matches))
}

const matches = (query: string): boolean => {
  if (printing && shown.has(query)) return shown.get(query)!
  const v = live(query)
  if (!printing) shown.set(query, v)
  return v
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof matchMedia !== 'function') return () => {}
      const mql = matchMedia(query)
      const change = () => { if (!printing) onChange() }
      mql.addEventListener?.('change', change)
      resync.add(onChange)
      return () => { mql.removeEventListener?.('change', change); resync.delete(onChange) }
    },
    () => matches(query),
    () => true,
  )
}

/** The breakpoint above which the page header shows its own title row (below it, the shell's phone bar does). */
export const DESKTOP_HEADER_QUERY = '(min-width: 48rem)'
