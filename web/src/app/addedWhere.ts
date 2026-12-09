// Where a task added in the Inbox went when its line scheduled it (OpenSpec change
// inbox-means-unplaced, design D5; web-app "Standard views"): a scheduled task is
// not an Inbox task, so quick add says where it is instead of it silently not
// appearing. The same words name where a task scheduled from the Inbox went
// (inbox-scheduled-held D3). Pure: the caller shows the words and opens the view.
import { formatDate, formatDateHeading, localDueOf, type ResolvedDateTime } from '../lib/dates'
import { t } from '../lib/i18n'
import { isInboxTask } from '../lib/inbox'
import type { Task } from '../lib/types'
import { inToday } from '../lib/views'

export interface AddedWhere {
  label: string
  view: 'today' | 'upcoming' | 'someday'
}

type Where =
  | { kind: 'someday' | 'today'; view: AddedWhere['view'] }
  | { kind: 'day'; day: string; view: 'upcoming' }
  | { kind: 'starts'; date: string; view: 'upcoming' }

/** The view an unplaced, scheduled task is listed in, and the words for it; null when it has no such place (a time sector). */
function whereOf(task: Task, today: string, prefs: ResolvedDateTime): Where | null {
  if (task.start === 'someday' && !task.due) return { kind: 'someday', view: 'someday' }
  if (inToday(task, today)) return { kind: 'today', view: 'today' }
  if (task.due) return { kind: 'day', day: formatDateHeading(localDueOf(task.due).date, today, prefs), view: 'upcoming' }
  if (task.start) return { kind: 'starts', date: formatDate(task.start, 'compact', prefs), view: 'upcoming' }
  return null
}

/** What to announce for a task created in the Inbox, or null when it is listed there. */
export function addedWhere(task: Task, today: string, prefs: ResolvedDateTime): AddedWhere | null {
  if (isInboxTask(task) || task.project_id !== null) return null
  const where = whereOf(task, today, prefs)
  if (!where) return null
  switch (where.kind) {
    case 'someday': return { label: t('Added to Someday'), view: 'someday' }
    case 'today': return { label: t('Added to Today'), view: 'today' }
    case 'day': return { label: t('Added to {day}', { day: where.day }), view: 'upcoming' }
    case 'starts': return { label: t('Added to Upcoming, starts {date}', { date: where.date }), view: 'upcoming' }
  }
}

/**
 * The toast for tasks scheduled out of the Inbox (inbox-scheduled-held D3): "Moved to
 * Friday", "Moved to Upcoming, starts 12 Dec", "3 tasks moved to Friday", or "3 tasks
 * scheduled" when they went to different places; null when one has no place to name.
 */
export function movedWhere(tasks: readonly Task[], today: string, prefs: ResolvedDateTime): AddedWhere | null {
  const all = tasks.map((task) => whereOf(task, today, prefs))
  if (!all.length || all.some((w) => !w)) return null
  const first = all[0]!
  const target = (w: Where) => (w.kind === 'someday' ? t('Someday') : w.kind === 'today' ? t('Today') : w.kind === 'day' ? w.day : null)
  if (tasks.length === 1) {
    if (first.kind === 'starts') return { label: t('Moved to Upcoming, starts {date}', { date: first.date }), view: 'upcoming' }
    return { label: first.kind === 'someday' ? t('Moved to Someday') : t('Moved to {target}', { target: target(first)! }), view: first.view }
  }
  const name = target(first)
  if (name && all.every((w) => target(w!) === name)) return { label: t('{n, plural, one {# task moved to {target}} other {# tasks moved to {target}}}', { n: tasks.length, target: name }), view: first.view }
  const view = all.every((w) => w!.view === first.view) ? first.view : 'upcoming'
  return { label: t('{n, plural, one {# task scheduled} other {# tasks scheduled}}', { n: tasks.length }), view }
}
