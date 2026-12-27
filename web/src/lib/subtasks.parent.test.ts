// Completing the parent with its last subtask (#3731, OpenSpec change
// complete-parent-with-last-subtask): off by default, then one batch and one Undo.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createSubtask, createTask, mutate, resetDeviceId, setTaskCompleted } from './ops'
import { applyBulk } from './bulk'
import { completesParentWithLast } from './subtasks'
import { undoBatch } from './undo'
import { setCompleteParentWithLast } from './userPrefs'

let n = 0
beforeEach(() => {
  useDatabase(`parent-${Date.now()}-${n++}`)
  resetDeviceId()
})

const done = async (id: string) => !!(await db.tasks.get(id))!.completed_at

describe('completing the last subtask', () => {
  it('reads the preference: only "auto" completes', () => {
    expect(completesParentWithLast({ complete_parent: 'auto' })).toBe(true)
    for (const v of ['', 'Auto', 'offer', undefined]) expect(completesParentWithLast({ complete_parent: v })).toBe(false)
    expect(completesParentWithLast(null)).toBe(false)
  })

  it('leaves the parent open by default', async () => {
    const { completeUndoable } = await import('./undoActions')
    const trip = await createTask({ title: 'Plan trip' })
    const hotel = await createSubtask(trip, 'Book hotel')
    await completeUndoable(hotel, true)
    expect(await done(trip)).toBe(false)
  })

  it('completes the parent and its parent in one batch, and one Undo reopens them', async () => {
    await setCompleteParentWithLast(true)
    const { completeUndoable } = await import('./undoActions')
    const trip = await createTask({ title: 'Plan trip' })
    const pack = await createSubtask(trip, 'Pack')
    const charger = await createSubtask(pack, 'Charger')
    const hotel = await createSubtask(trip, 'Book hotel')
    await completeUndoable(hotel, true)
    expect(await done(trip)).toBe(false)
    const r = await completeUndoable(charger, true)
    expect([await done(charger), await done(pack), await done(trip)]).toEqual([true, true, true])
    await undoBatch(r.entry!.id)
    expect([await done(charger), await done(pack), await done(trip)]).toEqual([false, false, false])
    expect(await done(hotel)).toBe(true)
  })

  it('ignores deleted subtasks and leaves a repeating parent open', async () => {
    await setCompleteParentWithLast(true)
    const weekly = await createTask({ title: 'Weekly review', recurrence: 'every monday', due: { date: '2026-10-12' } })
    const inbox = await createSubtask(weekly, 'Clear inbox')
    await setTaskCompleted(inbox, true)
    expect(await done(weekly)).toBe(false)

    const trip = await createTask({ title: 'Plan trip' })
    const gone = await createSubtask(trip, 'Old idea')
    const hotel = await createSubtask(trip, 'Book hotel')
    await mutate('task', gone, { deleted_at: Date.now() })
    await setTaskCompleted(hotel, true)
    expect(await done(trip)).toBe(true)
  })

  it('follows the choice in a bulk completion', async () => {
    await setCompleteParentWithLast(true)
    const trip = await createTask({ title: 'Plan trip' })
    const a = await createSubtask(trip, 'Book hotel')
    const b = await createSubtask(trip, 'Book train')
    await applyBulk([a, b], { kind: 'complete' })
    expect(await done(trip)).toBe(true)
  })
})
