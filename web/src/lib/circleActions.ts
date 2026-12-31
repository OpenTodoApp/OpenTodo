// What a person writes about their circles (OpenSpec change people-in-touch, design D1):
// who is in one is stored on the person, so saving a circle is one step of undo history.
import { OP_DEFAULTS } from '../generated/opSchema'
import { db } from './db'
import { t } from './i18n'
import { uuid } from './ids'
import type { Change } from './ops'
import { planMove } from './ordering'
import { inCircle } from './touch'
import type { Circle, Person } from './types'
import { apply, type UndoableResult } from './undoActions'

export const MAX_CIRCLE_NAME = 80

export interface CircleInput {
  name: string
  color: string
  /** The rhythm in days, 0 for none. */
  every: number
  members: ReadonlySet<string>
  /** Its conditions when it fills itself, else empty; who was chosen before stays so. */
  rule?: string
}

/** The change that puts a person in a circle, `instead` of another, or takes them out; circles since deleted go with it. */
export async function membership(person: Person, circle: string, on: boolean, instead?: string): Promise<Change> {
  const ids = (person.circle_ids ?? []).filter((id) => id !== circle && id !== instead)
  const gone = await db.circles.bulkGet(ids)
  const rest = ids.filter((_, i) => !gone[i]?.deleted_at)
  return { entity: 'person', entityId: person.id, patch: { circle_ids: on ? [...rest, circle] : rest } }
}

/** Makes a circle, or saves what changed in one, with who is in it. */
export async function saveCircle(circle: Circle | null, input: CircleInput, people: readonly Person[]): Promise<UndoableResult & { id: string }> {
  const now = Date.now()
  const id = circle?.id ?? uuid()
  const name = input.name.trim()
  const next = { name, color: input.color, every: input.rule ? 0 : input.every, rule: input.rule ?? '' }
  const patch: Record<string, unknown> = circle
    ? Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== (circle[k as keyof typeof next] ?? OP_DEFAULTS.circle[k as keyof typeof next])))
    : { ...next, position: now, created_at: now }
  const moved = await Promise.all((input.rule ? [] : people).filter((p) => input.members.has(p.id) !== inCircle(p, { id })).map((p) => membership(p, id, input.members.has(p.id))))
  const changes: Change[] = [...(Object.keys(patch).length ? [{ entity: 'circle' as const, entityId: id, patch }] : []), ...moved]
  if (!changes.length) return { entry: null, label: '', id }
  return { ...await apply(changes, circle ? t('{name} updated', { name }) : t('{name} added', { name })), id }
}

/** Deletes the circle; its people stay. */
export const deleteCircle = (circle: Circle): Promise<UndoableResult> =>
  apply([{ entity: 'circle', entityId: circle.id, patch: { deleted_at: Date.now() } }], t('{name} deleted', { name: circle.name }))

/** Puts a person in a circle, `instead` of another, or takes them out. */
export const setInCircle = async (person: Person, circle: Circle, on: boolean, instead?: string): Promise<UndoableResult> =>
  apply([await membership(person, circle.id, on, instead)], on ? t('{name} added to {circle}', { name: person.name, circle: circle.name }) : t('{name} removed from {circle}', { name: person.name, circle: circle.name }))

/**
 * Moves a circle one place up or down among the live circles (#3935), as one step of
 * undo history; null at the end it moves towards.
 */
export async function moveCircle(circles: readonly Circle[], id: string, by: -1 | 1): Promise<UndoableResult | null> {
  const list = circles.map((c) => ({ ...c, position: c.position ?? 0 }))
  const at = list.findIndex((c) => c.id === id)
  const other = list[at + by]
  if (at < 0 || !other) return null
  const moves = planMove(list, id, by < 0 ? { before: other.id } : { after: other.id })
  if (!moves?.length) return null
  const name = list[at].name
  return apply(moves.map((m) => ({ entity: 'circle' as const, entityId: m.id, patch: { position: m.position } })), t('{name} updated', { name }))
}
