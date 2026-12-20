// A recurring checklist (OpenSpec change recurring-checklists): a repeating task that
// reopens its completed subtasks when it moves to its next occurrence.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { completeTask, createTask, getDeviceId, resetDeviceId, updateTask } from './ops'
import { completeUndoable } from './undoActions'
import { actOnOccurrenceUndoable } from './occurrenceActions'

let n = 0
beforeEach(async () => {
  useDatabase(`recurring-checklist-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const at = (iso: string) => Date.parse(`${iso}T10:00:00Z`)
const open = async (id: string) => (await db.tasks.get(id))?.completed_at === null

async function checklist(reopen: boolean) {
  const id = await createTask({ title: 'Weekly review', due: { date: '2026-11-02' }, recurrence: 'every week' })
  if (reopen) await updateTask(id, { reopen_subtasks: true })
  const inbox = await createTask({ title: 'Empty the inbox', parent_id: id })
  const plan = await createTask({ title: 'Plan the week', parent_id: id })
  const water = await createTask({ title: 'Water the plants', parent_id: id, due: { date: '2026-11-02' }, recurrence: 'every 3 days' })
  const gone = await createTask({ title: 'Old step', parent_id: id })
  for (const s of [inbox, plan]) await updateTask(s, { completed_at: at('2026-11-02') })
  await updateTask(water, { completed_at: at('2026-11-02') })
  await updateTask(gone, { completed_at: at('2026-11-02') })
  await updateTask(gone, { deleted_at: at('2026-11-02') })
  return { id, inbox, plan, water, gone }
}

describe('a recurring checklist', () => {
  it('reopens the completed subtasks as the series moves on, except a trashed one and one with its own rule', async () => {
    const { id, inbox, plan, water, gone } = await checklist(true)
    await completeTask(id, { now: at('2026-11-02'), today: '2026-11-02' })
    expect((await db.tasks.get(id))?.due?.date).toBe('2026-11-09')
    expect(await open(inbox)).toBe(true)
    expect(await open(plan)).toBe(true)
    expect(await open(water)).toBe(false)
    expect((await db.tasks.get(gone))?.deleted_at).not.toBeNull()
    expect(await open(gone)).toBe(false)
  })

  it('without the option the subtasks stay completed', async () => {
    const { id, inbox } = await checklist(false)
    await completeTask(id, { now: at('2026-11-02'), today: '2026-11-02' })
    expect(await open(inbox)).toBe(false)
  })

  // #3114: ticking the task in a list or the panel goes through completeUndoable.
  it('reopens them when completed from the app (completeUndoable)', async () => {
    const { id, inbox, plan } = await checklist(true)
    await completeUndoable(id, true, { now: at('2026-11-02'), today: '2026-11-02' })
    expect((await db.tasks.get(id))?.due?.date).toBe('2026-11-09')
    expect(await open(inbox)).toBe(true)
    expect(await open(plan)).toBe(true)
  })

  it('reopens them when the current occurrence is completed alone', async () => {
    const { id, inbox } = await checklist(true)
    await actOnOccurrenceUndoable(id, null, { kind: 'complete' }, { now: at('2026-11-02'), today: '2026-11-02' })
    expect((await db.tasks.get(id))?.due?.date).toBe('2026-11-09')
    expect(await open(inbox)).toBe(true)
  })

  it('without the option completing from the app leaves them completed', async () => {
    const { id, inbox } = await checklist(false)
    await completeUndoable(id, true, { now: at('2026-11-02'), today: '2026-11-02' })
    expect(await open(inbox)).toBe(false)
  })
})
