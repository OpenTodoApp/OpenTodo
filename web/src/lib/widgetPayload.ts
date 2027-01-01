import type { ShellWidgetData, ShellWidgetSlice } from '../generated/bridge'

/** WidgetStore's limit on one publication, in UTF-16 units as both sides measure it. */
const WIDGET_LIMIT = 512 * 1024

/**
 * The publication within WidgetStore's limit. The workspace lists give up rows first, so
 * the other widgets keep theirs; only if that is not enough does every list keep fewer
 * rows. Counts and links always stay.
 */
export function widgetJson(data: ShellWidgetData, limit = WIDGET_LIMIT): string {
  let json = JSON.stringify(data)
  const lists = data.workspaceLists
  if (!lists || json.length <= limit) return json
  for (const rows of [10, 5, 2, 1, 0]) {
    const cut = (slice: ShellWidgetSlice): ShellWidgetSlice => ({ count: slice.count, tasks: slice.tasks.slice(0, rows) })
    json = JSON.stringify({ ...data, workspaceLists: lists.map((w) => ({ ...w, today: cut(w.today), inbox: cut(w.inbox) })) })
    if (json.length <= limit) return json
  }
  for (const rows of [10, 5, 2, 1, 0]) {
    json = JSON.stringify(data, (key, value: unknown) => key === 'tasks' && Array.isArray(value) ? value.slice(0, rows) : value)
    if (json.length <= limit) return json
  }
  return json
}
