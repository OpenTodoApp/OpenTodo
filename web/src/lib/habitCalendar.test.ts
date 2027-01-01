import { describe, expect, it } from 'vitest'
import { habitExtraReminderId } from './habitActions'
import { habitTimeOn, withHabitTimes } from './habitCalendar'
import type { HabitTally, Reminder, Task } from './types'

const series = { id: 'h', title: 'Push-ups', habit: true, due: { date: '2027-01-01', time: '10:00' }, habit_amount: 30, habit_step: 10, completed_at: null, deleted_at: null } as unknown as Task
const reminders = [300, 600].map((off, i) => ({ id: habitExtraReminderId('h', i + 1), task_id: 'h', kind: 'relative', offset_minutes: off, deleted_at: null }) as unknown as Reminder)
const tally = (count: number): HabitTally[] => [{ id: 'x', series_id: 'h', date: '2027-01-01', device: 'd', count, created_at: 0, deleted_at: null } as HabitTally]

describe('a habit reminded several times a day on the calendar (#3903)', () => {
  it('moves to the next reminder time with each logged step, until the goal', () => {
    expect(habitTimeOn(series, reminders, [], '2027-01-01')).toBeNull()
    expect(habitTimeOn(series, reminders, tally(10), '2027-01-01')).toBe('15:00')
    expect(habitTimeOn(series, reminders, tally(20), '2027-01-01')).toBe('20:00')
    expect(habitTimeOn(series, reminders, tally(30), '2027-01-01')).toBeNull()
    // Another day, or no later times: it stays.
    expect(habitTimeOn(series, reminders, tally(10), '2027-01-02')).toBeNull()
    expect(habitTimeOn(series, [], tally(10), '2027-01-01')).toBeNull()
  })

  it('draws a copy and leaves the habit itself as it is', () => {
    const [drawn] = withHabitTimes([series], reminders, tally(10))
    expect(drawn.due?.time).toBe('15:00')
    expect(series.due?.time).toBe('10:00')
  })
})
