// "A year of notes" (OpenSpec change notes-statistics, D1, D2): notes written per
// logical day over the heatmap's 53 weeks. Notes carry no author, so only notes that
// are surely the user's count: personal ones and those in a project that is not shared.
import { heatGrid, type Heatmap } from './dashboard'
import { currentDayStart, logicalDay } from './dates'

export interface NoteLike {
  title: string
  description: string
  project_id: string | null
  created_at: number
  deleted_at: number | null
  template?: boolean
}

export function notesHeatmap(notes: readonly NoteLike[], o: {
  today: string
  weekStart: number
  dayStart?: number
  /** Projects in the Trash: their notes do not count. */
  deletedProjects: ReadonlySet<string>
  /** Shared projects: whose notes cannot be told apart. */
  shared: ReadonlySet<string>
}): Heatmap {
  const dayStart = o.dayStart ?? currentDayStart()
  const perDay = new Map<string, number>()
  for (const n of notes) {
    if (n.deleted_at || n.template || !n.created_at) continue
    if (!n.title.trim() && !n.description.trim()) continue
    if (n.project_id && (o.deletedProjects.has(n.project_id) || o.shared.has(n.project_id))) continue
    const day = logicalDay(n.created_at, dayStart)
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }
  return heatGrid(o.today, o.weekStart, (d) => perDay.get(d) ?? 0)
}
