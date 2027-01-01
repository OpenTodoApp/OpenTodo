// The quick add panel's content (add-row-c D7), loaded with the first q on a page without a list
// (web/bundle-budget.json): the list's own row, with the page's context.
import { useLabels, useProjects } from '../lib/localData'
import { formatDate, logicalToday } from '../lib/dates'
import { t } from '../lib/i18n'
import { QuickAdd, type QuickAddInput } from './QuickAdd'
import { addFromBar } from './palette/addFromBar'
import type { Route } from './router'

const CALENDAR = new Set<Route['view']>(['day', 'week', 'month', 'quarter', 'plan'])

/** The day a task from the panel is due on: the one asked for, else the calendar's, else none. */
function dayOf(route: Route, day: string | undefined): string | null {
  return day ?? (CALENDAR.has(route.view) ? ('date' in route && typeof route.date === 'string' ? route.date : logicalToday()) : null)
}

/** The page's context on a task added from the panel; what the line says wins. */
function withContext(input: QuickAddInput, route: Route, day: string | undefined): QuickAddInput {
  const out = { ...input }
  const date = dayOf(route, day)
  if (date && !out.due && !out.start && !out.deadline) out.due = { date }
  if (route.view === 'people' && 'id' in route && route.id && !out.person_id) out.person_id = route.id
  return out
}

export default function QuickAddPanelView({ route, day, onClose }: { route: Route; day?: string; onClose: () => void }) {
  const projects = useProjects(), labels = useLabels()
  const date = dayOf(route, day)
  const placeholder = date ? t('Add a task for {day}…', { day: date === logicalToday() ? t('today') : formatDate(date, 'long') }) : route.view === 'people' && 'id' in route && route.id ? t('Add a task about this person…') : t('Add a task to your Inbox…')
  return (
    <div className="quick-add-panel-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) onClose() }}>
      <div className="quick-add-panel" role="dialog" aria-modal="true" aria-label={t('Add a task')} data-quick-add-panel>
        <QuickAdd autoFocus suggestions hideHint label={t('Add a task')} placeholder={placeholder} projects={projects} labels={labels}
          onAdd={async (input) => { await addFromBar(withContext(input, route, day), route) }} />
      </div>
    </div>
  )
}
