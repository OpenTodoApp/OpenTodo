// A habit counted from its last check-in (OpenSpec change habit-gap): `every N days
// after completion`, any day can be kept, the check-in stands on the day it is made.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { checkIn, createHabit, habitRuleProblem, setPastDay, skipToday, uncheckToday } from './habitActions'
import { completeUndoable } from './undoActions'
import { editableDay, habitDays, habitStats, isGapHabit } from './habits'
import { occurrenceId } from './ids'
import { lineageRows } from './lineageRows'
import { createTask, getDeviceId, resetDeviceId, updateTask } from './ops'
import type { Task } from './types'

let n = 0
beforeEach(async () => {
  useDatabase(`habit-gap-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const D1 = '2027-01-01'
const NOW = Date.UTC(2027, 0, 1, 12)
const day = (k: number) => new Date(Date.UTC(2027, 0, 1 + k)).toISOString().slice(0, 10)

async function habit(rule = 'every 2 days after completion', due = D1, extra: Partial<Task> = {}): Promise<string> {
  const id = await createTask({ title: 'Stretch', due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true, ...extra })
  return id
}
const row = async (id: string) => (await db.tasks.get(id))!
async function states(id: string, from: string, to: string, today: string): Promise<string> {
  return habitDays(await row(id), await lineageRows(id), from, to, today).map((c) => c.state).join(' ')
}

describe('a habit counted from its last check-in', () => {
  it('is a habit, and only avoidance habits refuse such a rule', async () => {
    expect(isGapHabit(await row(await habit()))).toBe(true)
    expect(isGapHabit(await row(await habit('every 2 days')))).toBe(false)
    expect(habitRuleProblem('every 2 days after completion')).toBeNull()
    expect(habitRuleProblem('every 2 days after completion', true)).toBe('after-completion')
  })

  it('a check-in on its day counts from that day', async () => {
    const id = await habit()
    await checkIn(id, false, { now: NOW, today: D1 })
    expect((await row(id)).due?.date).toBe(day(2))
    expect((await db.tasks.get(occurrenceId(id, D1)))?.completed_at).toBe(NOW)
  })

  it('the days in between rest, can be kept early, and the check-in is for the day it is made', async () => {
    const id = await habit()
    await checkIn(id, false, { now: NOW, today: D1 })
    expect(await states(id, D1, day(3), day(1))).toBe('done rest upcoming blank')
    const cell = habitDays(await row(id), await lineageRows(id), day(1), day(1), day(1))[0]
    expect(editableDay(cell, day(1))).toBe(true)
    await checkIn(id, false, { now: NOW + 1, today: day(1) })
    expect((await db.tasks.get(occurrenceId(id, day(1))))?.completed_at).toBe(NOW + 1)
    expect(await db.tasks.get(occurrenceId(id, day(2)))).toBeUndefined()
    expect((await row(id)).due?.date).toBe(day(3))
    // A second tap the same day changes nothing.
    expect(await checkIn(id, false, { now: NOW + 2, today: day(1) })).toBeNull()
    expect((await row(id)).due?.date).toBe(day(3))
  })

  it('late, the check-in is for today: the day it was due reads missed, and the next one counts from today', async () => {
    const id = await habit()
    await checkIn(id, false, { now: NOW, today: D1 }) // due day 2
    expect(await states(id, D1, day(4), day(4))).toBe('done rest missed rest pending')
    await checkIn(id, false, { now: NOW + 1, today: day(4) })
    expect((await db.tasks.get(occurrenceId(id, day(4))))?.completed_at).toBe(NOW + 1)
    expect(await db.tasks.get(occurrenceId(id, day(2)))).toBeUndefined()
    expect((await row(id)).due?.date).toBe(day(6))
    expect(await states(id, D1, day(4), day(4))).toBe('done rest missed rest done')
    const s = habitStats(await row(id), await lineageRows(id), day(4))!
    expect(s.current).toBe(1)
    expect(s.best).toBe(1)
  })

  it('completing it from a list is the same check-in', async () => {
    const id = await habit()
    await completeUndoable(id, true, { now: NOW, today: day(3) })
    expect((await db.tasks.get(occurrenceId(id, day(3))))?.completed_at).toBe(NOW)
    expect((await row(id)).due?.date).toBe(day(5))
  })

  it('a forgotten day set afterwards moves the next one after it', async () => {
    const id = await habit()
    await checkIn(id, false, { now: NOW, today: D1 }) // due day 2
    // Done on day 2 but only told on day 3: the next is day 4, not due today.
    await setPastDay(id, day(2), 'done', NOW + 1, day(3))
    expect((await row(id)).due?.date).toBe(day(4))
    expect(await states(id, D1, day(3), day(3))).toBe('done rest done rest')
    const s = habitStats(await row(id), await lineageRows(id), day(3))!
    expect(s.current).toBe(2)
    // An older day changes the history only.
    await setPastDay(id, day(1), 'done', NOW + 2, day(3))
    expect((await row(id)).due?.date).toBe(day(4))
    // Clearing the latest day counts from the one before.
    await setPastDay(id, day(2), 'clear', NOW + 3, day(3))
    expect((await row(id)).due?.date).toBe(day(3))
  })

  it('taking back today counts again from the day before', async () => {
    const id = await habit()
    await checkIn(id, false, { now: NOW, today: D1 })
    await checkIn(id, false, { now: NOW + 1, today: day(2) })
    expect((await row(id)).due?.date).toBe(day(4))
    const r = await uncheckToday(id, NOW + 2, day(2))
    expect(r?.label).toBe('Check-in taken back')
    expect((await db.tasks.get(occurrenceId(id, day(2))))?.deleted_at).toBeTruthy()
    expect((await row(id)).due?.date).toBe(day(2))
  })

  it('skipping today records today and counts from it', async () => {
    const id = await habit()
    await skipToday(id, { now: NOW, today: day(1) })
    expect((await db.tasks.get(occurrenceId(id, day(1))))?.skipped).toBe(true)
    expect((await row(id)).due?.date).toBe(day(3))
  })

  it('the form writes the rule', async () => {
    const r = await createHabit({ title: 'Water the plants', rule: 'every 3 days after completion', tiny: '', anchor: '', part: null })
    expect(r).not.toBeNull()
    const made = (await db.tasks.toArray()).find((x) => x.title === 'Water the plants')!
    expect(made.recurrence).toBe('every 3 days after completion')
    expect(isGapHabit(made)).toBe(true)
  })
})
