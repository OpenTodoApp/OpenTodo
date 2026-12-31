// Today's calendar events for the day widget (OpenSpec change iphone-widget-events D1).
import { describe, expect, it } from 'vitest'
import { shellEvents } from './shellEvents'
import type { CalendarEvent, CalendarSubscription } from './types'

const TODAY = '2026-10-22'
const sub = (id: string, over: Partial<CalendarSubscription> = {}): CalendarSubscription => ({ id, name: id, color: '#3b82f6', enabled: true, lastSuccessAt: null, ...over })
const ev = (id: string, subscriptionId: string, start: string, end: string, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, subscriptionId, uid: id, summary: `Event ${id}`, location: '', start: { date: TODAY, time: start }, end: { date: TODAY, time: end }, allDay: false, free: false, ...over,
})
const none = { events: [], series: [] }

describe('shellEvents', () => {
  it('lists today’s timed events by start with their calendar’s colour', () => {
    const out = shellEvents([ev('b', 'work', '14:00', '15:00'), ev('a', 'work', '10:00', '11:00')], [sub('work')], {}, 'w1', none, TODAY, 'UTC')
    expect(out).toEqual([
      { title: 'Event a', start: '10:00', end: '11:00', color: '#3B82F6' },
      { title: 'Event b', start: '14:00', end: '15:00', color: '#3B82F6' },
    ])
  })

  it('leaves out all-day events, other days, disabled calendars and events hidden from Today', () => {
    const events = [
      ev('day', 'work', '00:00', '00:00', { allDay: true, end: { date: '2026-10-23' } }),
      ev('tomorrow', 'work', '09:00', '10:00', { start: { date: '2026-10-23', time: '09:00' }, end: { date: '2026-10-23', time: '10:00' } }),
      ev('off', 'old', '09:00', '10:00'),
      ev('hidden', 'work', '11:00', '12:00'),
      ev('kept', 'work', '12:00', '12:30'),
    ]
    const out = shellEvents(events, [sub('work'), sub('old', { enabled: false })], {}, 'w1', { events: [{ id: 'hidden', day: TODAY }], series: [] }, TODAY, 'UTC')
    expect(out.map((e) => e.title)).toEqual(['Event kept'])
  })

  it('clips an event that runs past midnight to today', () => {
    const late = ev('late', 'work', '23:00', '01:00', { end: { date: '2026-10-23', time: '01:00' } })
    expect(shellEvents([late], [sub('work')], {}, 'w1', none, TODAY, 'UTC')[0]).toMatchObject({ start: '23:00', end: '23:59' })
  })
})
