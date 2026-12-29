// The Completed view as a logbook (OpenSpec change `completed-date-filters`,
// design D4): completions newest first, grouped by the local day they happened,
// rendered a page at a time; or grouped by project (completed-view-review D2), by
// week or month, or not at all, oldest first when asked (completed-view-options).
// Pure; the view passes the viewer's `today`.
import { addDaysISO, currentDateTime, currentDayStart, formatDate, logicalDay, monthName, weekStartOf, type ResolvedDateTime } from './dates'
import type { Task } from './types'
import { t } from './i18n'

/** Completions rendered at first and added by each "Show more". */
export const LOGBOOK_PAGE = 100

export interface LogbookGroup {
  /** The local completion day, YYYY-MM-DD (by project: the group's newest completion day). */
  date: string
  /** Grouped by project (completed-view-review D2): the project's id, null for the Inbox; absent by day. */
  project?: string | null
  /** Day, then project (completed-by-day-and-project): the day's first project group, or a later one. */
  day?: 'start' | 'more'
  /** Grouped by week or month (`date` is its first day), or in one group (`none`); absent by day and by project. */
  period?: 'week' | 'month' | 'none'
  tasks: Task[]
}

/** "Today", "Yesterday", then the weekday and date, with the year outside the current year. */
export function logbookHeading(date: string, today: string, p: ResolvedDateTime = currentDateTime()): string {
  if (date === today) return t('Today')
  if (date === addDaysISO(today, -1)) return t('Yesterday')
  return formatDate(date, date.slice(0, 4) === today.slice(0, 4) ? 'heading' : 'long', p, today)
}

/** A week's or a month's heading (completed-view-options D2): "This week", "Last week", "Week of …"; "This month", "Last month", the month. */
export function periodHeading(by: 'week' | 'month', start: string, today: string, p: ResolvedDateTime = currentDateTime()): string {
  if (by === 'week') {
    const now = weekStartOf(today, p)
    if (start === now) return t('This week')
    if (start === addDaysISO(now, -7)) return t('Last week')
    return t('Week of {date}', { date: formatDate(start, start.slice(0, 4) === today.slice(0, 4) ? 'long' : 'compact', p, today) })
  }
  const month = today.slice(0, 7)
  if (start.slice(0, 7) === month) return t('This month')
  if (start.slice(0, 7) === addMonths(month, -1)) return t('Last month')
  return monthName(start, 'long', start.slice(0, 4) !== today.slice(0, 4))
}

/** `YYYY-MM` moved by `n` months. */
function addMonths(ym: string, n: number): string {
  const total = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`
}

/**
 * The first `limit` completed tasks, newest first (oldest first when asked), grouped
 * by local completion day, week or month, by project, or in one group (`none`).
 * `total` counts every completed, live task given.
 */
export function logbookGroups(tasks: readonly Task[], limit: number, by: 'day' | 'day-project' | 'week' | 'month' | 'project' | 'none' = 'day', order: 'newest' | 'oldest' = 'newest', p: ResolvedDateTime = currentDateTime()): { groups: LogbookGroup[]; total: number } {
  const sign = order === 'oldest' ? -1 : 1
  const done = tasks.filter((task) => task.completed_at !== null && !task.deleted_at)
    .sort((a, b) => sign * ((b.completed_at ?? 0) - (a.completed_at ?? 0)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const groups: LogbookGroup[] = []
  const shown = done.slice(0, Math.max(0, limit))
  if (by === 'project') {
    // One group per project, in the order of each project's first completion shown (D2).
    const byProject = new Map<string, LogbookGroup>()
    for (const tk of shown) {
      const key = tk.project_id ?? ''
      const g = byProject.get(key)
      if (g) g.tasks.push(tk)
      else {
        const group = { date: logicalDay(tk.completed_at!, currentDayStart()), project: tk.project_id ?? null, tasks: [tk] }
        byProject.set(key, group)
        groups.push(group)
      }
    }
    return { groups, total: done.length }
  }
  if (by === 'day-project') {
    // Each day, then its projects in the order of their first completion shown that day.
    let day = ''
    let inDay = new Map<string, LogbookGroup>()
    for (const tk of shown) {
      const date = logicalDay(tk.completed_at!, currentDayStart())
      if (date !== day) { day = date; inDay = new Map() }
      const key = tk.project_id ?? ''
      const g = inDay.get(key)
      if (g) g.tasks.push(tk)
      else {
        const group: LogbookGroup = { date, project: tk.project_id ?? null, tasks: [tk], day: inDay.size === 0 ? 'start' : 'more' }
        inDay.set(key, group)
        groups.push(group)
      }
    }
    return { groups, total: done.length }
  }
  if (by === 'none') return { groups: shown.length ? [{ date: '', period: 'none', tasks: shown }] : [], total: done.length }
  // By day, week or month: consecutive completions of the same period form one group.
  const keyOf = (date: string) => (by === 'week' ? weekStartOf(date, p) : by === 'month' ? `${date.slice(0, 7)}-01` : date)
  for (const tk of shown) {
    const date = keyOf(logicalDay(tk.completed_at!, currentDayStart()))
    const last = groups[groups.length - 1]
    if (last && last.date === date) last.tasks.push(tk)
    else groups.push(by === 'day' ? { date, tasks: [tk] } : { date, period: by, tasks: [tk] })
  }
  return { groups, total: done.length }
}
