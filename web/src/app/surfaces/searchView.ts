// The `search` view of the iPhone's native search (OpenSpec change native-search, D1, D2): the
// tasks whose title or notes match the text, as native rows built as a native list builds them,
// then the projects and labels whose names match. Matched with the command bar's matcher, so the
// two searches find the same tasks. A pure function over the rows the app holds.
import type { ShellSearchPlace, ShellSearchResults, ShellSearchWords } from '../../generated/bridge'
import { localDueOf } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { Label, Project, Task } from '../../lib/types'
import { match } from '../../ui/Combobox/match'
import { routePath } from '../router'
import { hueHex, rowView, type RowInput } from './listParts'

/** The most task rows one answer carries. */
export const SEARCH_TASKS = 30
/** The most projects and labels one answer carries. */
export const SEARCH_PLACES = 8

export const searchWords = (): ShellSearchWords => ({
  field: t('Search tasks, projects and labels'),
  cancel: t('Cancel'),
  none: t('No matches'),
  more: t('Search and commands'),
  undo: t('Undo'),
})

interface Hit<T> { item: T; tier: number; gaps: number }

const byHit = <T>(a: Hit<T>, b: Hit<T>) => b.tier - a.tier || a.gaps - b.gaps

/** The answer for `text`: nothing for an empty text, nothing but `locked` on a locked account. */
export function searchView(text: string, tasks: readonly Task[], projects: readonly Project[], labels: readonly Label[], input: RowInput, locked: boolean): ShellSearchResults {
  const words = searchWords()
  if (locked) return { tasks: [], places: [], words, locked: true }
  const q = text.trim()
  if (!q) return { tasks: [], places: [], words }
  const shown = new Map(projects.filter((p) => !p.deleted_at && !p.archived).map((p) => [p.id, p]))
  const found: Hit<Task>[] = []
  for (const task of tasks) {
    if (task.deleted_at) continue
    if (task.project_id && !shown.has(task.project_id)) continue
    const m = match(q, task.title)
    if (m.tier > 0) { found.push({ item: task, tier: m.tier, gaps: m.gaps }); continue }
    // A match in the notes alone comes after every match in a title.
    if (task.description && match(q, task.title, task.description.slice(0, 2000)).tier > 0) found.push({ item: task, tier: 0.5, gaps: 0 })
  }
  // Open tasks first, then the closer match, then the earlier day (undated last), then the title.
  const due = (x: Task) => localDueOf(x.due)?.date ?? '9999'
  found.sort((a, b) => Number(!!a.item.completed_at) - Number(!!b.item.completed_at) || byHit(a, b) || due(a.item).localeCompare(due(b.item)) || a.item.title.localeCompare(b.item.title))
  const places: Hit<ShellSearchPlace>[] = []
  for (const p of shown.values()) {
    const m = match(q, p.name)
    if (m.tier > 0) places.push({ item: { kind: 'project', name: p.name.slice(0, 200), route: routePath({ view: 'project', id: p.id }), ...color(p.color) }, tier: m.tier, gaps: m.gaps })
  }
  for (const l of labels) {
    if (l.deleted_at) continue
    const m = match(q, l.name)
    if (m.tier > 0) places.push({ item: { kind: 'label', name: l.name.slice(0, 200), route: routePath({ view: 'label', id: l.id }), ...color(l.color) }, tier: m.tier, gaps: m.gaps })
  }
  places.sort(byHit)
  return {
    tasks: found.slice(0, SEARCH_TASKS).map((h) => rowView({ task: h.item, depth: 0, parent: null, hasChildren: false, collapsed: false, breadcrumb: null }, { ...input, showProject: true })),
    places: places.slice(0, SEARCH_PLACES).map((h) => h.item),
    words,
  }
}

function color(c: string | null | undefined): { color?: string } {
  const hex = hueHex(c)
  return hex ? { color: hex } : {}
}
