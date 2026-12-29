// The link between a task and a saved person (OpenSpec change people, design D1):
// one row per pair, whichever device writes it. Loaded with the first screen, so
// it holds only what every write needs; the rules of who and when are in persons.ts.
import { db } from './db'
import { nameId } from './ids'
import type { Change } from './ops'
import type { PersonLink } from './types'

/** The change that puts a task in a person's group; a waiting link keeps the name, a day link which day (people-day-reminders D1). */
export function linkChange(personId: string, taskId: string, role: PersonLink['role'], name = '', now = Date.now()): Change {
  return {
    entity: 'person_link', entityId: nameId('person-link', `${personId}:${taskId}`),
    patch: { person_id: personId, task_id: taskId, role, name: role === 'waiting' || role === 'day' ? name : '', created_at: now, deleted_at: null },
  }
}

/**
 * The batch with the people of every copied task moved to its copy: a task that
 * changes sharing scope gets a new id (copyTasks), and its links name the old one.
 */
export async function withPersonLinks<C extends { entity: string; entityId: string; copyOf?: string }>(changes: C[]): Promise<(C | Change & { create?: boolean })[]> {
  const copies = new Map(changes.flatMap((c) => (c.copyOf ? [[c.copyOf, c.entityId]] : [])))
  if (!copies.size) return changes
  const links = (await db.personLinks.where('task_id').anyOf([...copies.keys()]).toArray()).filter((l) => !l.deleted_at && l.person_id && l.task_id)
  return [
    ...changes.map((c) => ({ ...c, copyOf: undefined })),
    ...links.flatMap((l) => [
      // A name this device cannot read stays behind: the task's own name finds the person.
      { ...linkChange(l.person_id!, copies.get(l.task_id!)!, l.role, l._e2ee?.raw?.name ? '' : l.name, l.created_at ?? undefined), create: true },
      { entity: 'person_link' as const, entityId: l.id, patch: { deleted_at: Date.now() } },
    ]),
  ]
}
