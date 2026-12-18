import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { checkIn, createHabit, uncheckToday } from '../../lib/habitActions'
import { habitStats } from '../../lib/habits'
import { planLog } from '../../lib/habitLog'
import { occurrenceId } from '../../lib/ids'
import { lineageRows } from '../../lib/lineageRows'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'

beforeEach(async () => {
  useDatabase(`habit-checkin-today-${Date.now()}-${Math.random()}`)
  resetDeviceId()
})

describe('check-in logs today (habit-checkin-today)', () => {
  it('an overdue daily habit checked in today logs today and rolls past today', async () => {
    const created = await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null })
    const id = created!.id
    await db.tasks.update(id, { due: { date: '2026-12-14' } })
    // Done on the two days before the missed one (each rolls the series a day).
    await checkIn(id, false, { today: '2026-12-14', now: 100 })
    await checkIn(id, false, { today: '2026-12-15', now: 100 })
    const r = await checkIn(id, false, { today: '2026-12-17', now: 200 })
    expect(r?.recordId).toBe(occurrenceId(id, '2026-12-17'))
    expect((await db.tasks.get(occurrenceId(id, '2026-12-17')))?.completed_at).not.toBeNull()
    expect((await db.tasks.get(occurrenceId(id, '2026-12-16')))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-18')
    const all = await db.tasks.toArray()
    expect(habitStats((await db.tasks.get(id))!, all, '2026-12-17')).toMatchObject({ current: 1, best: 2 })
  })

  it('uncheck after an overdue check-in removes today and rolls the series back to today', async () => {
    const created = await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null })
    const id = created!.id
    await db.tasks.update(id, { due: { date: '2026-12-16' } })
    await checkIn(id, false, { today: '2026-12-17', now: 200 })
    await uncheckToday(id, 300, '2026-12-17')
    expect((await db.tasks.get(occurrenceId(id, '2026-12-17')))?.deleted_at).not.toBeNull()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-17')
  })

  it('an unscheduled today keeps occurrence behavior (early check-in)', async () => {
    const id = await createTask({ title: 'Gym', due: { date: '2026-12-18' }, recurrence: 'every mon, wed, fri' })
    await updateTask(id, { habit: true })
    // Thursday 2026-12-17 is not scheduled; Friday 2026-12-18 is the current occurrence.
    await checkIn(id, false, { today: '2026-12-17', now: 200 })
    expect((await db.tasks.get(occurrenceId(id, '2026-12-18')))?.completed_at).not.toBeNull()
    expect((await db.tasks.get(occurrenceId(id, '2026-12-17')))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-21')
  })

  it('an explicit log for the due date keeps occurrence semantics', async () => {
    const created = await createHabit({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null })
    const id = created!.id
    await db.tasks.update(id, { due: { date: '2026-12-16' } })
    const series = (await db.tasks.get(id))!
    const rows = await lineageRows(id)
    const planned = planLog(series, rows, '2026-12-16', 'done', '', 200, '2026-12-17')
    expect(planned).not.toBe('invalid_input')
    const record = (planned as { entityId: string }[]).find((c) => c.entityId === occurrenceId(id, '2026-12-16'))
    expect(record).toBeDefined()
  })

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
    const { setPastDay } = await import('../../lib/habitActions')
    await setPastDay(id, '2026-12-18', 'clear', 300, '2026-12-17')
    expect((await db.tasks.get(occurrenceId(id, '2026-12-18')))?.deleted_at).not.toBeNull()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-18')
  })
})
