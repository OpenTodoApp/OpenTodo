// Move a section, with its tasks, to another project (move-section-to-project, #3119):
// one batch with one Undo; completed tasks and subtasks go too; a subtask whose parent
// stays stays; nothing moves into or out of a shared project.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { completeTask, createProject, createTask, resetDeviceId } from './ops'
import { createSection, planMoveSection } from './sections'
import { setCurrentUserId } from './sharing'
import { redoBatch, undoBatch } from './undo'
import { sectionToProjectUndoable } from './undoActions'

let n = 0
beforeEach(async () => {
  useDatabase(`section-to-project-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})

async function batches(): Promise<number> {
  return new Set((await db.outbox.toArray()).map((o) => `${o.ts}|${o.device}`)).size
}

describe('sectionToProjectUndoable', () => {
  it('moves the section to the end of the project with its tasks and subtasks, as one Undo step', async () => {
    const home = await createProject({ name: 'Home' })
    const garden = await createProject({ name: 'Garden' })
    const existing = await createSection(garden, 'Spring')
    const sid = await createSection(home, 'Outside')
    const other = await createSection(home, 'Kitchen')
    const a = await createTask({ title: 'Mow', project_id: home, section_id: sid })
    const sub = await createTask({ title: 'Sharpen the blade', project_id: home, parent_id: a })
    const done = await createTask({ title: 'Rake', project_id: home, section_id: sid })
    await completeTask(done)
    const stay = await createTask({ title: 'Dishes', project_id: home, section_id: other })
    // A subtask filed under the section whose parent stays behind stays with its parent.
    const stray = await createTask({ title: 'Dry', project_id: home, parent_id: stay, section_id: sid })
    await db.outbox.clear()

    const r = await sectionToProjectUndoable(sid, garden, 'Garden')
    expect(r.label).toBe('Moved to Garden')
    expect(await batches()).toBe(1)
    const s = await db.sections.get(sid)
    expect(s?.project_id).toBe(garden)
    expect(s!.position).toBeGreaterThan((await db.sections.get(existing))!.position)
    const moved = await db.tasks.bulkGet([a, sub, done])
    expect(moved.map((tk) => tk?.project_id)).toEqual([garden, garden, garden])
    expect(moved[0]?.section_id).toBe(sid)
    expect(moved[1]?.parent_id).toBe(a)
    expect((await db.tasks.bulkGet([stay, stray])).map((tk) => tk?.project_id)).toEqual([home, home])

    await undoBatch(r.entry!.id)
    expect((await db.sections.get(sid))?.project_id).toBe(home)
    expect((await db.tasks.bulkGet([a, sub, done])).map((tk) => tk?.project_id)).toEqual([home, home, home])
    await redoBatch(r.entry!.id)
    expect((await db.tasks.get(sub))?.project_id).toBe(garden)
  })

  it('writes nothing for the same project, an archived target or a shared project', async () => {
    const home = await createProject({ name: 'Home' })
    const team = await createProject({ name: 'Team' })
    const old = await createProject({ name: 'Old' })
    await db.projects.update(old, { archived: true })
    const sid = await createSection(home, 'Outside')
    expect(await planMoveSection(sid, home)).toEqual([])
    expect(await planMoveSection(sid, old)).toEqual([])
    await db.memberships.put({ projectId: team, role: 'owner', ownerId: 'u1', members: [] })
    expect(await planMoveSection(sid, team)).toEqual([])
    const shared = await createSection(team, 'Backlog')
    expect(await planMoveSection(shared, home)).toEqual([])
    const r = await sectionToProjectUndoable(sid, team, 'Team')
    expect(r.entry).toBeNull()
  })
})
