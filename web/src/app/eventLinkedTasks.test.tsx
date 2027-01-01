// @vitest-environment happy-dom
// Tasks that follow a calendar event (OpenSpec change event-linked-tasks, D4): Add task
// from the event's popover makes a linked task due on the event's day; the task's
// Event line sets Same day / Day before and unlinks; an event the device does not
// have reads "Event not found". The server moves the task when the event moves.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { daysFromEvent, eventAt, linkedTaskFields } from '../lib/eventLink'
import { createTask, resetDeviceId } from '../lib/ops'
import type { CalendarEvent, Task } from '../lib/types'
import { click, render, type, waitFor } from '../ui/test-utils'
import EventTasks from './calendar/EventTasks'
import { EventLine } from './task-detail/EventLine'

let n = 0
beforeEach(() => {
  useDatabase(`event-linked-tasks-${Date.now()}-${n++}`)
  resetDeviceId()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})
afterEach(() => setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' }))

const meeting: CalendarEvent = {
  id: 'e1', subscriptionId: 'work', uid: 'm@x', summary: 'Meeting with Marco', location: '', allDay: false, free: false,
  start: { date: '2026-12-10', time: '14:00' }, end: { date: '2026-12-10', time: '15:00' }, link: 'L1',
}
const task = (id: string) => db.tasks.get(id) as Promise<Task>

describe('event-linked tasks', () => {
  it('reads an event as event_at and a task as days from it', () => {
    expect(eventAt(meeting)).toBe('2026-12-10T14:00')
    expect(eventAt({ ...meeting, allDay: true, start: { date: '2026-12-10' } })).toBe('2026-12-10')
    expect(linkedTaskFields(meeting, -1)).toEqual({ due: { date: '2026-12-09' }, event_link: 'L1', event_at: '2026-12-10T14:00' })
    expect(daysFromEvent({ due: { date: '2026-12-09' }, event_at: '2026-12-10T14:00' })).toBe(-1)
    expect(daysFromEvent({ due: null, event_at: '2026-12-10' })).toBeNull()
  })

  it('adds a linked task from the event and lists it', async () => {
    const r = await render(<EventTasks ev={meeting} />)
    const input = r.container.querySelector<HTMLInputElement>('[data-event-task-add] input')!
    await type(input, 'Prepare the slides')
    input.form!.requestSubmit()
    await waitFor(() => !!r.container.querySelector('[data-event-task]'), 'the new task in the list')
    const [made] = await db.tasks.toArray()
    expect(made).toMatchObject({ title: 'Prepare the slides', due: { date: '2026-12-10' }, event_link: 'L1', event_at: '2026-12-10T14:00' })
  })

  it('links a task that exists, keeping its time (#3897)', async () => {
    const id = await createTask({ title: 'Print the agenda', due: { date: '2026-12-01', time: '09:30' } })
    await createTask({ title: 'Water the plants' })
    const r = await render(<EventTasks ev={meeting} />)
    await type(r.container.querySelector<HTMLInputElement>('[data-event-task-add] input')!, 'agenda')
    await waitFor(() => r.container.querySelectorAll('[data-event-task-link]').length === 1, 'one match')
    await click(r.container.querySelector<HTMLElement>(`[data-event-task-link="${id}"]`)!)
    await waitFor(async () => (await task(id))?.event_link === 'L1', 'linked')
    expect(await task(id)).toMatchObject({ due: { date: '2026-12-10', time: '09:30' }, event_at: '2026-12-10T14:00' })
    await waitFor(() => !!r.container.querySelector('[data-event-task]'), 'listed under the event')
  })

  it('sets the day before, then unlinks', async () => {
    await db.calendarEvents.put(meeting)
    const id = await createTask({ title: 'Prepare the slides', ...linkedTaskFields(meeting) })
    const r = await render(<EventLine task={await task(id)} />)
    await waitFor(() => !!r.container.querySelector('[data-event-line]'))
    expect(r.container.querySelector('[data-event-line-name]')!.textContent).toContain('Meeting with Marco')
    await click(r.container.querySelector('[data-event-offset="before"]')!)
    await waitFor(async () => (await task(id)).due?.date === '2026-12-09', 'due the day before')
    await click(r.container.querySelector('[data-event-unlink]')!)
    await waitFor(async () => (await task(id)).event_link === null, 'unlinked')
    expect((await task(id)).due).toEqual({ date: '2026-12-09' })
  })

  it('says Event not found when the device does not have the event', async () => {
    const id = await createTask({ title: 'Pack', ...linkedTaskFields(meeting) })
    const r = await render(<EventLine task={await task(id)} readOnly />)
    await waitFor(() => !!r.container.querySelector('[data-event-line]'))
    expect(r.container.querySelector('[data-event-line-name]')!.textContent).toBe('Event not found')
    expect(r.container.querySelector('[data-event-unlink]')).toBeNull()
  })
})
