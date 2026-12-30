// The same change to several people (OpenSpec change people-in-bulk, design D1): each is one
// batch, so one Undo takes it back for all of them.
import { membership } from './circleActions'
import { followDays } from './dayReminders'
import { t } from './i18n'
import { inCircle } from './touch'
import type { Change } from './ops'
import type { Circle, Person } from './types'
import { apply, type UndoableResult } from './undoActions'

const updated = (n: number) => t('{n, plural, one {# person updated} other {# people updated}}', { n })

const many = async (changes: Change[], label: string): Promise<UndoableResult> => (changes.length ? apply(changes, label) : { entry: null, label: '' })

/** Puts them all in a circle, or takes them all out; who is there already is left alone. */
export async function setAllInCircle(people: readonly Person[], circle: Circle, on: boolean): Promise<UndoableResult> {
  const moved = people.filter((p) => inCircle(p, circle) !== on)
  return many(await Promise.all(moved.map((p) => membership(p, circle.id, on))), `${circle.name} · ${updated(moved.length)}`)
}

/** How often to hear from them all, in days: 0 for never, null for as their circles. */
export function setAllRhythm(people: readonly Person[], every: number | null): Promise<UndoableResult> {
  const other = people.filter((p) => (p.every ?? null) !== every)
  return many(other.map((p) => ({ entity: 'person', entityId: p.id, patch: { every } })), updated(other.length))
}

/** Takes them all out of the lists, with the reminders of their days, as archiving one does. */
export async function archivePeople(people: readonly Person[]): Promise<UndoableResult> {
  const here = people.filter((p) => !p.archived)
  const changes = await Promise.all(here.map(async (p): Promise<Change[]> => [{ entity: 'person', entityId: p.id, patch: { archived: true } }, ...await followDays(p, { archived: true })]))
  return many(changes.flat(), t('{n, plural, one {# person archived} other {# people archived}}', { n: here.length }))
}
