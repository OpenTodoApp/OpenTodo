// @vitest-environment happy-dom
// GitHub issue 3650: a new day for an overdue series that repeats on calendar dates moves
// only the late occurrence; the series keeps its dates. A series that repeats after
// completion, or one not overdue, is left to the usual due write.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { occurrenceId } from '../lib/ids'
import { createTask, getDeviceId, resetDeviceId } from '../lib/ops'
import { moveLateOccurrenceWithUndo } from './undoable'

let n = 0
async function fresh() {
  useDatabase(`late-occurrence-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
}
const TODAY = '2026-12-26'

describe('scheduling an overdue repeating task', () => {
  it('moves only the late occurrence of a yearly task', async () => {
    await fresh()
    const id = await createTask({ title: 'Renew the domain', due: { date: '2026-12-21' }, recurrence: 'every year' })
    const task = (await db.tasks.get(id))!
    expect(await moveLateOccurrenceWithUndo(task, { date: TODAY }, TODAY)).toBe(true)
    expect((await db.tasks.get(id))?.due?.date).toBe('2027-12-21')
    expect(await db.tasks.get(occurrenceId(id, '2026-12-21'))).toMatchObject({ completed_at: null, due: { date: TODAY } })
  })

  it('leaves a series that repeats after completion, and one not overdue, to the usual write', async () => {
    await fresh()
    const after = await createTask({ title: 'Water the plants', due: { date: '2026-12-21' }, recurrence: 'every 3 days after completion' })
    expect(await moveLateOccurrenceWithUndo((await db.tasks.get(after))!, { date: TODAY }, TODAY)).toBe(false)
    const ahead = await createTask({ title: 'Report', due: { date: '2026-12-28' }, recurrence: 'every monday' })
    expect(await moveLateOccurrenceWithUndo((await db.tasks.get(ahead))!, { date: '2026-12-29' }, TODAY)).toBe(false)
    expect((await db.tasks.get(after))?.due?.date).toBe('2026-12-21')
  })
})
