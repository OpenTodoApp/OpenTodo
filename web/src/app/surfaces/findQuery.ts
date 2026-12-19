// The `find` query of the version 2 channel (OpenSpec change app-intents-engine, design D1):
// Siri's "Find tasks" and the task entities of "Complete task" and "Reschedule task" ask the
// web app, which answers from its local data, offline and on an encrypted account while it is
// unlocked. A pure function over the rows the app holds; the app reads nothing else for it.
import type { ShellFindQuery, ShellFound, ShellFoundTask } from '../../generated/bridge'
import { localDueOf } from '../../lib/dates'
import { normalizeText } from '../../lib/noteSearch'
import type { Project, Task } from '../../lib/types'

/** The most tasks one answer carries. */
export const FIND_MAX = 20

const words = (s: string | undefined) => normalizeText(s ?? '').replace(/\s+/g, ' ').trim()

/**
 * The open tasks the query names, by due day (undated last) then title: the title holds
 * `text`, the project's name holds `project`, the local due day is `due`. A query that names
 * nothing finds nothing. Tasks of archived or deleted projects are left out.
 */
export function findTasks(q: ShellFindQuery, tasks: readonly Task[], projects: readonly Project[], locked: boolean): ShellFound {
  if (locked) return { tasks: [], locked: true }
  const text = words(q.text)
  const project = words(q.project)
  if (!text && !project && !q.due) return { tasks: [] }
  const byId = new Map(projects.map((p) => [p.id, p]))
  const found: ShellFoundTask[] = []
  for (const t of tasks) {
    if (t.completed_at || t.deleted_at) continue
    const p = t.project_id ? byId.get(t.project_id) : undefined
    if (t.project_id && (!p || p.archived || p.deleted_at)) continue
    if (project && !(p && words(p.name).includes(project))) continue
    const due = localDueOf(t.due)?.date
    if (q.due && due !== q.due) continue
    if (text && !words(t.title).includes(text)) continue
    found.push({ id: t.id, title: t.title, ...(p ? { project: p.name.slice(0, 200) } : {}), ...(due ? { due } : {}) })
  }
  found.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.title.localeCompare(b.title))
  return { tasks: found.slice(0, FIND_MAX) }
}
