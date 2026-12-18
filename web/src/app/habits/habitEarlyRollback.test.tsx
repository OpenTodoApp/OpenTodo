import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { checkIn, setPastDay, uncheckToday } from '../../lib/habitActions'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'

beforeEach(async () => {
  useDatabase(`habit-early-rollback-${Date.now()}-${Math.random()}`)
  resetDeviceId()
})

describe('early check-in rollback (habit-early-rollback)', () => {
  it('uncheck rolls back an early check-in to the occurrence date', async () => {
    const id = await createTask({ title: 'Gym', due: { date: '2026-12-18' }, recurrence: 'every mon, wed, fri' })
    await updateTask(id, { habit: true })
    // Thursday 2026-12-17 is unscheduled: early completion of Friday, series rolls to Monday.
    await checkIn(id, false, { today: '2026-12-17', now: 200 })
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-21')
    await uncheckToday(id, 300, '2026-12-17')
    expect((await db.tasks.get(occurrenceId(id, '2026-12-18')))?.deleted_at).not.toBeNull()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-18')
  })

  it('clearing the future current-occurrence day rolls the series back to it', async () => {
    const id = await createTask({ title: 'Gym', due: { date: '2026-12-18' }, recurrence: 'every mon, wed, fri' })
    await updateTask(id, { habit: true })
    await checkIn(id, false, { today: '2026-12-17', now: 200 })
    await setPastDay(id, '2026-12-18', 'clear', 300, '2026-12-17')
    expect((await db.tasks.get(occurrenceId(id, '2026-12-18')))?.deleted_at).not.toBeNull()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-18')
  })
})
