import { describe, expect, it } from 'vitest'
import { nextRepeatFireAt, repeatFireAt } from './repeatReminder'
import { shellReminders } from './shellPublish'
import { dueReminders } from './reminderWatcher'
import type { Reminder, Task } from './types'

// OpenSpec change missed-occurrence-reminders: a relative reminder of an open
// repeating task fires again on each later occurrence day.
const at = (date: string, time: string) => {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm).getTime()
}
const task = (extra: Partial<Task> = {}) => ({ id: 't1', title: 'Water plants', recurrence: 'every day', due: { date: '2026-12-01', time: '09:00' }, completed_at: null, deleted_at: null, series_id: null, ...extra }) as unknown as Task
const reminder = (extra: Partial<Reminder> = {}) => ({ id: 'r1', task_id: 't1', kind: 'relative', offset_minutes: 0, fire_at: at('2026-12-01', '09:00'), delivered_at: at('2026-12-01', '09:00'), dismissed_at: null, deleted_at: null, ...extra }) as unknown as Reminder

describe('repeatFireAt', () => {
  it('fires on each later occurrence day at the same offset', () => {
    expect(repeatFireAt(reminder(), task(), at('2026-12-03', '10:00'))).toBe(at('2026-12-03', '09:00'))
    expect(repeatFireAt(reminder(), task(), at('2026-12-03', '08:00'))).toBe(at('2026-12-02', '09:00'))
  })
  it('nothing on the due day itself: the stored firing is the one', () => {
    expect(repeatFireAt(reminder(), task(), at('2026-12-01', '23:00'))).toBeNull()
  })
  it('an offset before the due time fires on the eve of the occurrence', () => {
    const r = reminder({ offset_minutes: -1440, fire_at: at('2026-11-30', '09:00') })
    expect(repeatFireAt(r, task(), at('2026-12-03', '10:00'))).toBe(at('2026-12-03', '09:00'))
  })
  it('a date without a time reminds at 09:00 of each day', () => {
    expect(repeatFireAt(reminder(), task({ due: { date: '2026-12-01' } }), at('2026-12-02', '09:30'))).toBe(at('2026-12-02', '09:00'))
  })
  it('a weekly rule waits for its next day', () => {
    expect(repeatFireAt(reminder(), task({ recurrence: 'every week' }), at('2026-12-07', '10:00'))).toBeNull()
    expect(repeatFireAt(reminder(), task({ recurrence: 'every week' }), at('2026-12-08', '10:00'))).toBe(at('2026-12-08', '09:00'))
  })
  it('not for a completed task, a rule after completion, an absolute reminder or a later snooze', () => {
    const now = at('2026-12-03', '10:00')
    expect(repeatFireAt(reminder(), task({ completed_at: 1 }), now)).toBeNull()
    expect(repeatFireAt(reminder(), task({ recurrence: 'every 3 days after completion' }), now)).toBeNull()
    expect(repeatFireAt(reminder({ kind: 'absolute' }), task(), now)).toBeNull()
    expect(repeatFireAt(reminder({ fire_at: at('2026-12-03', '09:30') }), task(), now)).toBeNull()
    expect(repeatFireAt(reminder(), task({ recurrence: null }), now)).toBeNull()
  })
  it('the watcher shows it again, and a dismissal for that day stops it', () => {
    const now = at('2026-12-03', '10:00')
    const tasks = new Map([['t1', task()]])
    const due = dueReminders([reminder()], tasks, now)
    expect(due.map((d) => d.reminder.fire_at)).toEqual([at('2026-12-03', '09:00')])
    expect(dueReminders([reminder({ dismissed_at: at('2026-12-03', '09:05') })], tasks, now)).toEqual([])
    expect(dueReminders([reminder({ dismissed_at: at('2026-12-02', '09:05') })], tasks, now)).toHaveLength(1)
  })
})

// Issue #2844: the phone shells arm notifications ahead, so a missed day's reminder
// must be handed over at the next occurrence day's firing, not at its stored time.
describe('nextRepeatFireAt', () => {
  it('the next occurrence day after now, also later today', () => {
    expect(nextRepeatFireAt(reminder(), task(), at('2026-12-02', '08:00'))).toBe(at('2026-12-02', '09:00'))
    expect(nextRepeatFireAt(reminder(), task(), at('2026-12-02', '10:00'))).toBe(at('2026-12-03', '09:00'))
  })
  it('a weekly rule waits for its next day; none past until, after completion or for a future stored firing', () => {
    expect(nextRepeatFireAt(reminder(), task({ recurrence: 'every week' }), at('2026-12-02', '10:00'))).toBe(at('2026-12-08', '09:00'))
    expect(nextRepeatFireAt(reminder(), task({ recurrence: 'every day until 2026-12-02' }), at('2026-12-02', '08:00'))).toBe(at('2026-12-02', '09:00'))
    expect(nextRepeatFireAt(reminder(), task({ recurrence: 'every day until 2026-12-02' }), at('2026-12-02', '10:00'))).toBeNull()
    expect(nextRepeatFireAt(reminder(), task({ completed_at: 1 }), at('2026-12-02', '08:00'))).toBeNull()
    expect(nextRepeatFireAt(reminder({ fire_at: at('2026-12-02', '09:00') }), task(), at('2026-12-02', '08:00'))).toBeNull()
  })
  it('the shell schedule hands over the next repeat of a task left open', () => {
    const list = shellReminders([reminder()], [task()], at('2026-12-02', '08:00'), { titles: false, encrypted: false })
    expect(list).toEqual([{ id: 'r1', taskId: 't1', fireAt: at('2026-12-02', '09:00') }])
    expect(shellReminders([reminder()], [task({ completed_at: 1 })], at('2026-12-02', '08:00'), { titles: false, encrypted: false })).toEqual([])
  })
})
