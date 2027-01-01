// Making two saved people one (OpenSpec change people-merge, D2): their tasks, ties, days in touch and links
// in notes go with them, as one step of undo history.
import { db } from './db'
import { movedHistory } from './personHistory'
import { t } from './i18n'
import type { Change } from './ops'
import { waitingOn } from './people'
import { mergedPerson } from './peopleMerge'
import { tieChange } from './personActions'
import { linkChange } from './personLinks'
import { Persons } from './persons'
import { turnTie } from './ties'
import type { Person } from './types'
import { apply, type UndoableResult } from './undoActions'

/** The links of `other`'s tasks, now `keep`'s; a task already with `keep` stays in the group it is in. */
async function moveLinks(keep: Person, other: Person, now: number): Promise<Change[]> {
  const [people, links, waits] = await Promise.all([db.people.toArray(), db.personLinks.toArray(), db.tasks.filter((x) => !!x.waiting_on && !x.deleted_at).toArray()])
  const persons = new Persons(people, links)
  const waitsOn = (id: string) => new Map(waits.flatMap((task) => (persons.waitingFor(task)?.id === id ? [[task.id, waitingOn(task)!]] : [])))
  const [theirs, mine] = [waitsOn(other.id), waitsOn(keep.id)]
  const live = links.filter((l) => !l.deleted_at && l.task_id)
  const has = new Set([...mine.keys(), ...live.filter((l) => l.person_id === keep.id && l.role !== 'waiting').map((l) => l.task_id!)])
  const gone = live.filter((l) => l.person_id === other.id)
  return [
    ...[...theirs].map(([task, name]) => linkChange(keep.id, task, 'waiting', name, now)),
    ...gone.filter((l) => l.role !== 'waiting' && !theirs.has(l.task_id!) && !has.has(l.task_id!)).map((l) => linkChange(keep.id, l.task_id!, l.role, l.name, l.created_at ?? now)),
    ...gone.map((l): Change => ({ entity: 'person_link', entityId: l.id, patch: { deleted_at: now } })),
  ]
}

/** What people are to `other`, now to `keep`; a tie `keep` already has with them stays as it is. */
async function moveTies(keep: Person, other: Person, now: number): Promise<Change[]> {
  const ties = (await db.personTies.toArray()).filter((x) => !x.deleted_at && x.kind && !x._e2ee?.raw?.kind)
  const far = (x: (typeof ties)[number], id: string) => (x.person_id === id ? x.other_id : x.other_id === id ? x.person_id : '') ?? ''
  const mine = new Set(ties.map((x) => far(x, keep.id)))
  return ties.flatMap((x) => {
    const who = far(x, other.id)
    if (!who) return []
    const gone: Change = { entity: 'person_tie', entityId: x.id, patch: { deleted_at: now } }
    return who === keep.id || mine.has(who) ? [gone] : [gone, tieChange(keep.id, who, x.person_id === other.id ? x.kind! : turnTie(x.kind!), now)]
  })
}

/** Makes `other` part of `keep`, or null when the two together are more than one person holds. */
export async function mergePeople(keep: Person, other: Person): Promise<UndoableResult | null> {
  const next = mergedPerson(keep, other)
  if (!next) return null
  const now = Date.now()
  const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(keep[k as keyof Person])))
  return apply([
    { entity: 'person', entityId: keep.id, patch },
    { entity: 'person', entityId: other.id, patch: { deleted_at: now } },
    ...await moveLinks(keep, other, now), ...await moveTies(keep, other, now), ...movedHistory(keep, other, await db.personTouches.toArray(), now),
  ], t('{a} and {b} merged', { a: keep.name, b: other.name }))
}

/** Remembers that the two are different people, so that nothing asks again (D1). */
export const differentPeople = (a: Person, b: Person): Promise<UndoableResult> =>
  apply([{ entity: 'person', entityId: a.id, patch: { distinct_ids: [...(a.distinct_ids ?? []).filter((id) => id !== b.id), b.id].slice(-50) } }], t('{a} and {b} are different people', { a: a.name, b: b.name }))
