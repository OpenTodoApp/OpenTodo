// The quick add panel (add-row-c D7): on a computer, a page that has no list of its own (not Settings)
// offers the list's own row in a small panel near the top, opened by q or the sidebar's Add task,
// with the page's context: the calendar's day as the due date, a person's page as the person.
// Its content loads with the first open (QuickAddPanelView).
import { Suspense, useEffect, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { useMediaQuery } from '../ui'
import { useRoute } from './router'

const QuickAddPanelView = lazy(() => import('./QuickAddPanelView'))
const opener: { current: ((day?: string) => boolean) | null } = { current: null } // set while the panel is mounted and allowed
/** Opens the panel where the page allows it; false where it does not (settings, a phone). */
export function openQuickAddPanel(day?: string): boolean {
  return opener.current?.(day) ?? false
}

export function QuickAddPanel() {
  const route = useRoute()
  const wide = useMediaQuery('(min-width: 48rem)')
  const [open, setOpen] = useState<{ day?: string } | null>(null)
  const back = useRef<HTMLElement | null>(null) // where focus was, to return to on close
  const allowed = wide && route.view !== 'settings'
  useEffect(() => {
    if (!allowed) return
    opener.current = (day) => { back.current = document.activeElement as HTMLElement | null; setOpen({ day }); return true }
    return () => { opener.current = null }
  }, [allowed])
  useEffect(() => { setOpen(null) }, [route])
  if (!open || !allowed) return null
  return <Suspense fallback={null}><QuickAddPanelView route={route} day={open.day} onClose={() => { setOpen(null); back.current?.focus?.() }} /></Suspense>
}
