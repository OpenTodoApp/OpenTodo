// Not today for a habit with a target (#3816): the series leaves Today until its next
// day, no record is written, and today's check-in still counts.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { checkIn, notToday } from './habitActions'
import { createTask, getDeviceId, resetDeviceId, updateTask } from './ops'

let n = 0
beforeEach(async () => {
  useDatabase(`not-today-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const records = (id: string) => db.tasks.filter((x) => x.series_id === id && !x.deleted_at).count()

describe('notToday', () => {
  it('moves a target habit to tomorrow with no record, and today can still be checked in', async () => {
    const id = await createTask({ title: 'Run', due: { date: '2026-11-11' }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_target: 3, habit_period: 'week' })
    const r = await notToday(id, { today: '2026-11-11' })
    expect(r?.label).toBe('Not today: back tomorrow')
    expect((await db.tasks.get(id))!.due).toEqual({ date: '2026-11-12' })
    expect(await records(id)).toBe(0)
    await checkIn(id, false, { today: '2026-11-11' })
    const rec = await db.tasks.filter((x) => x.series_id === id).first()
    expect(rec?.occurrence_date ?? rec?.due?.date).toBe('2026-11-11')
    expect((await db.tasks.get(id))!.due!.date >= '2026-11-12').toBe(true)
  })

  it('does nothing for a habit without a target or one not due yet', async () => {
    const plain = await createTask({ title: 'Read', due: { date: '2026-11-11' }, recurrence: 'every day' })
    await updateTask(plain, { habit: true })
    expect(await notToday(plain, { today: '2026-11-11' })).toBeNull()
    const later = await createTask({ title: 'Swim', due: { date: '2026-11-12' }, recurrence: 'every day' })
    await updateTask(later, { habit: true, habit_target: 2, habit_period: 'week' })
    expect(await notToday(later, { today: '2026-11-11' })).toBeNull()
  })
})
