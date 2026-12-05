// Habits reminded several times a day (GitHub issue #2459): Remind me sets the first
// time, more times are reminders after it on the same day, and a reminder's Done is the
// habit's check-in, one step of a daily amount.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createHabit, habitExtraReminderId, makeHabit, planRemindAlso, remindAlsoOf, type HabitInput } from './habitActions'
import { resetDeviceId } from './ops'
import { applyReminderAction } from './shellActions'
import type { Reminder } from './types'

let n = 0
beforeEach(async () => {
  useDatabase(`habit-reminders-${Date.now()}-${n++}`)
  resetDeviceId()
})

const input = (over: Partial<HabitInput> = {}): HabitInput => ({ title: 'Push-ups', rule: 'every day', tiny: '', anchor: '', part: null, ...over })
const live = async (taskId: string) => (await db.reminders.where('task_id').equals(taskId).toArray()).filter((r) => !r.deleted_at)

describe('later reminder times', () => {
  it('plans one reminder per later time, after the due time, the same day only', () => {
    const due = { date: '2026-12-04', time: '10:00' }
    const changes = planRemindAlso('h1', due, ['15:00', '20:00', '09:00', '15:00'], [], 1)
    expect(changes.map((c) => [c.entityId, (c.patch as Partial<Reminder>).offset_minutes])).toEqual([
      [habitExtraReminderId('h1', 1), 300], [habitExtraReminderId('h1', 2), 600],
    ])
  })

  it('a new habit gets its due time and three reminders, read back in order', async () => {
    const r = await createHabit(input({ remindAt: '10:00', remindAlso: ['20:00', '15:00'], amount: { goal: 30, unit: 'push-ups', step: 10 } }))
    const task = await db.tasks.get(r!.id)
    expect(task?.due?.time).toBe('10:00')
    const reminders = await live(r!.id)
    expect(reminders.map((x) => x.offset_minutes).sort((a, b) => a! - b!)).toEqual([0, 300, 600])
    expect(remindAlsoOf(task, reminders)).toEqual(['15:00', '20:00'])
  })

  it('editing drops a later time, and clearing Remind me removes them all', async () => {
    const r = await createHabit(input({ remindAt: '10:00', remindAlso: ['15:00', '20:00'] }))
    await makeHabit(r!.id, input({ remindAlso: ['20:00'] }))
    expect(remindAlsoOf(await db.tasks.get(r!.id), await live(r!.id))).toEqual(['20:00'])
    await makeHabit(r!.id, input({ remindAt: null }))
    expect(await live(r!.id)).toEqual([])
  })
})

describe("a reminder's Done on a habit", () => {
  it('adds one step of the daily amount instead of finishing the day', async () => {
    const r = await createHabit(input({ remindAt: '10:00', remindAlso: ['15:00'], amount: { goal: 30, unit: 'push-ups', step: 10 } }))
    const [first] = (await live(r!.id)).filter((x) => x.offset_minutes === 0)
    const at = (await db.tasks.get(r!.id))!.due!
    const now = new Date(`${at.date}T10:01:00`).getTime()
    expect(await applyReminderAction(first.id, 'done', now)).toBe(true)
    const tallies = await db.habitTallies.toArray()
    expect(tallies.reduce((s, x) => s + (x.count ?? 0), 0)).toBe(10)
    // Not done for the day: the habit keeps today's date for the 15:00 reminder.
    expect((await db.tasks.get(r!.id))?.due?.date).toBe(at.date)
  })
})
