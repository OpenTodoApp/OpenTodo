// The Goals sidebar's tree (goals "Sub-goals in the sidebar"): open goals under their
// open parent, folded per device. Pure, so the order and the folding are tested alone.
import { getMeta, setMeta } from './db'
import type { Goal } from './types'

/** Device-local meta key: the ids of the goals folded in the sidebar (never synced). */
export const FOLDED_GOALS_KEY = 'goals.sidebarFolded'

export interface GoalTreeRow {
  goal: Goal
  depth: number
  /** Has open sub-goals, so it shows a fold chevron. */
  parent: boolean
  folded: boolean
}

/**
 * The rows the sidebar draws, in the order of `open` within each level. A goal whose
 * parent is not open (completed, deleted or missing) is a root; a cycle is broken where
 * it is first reached. Rows under a folded goal are left out, except that the ancestors
 * of `reveal` (the open goal page) are shown unfolded, without changing what is stored.
 */
export function goalTreeRows(open: readonly Goal[], folded: ReadonlySet<string>, reveal?: string): GoalTreeRow[] {
  const byId = new Map(open.map((g) => [g.id, g]))
  const children = new Map<string, Goal[]>()
  for (const g of open) {
    if (!g.parent_id || !byId.has(g.parent_id) || g.parent_id === g.id) continue
    const list = children.get(g.parent_id) ?? []
    list.push(g)
    children.set(g.parent_id, list)
  }
  const revealed = new Set<string>()
  for (let id = reveal ? byId.get(reveal)?.parent_id : null; id && byId.has(id) && !revealed.has(id); id = byId.get(id)?.parent_id) revealed.add(id)

  const rows: GoalTreeRow[] = []
  const seen = new Set<string>()
  const walk = (g: Goal, depth: number, shown: boolean) => {
    if (seen.has(g.id)) return
    seen.add(g.id)
    const kids = (children.get(g.id) ?? []).filter((c) => !seen.has(c.id))
    const isFolded = kids.length > 0 && folded.has(g.id) && !revealed.has(g.id)
    if (shown) rows.push({ goal: g, depth, parent: kids.length > 0, folded: isFolded })
    for (const c of kids) walk(c, depth + 1, shown && !isFolded)
  }
  for (const g of open) if (!g.parent_id || !byId.has(g.parent_id) || g.parent_id === g.id) walk(g, 0, true)
  // Goals only reachable through a cycle: shown as roots so none disappears.
  for (const g of open) if (!seen.has(g.id)) walk(g, 0, true)
  return rows
}

/** Folds or unfolds one goal on this device; `force` sets the state. */
export async function toggleFoldedGoal(id: string, force?: boolean): Promise<void> {
  const set = new Set(await getMeta<string[]>(FOLDED_GOALS_KEY, []))
  if (force ?? !set.has(id)) set.add(id)
  else set.delete(id)
  await setMeta(FOLDED_GOALS_KEY, [...set])
}
