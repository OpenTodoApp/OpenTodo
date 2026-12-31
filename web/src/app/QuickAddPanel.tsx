// The quick add panel (add-row-c D7): on a computer, a page that has no list of its own (not Settings)
// offers the list's own row in a small panel near the top, opened by q or the sidebar's Add task,
// with the page's context: the calendar's day as the due date, a person's page as the person.
import { useEffect, useRef, useState } from 'react'
import { useLabels, useProjects } from '../lib/localData'
import { formatDate, logicalToday } from '../lib/dates'
import { t } from '../lib/i18n'
import { useMediaQuery } from '../ui'
import { QuickAdd, type QuickAddInput } from './QuickAdd'
import { addFromBar } from './palette/addFromBar'
import { useRoute, type Route } from './router'

const CALENDAR = new Set<Route['view']>(['day', 'week', 'month', 'quarter', 'plan'])
const opener: { current: ((day?: string) => boolean) | null } = { current: null } // set while the panel is mounted and allowed
/** Opens the panel where the page allows it; false where it does not (settings, a phone). */
export function openQuickAddPanel(day?: string): boolean {
  return opener.current?.(day) ?? false
}

/** The day a task from the panel is due on: the one asked for, else the calendar's, else none. */
function dayOf(route: Route, day: string | undefined): string | null {
  return day ?? (CALENDAR.has(route.view) ? ('date' in route && typeof route.date === 'string' ? route.date : logicalToday()) : null)
}

/** The page's context on a task added from the panel; what the line says wins. @internal */
export function withContext(input: QuickAddInput, route: Route, day: string | undefined): QuickAddInput {
  const out = { ...input }
  const date = dayOf(route, day)
  if (date && !out.due && !out.start && !out.deadline) out.due = { date }
  if (route.view === 'people' && 'id' in route && route.id && !out.person_id) out.person_id = route.id
  return out
}

export function QuickAddPanel() {
  const route = useRoute()
  const wide = useMediaQuery('(min-width: 48rem)')
  const [open, setOpen] = useState<{ day?: string } | null>(null)
  const back = useRef<HTMLElement | null>(null) // where focus was, to return to on close
  const projects = useProjects(), labels = useLabels()
  const allowed = wide && route.view !== 'settings'
  useEffect(() => {
    if (!allowed) return
    opener.current = (day) => { back.current = document.activeElement as HTMLElement | null; setOpen({ day }); return true }
    return () => { opener.current = null }
  }, [allowed])
  useEffect(() => { setOpen(null) }, [route])
  const close = () => { setOpen(null); back.current?.focus?.() }
  if (!open || !allowed) return null
  const day = open.day, date = dayOf(route, day)
  const placeholder = date ? t('Add a task for {day}…', { day: date === logicalToday() ? t('today') : formatDate(date, 'long') }) : route.view === 'people' && 'id' in route && route.id ? t('Add a task about this person…') : t('Add a task to your Inbox…')
  return (
    <div className="quick-add-panel-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) close() }}>
      <div className="quick-add-panel" role="dialog" aria-modal="true" aria-label={t('Add a task')} data-quick-add-panel>
        <QuickAdd autoFocus suggestions hideHint label={t('Add a task')} placeholder={placeholder} projects={projects} labels={labels}
          onAdd={async (input) => { await addFromBar(withContext(input, route, day), route) }} />
      </div>
    </div>
  )
}
