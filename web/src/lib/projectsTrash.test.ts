// Several projects to the Trash at once (OpenSpec change trash-several-projects).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { createProject, createTask, resetDeviceId } from './ops'
import { trashPlan, trashProjectsUndoable } from './projectsTrash'
import { storeMemberships, setCurrentUserId } from './sharing'
import { undoBatch } from './undo'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  await setCurrentUserId('me')
})

describe('trashPlan and trashProjectsUndoable', () => {
  it('takes the sub-projects down to a shared one, which stays with its own and moves up, counts open tasks, and undoes as one step', async () => {
    const home = await createProject({ name: 'Home' })
    const garden = await createProject({ name: 'Garden', parent_id: home })
    const club = await createProject({ name: 'Club', parent_id: garden })
    const beds = await createProject({ name: 'Beds', parent_id: club })
    await storeMemberships([{ projectId: club, role: 'owner', ownerId: 'me', members: [{ userId: 'me', email: 'm@example.com', name: 'M', role: 'owner' }, { userId: 'ana', email: 'a@example.com', name: 'A', role: 'editor' }] }] as never)
    await createTask({ title: 'Weed', project_id: garden })
    await createTask({ title: 'Paint', project_id: home })
    const plan = await trashPlan([home])
    expect(new Set(plan.ids)).toEqual(new Set([home, garden]))
    expect(plan.open).toBe(2)
    const r = await trashProjectsUndoable(plan, 1)
    expect(r.label).toBe('Moved 1 project to the Trash')
    for (const id of [home, garden]) expect((await db.projects.get(id))?.deleted_at).toBeTruthy()
    expect((await db.projects.get(beds))?.deleted_at).toBeFalsy()
    // The shared sub-project stays and moves up to the nearest ancestor that stays: the top level.
    expect((await db.projects.get(club))?.deleted_at).toBeFalsy()
    expect((await db.projects.get(club))?.parent_id ?? null).toBeNull()
    await undoBatch(r.entry!.id)
    for (const id of [home, garden]) expect((await db.projects.get(id))?.deleted_at ?? null).toBeNull()
    expect((await db.projects.get(club))?.parent_id).toBe(garden)
  })
})
