// Projects kept out of Anytime (OpenSpec change keep-project-out-of-anytime): a list to
// keep, such as the shopping, whose items never get a date. A project's own field, or that
// of a project above it, leaves its tasks out. Derived from synced rows, never written on
// the sub-projects. The Go twin is internal/inbox (OutOfAnytime); both run
// web/src/lib/anytimeProjects.vectors.json.
import type { Project } from './types'

type Row = Pick<Project, 'id' | 'parent_id' | 'out_of_anytime' | 'deleted_at'>

/** The nearest project that keeps `id` out of Anytime: itself, or a live one above it; undefined while Anytime shows it. */
function decidingProject<P extends Row>(id: string, byId: ReadonlyMap<string, P>): P | undefined {
  const seen = new Set<string>()
  for (let cur: string | null = id; cur && !seen.has(cur);) {
    seen.add(cur)
    const p = byId.get(cur)
    if (!p || p.deleted_at) return undefined
    if (p.out_of_anytime) return p
    cur = p.parent_id ?? null
  }
  return undefined
}

/** The ids of the projects whose tasks Anytime leaves out. */
export function outOfAnytime(projects: readonly Row[]): ReadonlySet<string> {
  const out = new Set<string>()
  if (!projects.some((p) => p.out_of_anytime)) return out
  const byId = new Map(projects.map((p) => [p.id, p]))
  for (const p of projects) if (decidingProject(p.id, byId)) out.add(p.id)
  return out
}

/** The project above `project` that keeps it out of Anytime, when its own field does not. */
export function anytimeDecidedBy(project: Project, projects: readonly Project[]): Project | undefined {
  if (project.out_of_anytime || !project.parent_id) return undefined
  return decidingProject(project.parent_id, new Map(projects.map((p) => [p.id, p])))
}
