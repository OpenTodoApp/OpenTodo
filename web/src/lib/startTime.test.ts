// OpenSpec change `start-time`: a start date with a time stays out of Today until that time.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { formatValue } from './history'
import { createTask, parkTask, resetDeviceId, updateTask } from './ops'
import { advanceStartClock, startClock, startMoment, wallMinute } from './startClock'
import type { Task } from './types'
import { calendarEditUndoable } from './undoActions'
import { inLater, inToday, isDeferred, isStarted, openCount } from './views'

const at = (iso: string) => new Date(iso).getTime()
const task = (start: string | null, start_time: string | null = null) =>
  ({ id: 't', start, start_time, due: null, deadline: null, completed_at: null, project_id: 'p' }) as unknown as Task

let n = 0
beforeEach(() => {
  useDatabase(`start-time-${Date.now()}-${n++}`)
  resetDeviceId()
})
afterEach(() => { advanceStartClock([], Date.now()) })

describe('deferral by time (D2)', () => {
  it('a start today at a later time is deferred until that time, then in Today', () => {
    advanceStartClock([], at('2026-10-21T08:30:00'))
    const t9 = task('2026-10-21', '09:00')
    expect(isDeferred(t9, '2026-10-21')).toBe(true)
    expect(inToday(t9, '2026-10-21')).toBe(false)
    expect(inLater(t9, '2026-10-21')).toBe(true)
    expect(openCount(t9, '2026-10-21')).toBe(false)
    advanceStartClock([], at('2026-10-21T09:00:00'))
    expect(isDeferred(t9, '2026-10-21')).toBe(false)
    expect(isStarted(t9, '2026-10-21')).toBe(true)
    expect(inToday(t9, '2026-10-21')).toBe(true)
  })

  it('a start without a time is the whole day; a past start day ignores its time', () => {
    advanceStartClock([], at('2026-10-21T08:30:00'))
    expect(inToday(task('2026-10-21'), '2026-10-21')).toBe(true)
    expect(inToday(task('2026-10-20', '23:00'), '2026-10-21')).toBe(true)
    expect(isDeferred(task('2026-10-22', '00:00'), '2026-10-21')).toBe(true)
  })

  it('before the day start, yesterday\'s timed start has come', () => {
    // Logical today is still the 21st at 01:00 on the 22nd (day-boundary).
    advanceStartClock([], at('2026-10-22T01:00:00'))
    expect(inToday(task('2026-10-21', '23:00'), '2026-10-21')).toBe(true)
  })

  it('with Hide until start time on, a task due today waits for its start time; an overdue one does not (#3195)', () => {
    advanceStartClock([], at('2026-10-21T08:30:00'))
    const due = { ...task('2026-10-21', '23:59'), due: { date: '2026-10-21' } } as Task
    const deadline = { ...task('2026-10-21', '23:59'), deadline: '2026-10-21' } as Task
    const overdue = { ...task('2026-10-21', '23:59'), due: { date: '2026-10-20' } } as Task
    expect(inToday(due, '2026-10-21', true)).toBe(false)
    expect(inToday(deadline, '2026-10-21', true)).toBe(false)
    expect(inToday(overdue, '2026-10-21', true)).toBe(true)
    // Off, the default: listed all day, as before.
    expect(inToday(due, '2026-10-21')).toBe(true)
    expect(inToday(due, '2026-10-21', false)).toBe(true)
    advanceStartClock([], at('2026-10-21T23:59:00'))
    expect(inToday(due, '2026-10-21', true)).toBe(true)
  })

  it('a time on Someday or without a start is ignored', () => {
    expect(startMoment(task('someday', '09:00'))).toBeNull()
    expect(startMoment(task(null, '09:00'))).toBeNull()
  })
})

describe('the clock (D2)', () => {
  it('moves each call and says when it passed a timed start', () => {
    advanceStartClock([], at('2026-10-21T08:30:00'))
    expect(startClock()).toBe(wallMinute(at('2026-10-21T08:30:00')))
    const rows = [task('2026-10-21', '09:00'), task('2026-10-21')]
    expect(advanceStartClock(rows, at('2026-10-21T08:59:00'))).toBe(false)
    expect(advanceStartClock(rows, at('2026-10-21T09:00:30'))).toBe(true)
    expect(advanceStartClock(rows, at('2026-10-21T09:01:00'))).toBe(false)
  })
})

describe('writes (D1)', () => {
  it('sets and clears the time as one field op', async () => {
    const id = await createTask({ title: 'Call', start: '2026-10-21' })
    await db.outbox.clear()
    await calendarEditUndoable(id, { start_time: '09:00' })
    expect((await db.outbox.toArray()).map((o) => [o.field, o.value])).toEqual([['start_time', '09:00']])
  })

  it('clearing the start or parking drops the time in the same batch', async () => {
    const id = await createTask({ title: 'Call', start: '2026-10-21' })
    await updateTask(id, { start_time: '09:00' })
    await db.outbox.clear()
    await calendarEditUndoable(id, { start: null })
    expect((await db.outbox.toArray()).map((o) => [o.field, o.value]).sort()).toEqual([['start', null], ['start_time', null]])
    const other = await createTask({ title: 'Read', start: '2026-10-21' })
    await updateTask(other, { start_time: '18:00' })
    await parkTask(other)
    expect(await db.tasks.get(other)).toMatchObject({ start: 'someday', start_time: null })
  })

  it('moving the start date keeps the time', async () => {
    const id = await createTask({ title: 'Call', start: '2026-10-21' })
    await updateTask(id, { start_time: '09:00' })
    await calendarEditUndoable(id, { start: '2026-10-23' })
    expect(await db.tasks.get(id)).toMatchObject({ start: '2026-10-23', start_time: '09:00' })
  })
})

describe('history', () => {
  it('formats the time', () => {
    expect(formatValue('start_time', '09:00')).toMatch(/9:00|09:00/)
    expect(formatValue('start_time', null)).toBe('—')
  })
})
