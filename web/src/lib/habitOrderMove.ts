// Moving a habit within its part of the day (OpenSpec change habit-own-order, design
// D2, D3): one undoable op on the settings row, applied locally first, so it works
// offline and converges as one last-writer-wins value; no habit row changes.
import { habitRank } from './habitOrder'
import { t } from './i18n'
import { applyBatch } from './undo'
import { USER_PREFS_ID } from './userPrefs'
import { MAX_VIEW_ORDER } from './viewOrder'

/**
 * The stored list after moving `id` to `to` (an index in `part`, the part's ids as shown)
 * (D2): the part's ids from the top down to the moved one, or to the last one placed before,
 * in their new order, then the other parts' placed ids as they were. Ids that are not in
 * `known` (deleted or unknown habits) are dropped. Null when nothing moves.
 */
export function planHabitOrder(stored: unknown, part: readonly string[], id: string, to: number, known: ReadonlySet<string>): string[] | null {
  const from = part.indexOf(id)
  if (from < 0 || to < 0 || to >= part.length || to === from) return null
  const seq = part.filter((x) => x !== id)
  seq.splice(to, 0, id)
  const rank = habitRank(stored)
  let end = to
  seq.forEach((x, i) => { if (rank.has(x) && i > end) end = i })
  const placed = seq.slice(0, end + 1)
  const inPart = new Set(part)
  const others = [...rank.keys()].filter((x) => !inPart.has(x) && known.has(x))
  return [...placed, ...others].slice(0, MAX_VIEW_ORDER)
}

/** Move a habit one place (`step` -1 up, 1 down) or to an index within its part, as one undoable op. */
export async function moveHabit(stored: unknown, part: readonly string[], id: string, to: number, known: ReadonlySet<string>) {
  const next = planHabitOrder(stored, part, id, to, known)
  if (!next) return null
  const label = t('Order changed')
  const entry = await applyBatch([{ entity: 'user_prefs', entityId: USER_PREFS_ID, patch: { habits_manual_order: next }, base: { habits_manual_order: [] } }], { source: 'action', label })
  return { entry, label }
}
