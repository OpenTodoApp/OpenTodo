// The completion toast names a repeating task's next date (OpenSpec change
// start-view-key-next-date, recurring-tasks "The next date after completing").
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createTask, getDeviceId, resetDeviceId } from './ops'
import { completeUndoable } from './undoActions'

let n = 0
beforeEach(async () => {
  useDatabase(`undo-next-date-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const at = (iso: string) => Date.parse(`${iso}T10:00:00Z`)

describe('the next date in the completion toast', () => {
  it('a weekly task names its next date; the history keeps the plain name', async () => {
    const id = await createTask({ title: 'Bins out', due: { date: '2026-12-28' }, recurrence: 'every monday' })
    const r = await completeUndoable(id, true, { now: at('2026-12-28'), today: '2026-12-28' })
    expect((await db.tasks.get(id))?.due?.date).toBe('2027-01-04')
    expect(r.label).toBe('“Bins out” completed')
    expect(r.toast).toMatch(/^“Bins out” completed\. Next: .*4/)
    expect(r.entry?.label).toBe('“Bins out” completed')
  })

  it('a daily task with a time says Tomorrow and the time', async () => {
    const id = await createTask({ title: 'Stretch', due: { date: '2026-12-28', time: '08:00' }, recurrence: 'every day' })
    const r = await completeUndoable(id, true, { now: at('2026-12-28'), today: '2026-12-28' })
    expect(r.toast).toMatch(/^“Stretch” completed\. Next: Tomorrow \S*8/)
  })

  it('a plain task, a reopen and the last occurrence name no next date', async () => {
    const plain = await createTask({ title: 'Call Ana', due: { date: '2026-12-28' } })
    expect((await completeUndoable(plain, true, { now: at('2026-12-28'), today: '2026-12-28' })).toast).toBeUndefined()
    expect((await completeUndoable(plain, false)).toast).toBeUndefined()
    const last = await createTask({ title: 'Course', due: { date: '2026-12-28' }, recurrence: 'every day for 1 time' })
    const r = await completeUndoable(last, true, { now: at('2026-12-28'), today: '2026-12-28' })
    expect(r.completed).toBe(true)
    expect(r.toast).toBeUndefined()
  })
})
