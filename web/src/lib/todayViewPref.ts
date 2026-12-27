// Today also shows a saved view (GitHub issue #3273, OpenSpec change today-also-shows):
// the account's choice is the synced `user_prefs.today_view`, a view id or '' for none.
import { mutate } from './ops'
import type { Task, UserPrefs, View } from './types'
import { USER_PREFS_ID } from './userPrefs'
import { isDashboard, runView, type ViewContext } from './views'

/** The chosen list view among the live ones; none when unset, deleted or a dashboard. */
export function todayViewOf(row: Pick<UserPrefs, 'today_view'> | null | undefined, views: readonly View[]): View | null {
  const id = row?.today_view
  if (!id) return null
  return views.find((v) => v.id === id && !v.deleted_at && !isDashboard(v)) ?? null
}

/** Chooses for the account as one synced op; works offline. */
export function setTodayView(id: string): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { today_view: id })
}

/** The open tasks of the view the account chose, none without one (the widgets' Today). */
export function pickedForToday(row: Pick<UserPrefs, 'today_view'> | null | undefined, views: readonly View[], ctx: ViewContext): Task[] {
  const view = todayViewOf(row, views)
  return view ? todayViewTasks(view, ctx) : []
}

/** The view's open tasks in its own order and grouping, flattened; none when its query does not compile. */
export function todayViewTasks(view: View, ctx: ViewContext): Task[] {
  const r = runView(view, ctx)
  return r.ok ? r.groups.flatMap((g) => g.tasks).filter((task) => !task.completed_at) : []
}
