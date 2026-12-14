import { describe, expect, it } from 'vitest'
import { intervalFireAt, nextFireAt, nextIntervalFireAt, withRepeat } from './repeatReminder'
import { shellReminders } from './shellPublish'
import { dueReminders } from './reminderWatcher'
import type { Reminder, Task } from './types'

// OpenSpec change repeating-reminders: a time reminder with repeat_minutes fires
// again every that many minutes after its stored firing until the task is completed.
const at = (time: string) => {
  const [hh, mm] = time.split(':').map(Number)
  return new Date(2026, 11, 1, hh, mm).getTime()
}
const task = (extra: Partial<Task> = {}) => ({ id: 't1', title: 'Call the bank', recurrence: null, due: null, completed_at: null, deleted_at: null, series_id: null, ...extra }) as unknown as Task
const reminder = (extra: Partial<Reminder> = {}) => ({ id: 'r1', task_id: 't1', kind: 'absolute', offset_minutes: null, fire_at: at('09:00'), delivered_at: at('09:00'), dismissed_at: null, deleted_at: null, repeat_minutes: 60, ...extra }) as unknown as Reminder

describe('intervalFireAt', () => {
  it('the latest whole interval after the stored firing', () => {
    expect(intervalFireAt(reminder(), task(), at('09:59'))).toBeNull()
    expect(intervalFireAt(reminder(), task(), at('10:00'))).toBe(at('10:00'))
    expect(intervalFireAt(reminder(), task(), at('12:30'))).toBe(at('12:00'))
    expect(intervalFireAt(reminder({ repeat_minutes: 15 }), task(), at('09:40'))).toBe(at('09:30'))
  })
  it('stops for a completed or deleted task, without an interval, on a location kind and for an absolute reminder of a repeating task', () => {
    const now = at('12:30')
    expect(intervalFireAt(reminder(), task({ completed_at: 1 }), now)).toBeNull()
    expect(intervalFireAt(reminder(), task({ deleted_at: 1 }), now)).toBeNull()
    expect(intervalFireAt(reminder({ repeat_minutes: null }), task(), now)).toBeNull()
    expect(intervalFireAt(reminder({ repeat_minutes: 5 }), task(), now)).toBeNull()
    expect(intervalFireAt(reminder({ kind: 'arrive' }), task(), now)).toBeNull()
    expect(intervalFireAt(reminder(), task({ recurrence: 'every day' }), now)).toBeNull()
    expect(intervalFireAt(reminder({ kind: 'relative', offset_minutes: 0 }), task({ recurrence: 'every day', due: { date: '2026-12-01', time: '09:00' } }), now)).toBe(at('12:00'))
  })
  it('the next interval after now, none while the stored firing is ahead', () => {
    expect(nextIntervalFireAt(reminder(), task(), at('10:05'))).toBe(at('11:00'))
    expect(nextFireAt(reminder(), task(), at('10:05'))).toBe(at('11:00'))
    expect(nextIntervalFireAt(reminder({ fire_at: at('11:00') }), task(), at('10:05'))).toBeNull()
  })
})

describe('repeating reminders on devices', () => {
  it('the watcher shows each interval; a dismissal answers only its own', () => {
    const tasks = new Map([['t1', task()]])
    expect(withRepeat(reminder(), task(), at('11:30')).fire_at).toBe(at('11:00'))
    expect(dueReminders([reminder()], tasks, at('11:30')).map((d) => d.reminder.fire_at)).toEqual([at('11:00')])
    expect(dueReminders([reminder({ dismissed_at: at('11:10') })], tasks, at('11:30'))).toEqual([])
    expect(dueReminders([reminder({ dismissed_at: at('11:10') })], tasks, at('12:00'))).toHaveLength(1)
    expect(dueReminders([reminder()], new Map([['t1', task({ completed_at: 1 })]]), at('11:30'))).toEqual([])
  })
  it('the shell schedule hands over the next interval', () => {
    expect(shellReminders([reminder()], [task()], at('10:05'), { titles: false, encrypted: false })).toEqual([{ id: 'r1', taskId: 't1', fireAt: at('11:00') }])
    expect(shellReminders([reminder()], [task({ completed_at: 1 })], at('10:05'), { titles: false, encrypted: false })).toEqual([])
  })
})
