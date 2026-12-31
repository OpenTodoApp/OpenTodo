import { describe, expect, it } from 'vitest'
import {
  DAY_MINUTES,
  allDayEvents,
  eventBlocks, eventsByDay,
  blockFor, calendarTasks, dayLoad, DEFAULT_GRID_PREFS, eventMinutes, dropStart, formatLoad, formatTime, normalizeGridPrefs, nudgeDue, parseTime,
  placementStart, resizeEstimate, resizeStart, slotFromOffset, stepEstimate, stepStart, weekDates,
} from './calendar'
import { addDaysISO, formatHour, formatTime as formatWallTime, resolveDateTime, viewedTask } from './dates'
import type { CalendarEvent, Task } from './types'

function task(p: Partial<Task> = {}): Task {
  return {
    id: 't', title: 'T', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
    created_at: 0, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null, assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...p,
  }
}

const PX = 48 / 60 // 48 px per hour, 12 px per slot

describe('time strings', () => {
  it('parses and formats HH:MM', () => {
    expect(parseTime('09:30')).toBe(570)
    expect(parseTime('00:00')).toBe(0)
    expect(parseTime('23:59')).toBe(1439)
    for (const bad of ['24:00', '9:30', '09:60', '', undefined, null, 'x']) expect(parseTime(bad)).toBeNull()
    expect(formatTime(570)).toBe('09:30')
    expect(formatTime(-5)).toBe('00:00')
    expect(formatTime(2000)).toBe('23:59')
  })
})

describe('slot math', () => {
  it('maps a pointer offset to the 15-minute slot under it', () => {
    expect(slotFromOffset(0, PX)).toBe(0)
    expect(slotFromOffset(11.9, PX)).toBe(0)
    expect(slotFromOffset(12, PX)).toBe(15)
    expect(slotFromOffset(14.5 * 48 + 5, PX)).toBe(14 * 60 + 30)
  })

  it('clamps to the day and survives bad input', () => {
    expect(slotFromOffset(-40, PX)).toBe(0)
    expect(slotFromOffset(24 * 48 + 100, PX)).toBe(23 * 60 + 45)
    expect(slotFromOffset(NaN, PX)).toBe(0)
    expect(slotFromOffset(100, 0)).toBe(0)
  })

  it('drops a grabbed block at the nearest slot, keeping the grab offset', () => {
    // Grabbed 6 px below its top; pointer at 14:30 + 6 px + 4 px → block starts at 14:30.
    expect(dropStart(14.5 * 48 + 10, 6, PX)).toBe(14 * 60 + 30)
    // 7 px past a slot rounds up to the next one.
    expect(dropStart(9 * 48 + 7, 0, PX)).toBe(9 * 60 + 15)
    expect(dropStart(-50, 0, PX)).toBe(0)
    expect(dropStart(30 * 48, 0, PX)).toBe(23 * 60 + 45)
  })

  it('resizes in whole slots: two rows down from a 30-minute block makes 60 minutes', () => {
    const start = 10 * 60
    const bottom = (start + 30) * PX
    expect(resizeEstimate(start, bottom + 2 * 12, PX)).toBe(60)
    expect(resizeEstimate(start, bottom + 2 * 12 + 5, PX)).toBe(60)
    expect(resizeEstimate(start, bottom - 12, PX)).toBe(15)
    // Never below one slot, even when dragged above the start.
    expect(resizeEstimate(start, 0, PX)).toBe(15)
    expect(resizeEstimate(start, 0, 0)).toBe(15)
  })
})

describe('the upper edge (GitHub issue 355)', () => {
  it('moves the start in whole slots and keeps the end', () => {
    const end = 11 * 60
    expect(resizeStart(end, (9 * 60 + 30) * PX, PX)).toEqual({ start: 9 * 60 + 30, estimate: 90 })
    expect(resizeStart(end, (9 * 60 + 37) * PX, PX)).toEqual({ start: 9 * 60 + 30, estimate: 90 })
    expect(resizeStart(end, (9 * 60 + 38) * PX, PX)).toEqual({ start: 9 * 60 + 45, estimate: 75 })
    // At least one slot long, never before midnight.
    expect(resizeStart(end, 12 * 60 * PX, PX)).toEqual({ start: 10 * 60 + 45, estimate: 15 })
    expect(resizeStart(30, -100, PX)).toEqual({ start: 0, estimate: 30 })
  })

  it('steps the start with the keyboard, snapping onto the grid and keeping the end', () => {
    expect(stepStart(600, 60, -15)).toEqual({ start: 585, estimate: 75 })
    expect(stepStart(600, 60, 15)).toEqual({ start: 615, estimate: 45 })
    expect(stepStart(600, 15, 15)).toEqual({ start: 600, estimate: 15 })
    expect(stepStart(600, null, -15)).toEqual({ start: 585, estimate: 45 })
    expect(stepStart(605, 30, 15)).toEqual({ start: 615, estimate: 20 })
    expect(stepStart(0, 30, -15)).toEqual({ start: 0, estimate: 30 })
  })
})

describe('keyboard steps', () => {
  it('changes the estimate by 15 minutes, never below 15', () => {
    expect(stepEstimate(30, 15)).toBe(45)
    expect(stepEstimate(30, -15)).toBe(15)
    expect(stepEstimate(15, -15)).toBe(15)
    expect(stepEstimate(null, 15)).toBe(45)
    expect(stepEstimate(null, -15)).toBe(15)
    // Off-grid estimates snap onto the grid in the direction of travel.
    expect(stepEstimate(20, 15)).toBe(30)
    expect(stepEstimate(20, -15)).toBe(15)
    expect(stepEstimate(10080, 15)).toBe(10080)
  })

  it('moves a timed due by slots and days', () => {
    const due = { date: '2026-10-13', time: '09:00' }
    expect(nudgeDue(due, { minutes: 15 })).toEqual({ date: '2026-10-13', time: '09:15' })
    expect(nudgeDue(nudgeDue(due, { minutes: 15 }), { minutes: 15 })).toEqual({ date: '2026-10-13', time: '09:30' })
    expect(nudgeDue(due, { minutes: -15 })).toEqual({ date: '2026-10-13', time: '08:45' })
    expect(nudgeDue(due, { days: 1 })).toEqual({ date: '2026-10-14', time: '09:00' })
    expect(nudgeDue(due, { days: -1 })).toEqual({ date: '2026-10-12', time: '09:00' })
    expect(nudgeDue({ date: '2026-10-31', time: '10:00' }, { days: 1 })).toEqual({ date: '2026-11-01', time: '10:00' })
  })

  it('clamps within the day instead of rolling over midnight', () => {
    expect(nudgeDue({ date: '2026-10-13', time: '00:00' }, { minutes: -15 })).toEqual({ date: '2026-10-13', time: '00:00' })
    expect(nudgeDue({ date: '2026-10-13', time: '23:45' }, { minutes: 15 })).toEqual({ date: '2026-10-13', time: '23:45' })
  })

  it('gives a date-only due a time only when moved in time', () => {
    expect(nudgeDue({ date: '2026-10-13' }, { days: 1 })).toEqual({ date: '2026-10-14' })
    expect(nudgeDue({ date: '2026-10-13' }, { minutes: 15, fallbackStart: 360 })).toEqual({ date: '2026-10-13', time: '06:00' })
  })
})

describe('blocks', () => {
  it('sizes a block by its estimate', () => {
    expect(blockFor(task({ due: { date: '2026-10-13', time: '14:30' }, estimate_minutes: 90 }))).toEqual({ id: 't', start: 870, end: 960, estimated: true })
  })

  it('draws an unestimated block as 30 minutes, flagged', () => {
    expect(blockFor(task({ due: { date: '2026-10-13', time: '10:00' } }))).toEqual({ id: 't', start: 600, end: 630, estimated: false })
  })

  it('has no block without a valid time, and stops at midnight', () => {
    expect(blockFor(task({ due: { date: '2026-10-13' } }))).toBeNull()
    expect(blockFor(task())).toBeNull()
    expect(blockFor(task({ due: { date: '2026-10-13', time: '25:00' } }))).toBeNull()
    expect(blockFor(task({ due: { date: '2026-10-13', time: '23:00' }, estimate_minutes: 120 }))?.end).toBe(1440)
  })

  it('selects open, live tasks in range outside archived projects', () => {
    const tasks = [
      task({ id: 'a', due: { date: '2026-10-13', time: '09:00' } }),
      task({ id: 'b', due: { date: '2026-10-13' } }),
      task({ id: 'c', due: { date: '2026-10-13' }, completed_at: 1 }),
      task({ id: 'd', due: { date: '2026-10-13' }, deleted_at: 1 }),
      task({ id: 'e', due: { date: '2026-10-20' } }),
      task({ id: 'f', due: { date: '2026-10-13' }, project_id: 'old' }),
      task({ id: 'g', due: { date: '2026-10-19' }, project_id: 'live' }),
      task({ id: 'h' }),
    ]
    const ids = calendarTasks(tasks, [{ id: 'old', archived: true }, { id: 'live', archived: false }], '2026-10-13', '2026-10-19').map((t) => t.id)
    expect(ids).toEqual(['a', 'b', 'g'])
    expect(calendarTasks(tasks, [{ id: 'old', archived: true }, { id: 'live', archived: false }], '2026-10-13', '2026-10-19', true).map((t) => t.id)).toEqual(['a', 'b', 'c', 'g'])
  })
})

it('places completed work on its due date in the viewer zone, regardless of the completion date', () => {
  const completed = task({ id: 'done', due: { date: '2026-10-14', time: '02:00', tz: 'Asia/Tokyo' }, completed_at: Date.UTC(2026, 9, 15) })
  const viewed = viewedTask(completed, 'Europe/Berlin')
  expect(viewed.due?.date).toBe('2026-10-13')
  expect(calendarTasks([viewed], [], '2026-10-13', '2026-10-13', true)).toEqual([viewed])
  expect(calendarTasks([viewed], [], '2026-10-14', '2026-10-15', true)).toEqual([])
})

describe('capacity', () => {
  const day = '2026-10-13'
  it('sums timed and untimed open estimates and counts unestimated tasks', () => {
    const tasks = [
      task({ due: { date: day, time: '09:00' }, estimate_minutes: 240 }),
      task({ due: { date: day }, estimate_minutes: 300 }),
      task({ due: { date: day, time: '15:00' } }),
      task({ due: { date: day }, estimate_minutes: 60, completed_at: 5 }),
      task({ due: { date: '2026-10-14' }, estimate_minutes: 60 }),
    ]
    const load = dayLoad(tasks, day, 480)
    expect(load).toEqual({ planned: 540, tasks: 540, events: 0, projected: 0, unestimated: 1, overTasks: true, overWithEvents: false, over: true })
    expect(formatLoad(load, 480)).toBe('9h / 8h')
  })

  it('is not over at exactly the day length; a 6-hour day changes the verdict', () => {
    const tasks = [task({ due: { date: day }, estimate_minutes: 420 })]
    expect(dayLoad(tasks, day, 480).over).toBe(false)
    expect(dayLoad(tasks, day, 420).over).toBe(false)
    expect(dayLoad(tasks, day, 360).over).toBe(true)
    expect(formatLoad(dayLoad(tasks, day, 360), 360)).toBe('7h / 6h')
    expect(formatLoad(dayLoad([], day, 480), 480)).toBe('0m / 8h')
  })
})

describe('capacity with meetings (meeting-aware-capacity)', () => {
  const day = '2026-10-13'
  const ev = (id: string, start: CalendarEvent['start'], end: CalendarEvent['end'], extra: Partial<CalendarEvent> = {}): CalendarEvent =>
    ({ id, subscriptionId: 's', uid: id, summary: id, location: '', start, end, allDay: false, free: false, ...extra })
  const at = (time: string, date = day) => ({ date, time })
  const est = (minutes: number) => task({ due: { date: day }, estimate_minutes: minutes })

  it('at rest: tasks and meetings summed, the line reads the total', () => {
    const events = [ev('a', at('09:00'), at('10:30')), ev('b', at('14:00'), at('15:00'))]
    const load = dayLoad([est(255)], day, 480, eventMinutes(events, day))
    expect(load).toMatchObject({ tasks: 255, events: 150, planned: 405, overTasks: false, overWithEvents: false, over: false })
    expect(formatLoad(load, 480)).toBe('6h 45m / 8h')
  })

  it('over by tasks alone keeps the danger state, even with meetings', () => {
    const load = dayLoad([est(540)], day, 480, 60)
    expect(load).toMatchObject({ planned: 600, overTasks: true, overWithEvents: false, over: true })
    expect(formatLoad(load, 480)).toBe('10h / 8h')
  })

  it('over only with meetings is its own state', () => {
    const load = dayLoad([est(360)], day, 480, 180)
    expect(load).toMatchObject({ planned: 540, overTasks: false, overWithEvents: true, over: true })
    expect(dayLoad([est(360)], day, 480, 120).over).toBe(false)
  })

  it('without event minutes it is the tasks-only load', () => {
    expect(dayLoad([est(360)], day, 480)).toEqual(dayLoad([est(360)], day, 480, 0))
    expect(dayLoad([est(360)], day, 480).events).toBe(0)
  })

  it('ignores free and all-day events, counts overlaps once and splits at midnight', () => {
    const free = ev('free', at('10:00'), at('12:00'), { free: true })
    const allDay = ev('offsite', { date: day }, { date: '2026-10-14' }, { allDay: true })
    expect(eventMinutes([free, allDay], day)).toBe(0)
    expect(dayLoad([est(120)], day, 480, eventMinutes([free, allDay], day)).planned).toBe(120)
    const overlap = [ev('x', at('09:00'), at('11:00')), ev('y', at('10:00'), at('12:00'))]
    expect(eventMinutes(overlap, day)).toBe(180)
    const late = [ev('late', at('23:00'), at('01:30', '2026-10-14'))]
    expect(eventMinutes(late, day)).toBe(60)
    expect(eventMinutes(late, '2026-10-14')).toBe(90)
  })
})

describe('weeks and placement', () => {
  it('returns the Monday-started week', () => {
    expect(weekDates('2026-10-14')).toEqual(['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18'])
    expect(weekDates('2026-10-12')[0]).toBe('2026-10-12')
    expect(weekDates('2026-10-18')[0]).toBe('2026-10-12')
    expect(weekDates('2026-11-01')).toContain('2026-10-26')
  })

  it('starts the week on the preferred first day (date-time-preferences)', () => {
    expect(weekDates('2026-10-14', 0)).toEqual(['2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17'])
    expect(weekDates('2026-10-11', 0)[0]).toBe('2026-10-11')
    expect(weekDates('2026-10-14', 6)[0]).toBe('2026-10-10')
    expect(weekDates('2026-10-14', 1)).toEqual(weekDates('2026-10-14'))
  })

  it('labels grid hours in the time format while stored times stay HH:MM', () => {
    const twelve = resolveDateTime({ date_format: 'system', time_format: '12h', week_start: 'system' })
    expect([9, 10, 12, 13].map((h) => formatHour(h, twelve))).toEqual(['9 AM', '10 AM', '12 PM', '1 PM'])
    expect(formatWallTime(formatTime(570), twelve)).toBe('9:30 AM')
    expect(formatTime(570)).toBe('09:30')
  })

  it('starts placement at the task time, then the next slot today, then the grid start', () => {
    const prefs = DEFAULT_GRID_PREFS
    expect(placementStart(task({ due: { date: '2026-10-13', time: '11:15' } }), '2026-10-13', '2026-10-13', 600, prefs)).toBe(675)
    expect(placementStart(task({ due: { date: '2026-10-13' } }), '2026-10-13', '2026-10-13', 9 * 60 + 7, prefs)).toBe(9 * 60 + 15)
    expect(placementStart(task(), '2026-10-13', '2026-10-13', 23 * 60, prefs)).toBe(360)
    expect(placementStart(task(), '2026-10-14', '2026-10-13', 600, prefs)).toBe(360)
  })
})

describe('grid preferences', () => {
  it('defaults to 06:00–22:00 and 8 hours', () => {
    expect(normalizeGridPrefs(undefined)).toEqual({ startHour: 6, endHour: 22, dayLength: 480, planDays: 14, countEvents: false, hourHeight: 48, phoneWeekGrid: false })
    expect(normalizeGridPrefs('junk')).toEqual(DEFAULT_GRID_PREFS)
  })

  it('keeps valid values and repairs invalid ones', () => {
    expect(normalizeGridPrefs({ startHour: 8, endHour: 18, dayLength: 360 })).toEqual({ startHour: 8, endHour: 18, dayLength: 360, planDays: 14, countEvents: false, hourHeight: 48, phoneWeekGrid: false })
    expect(normalizeGridPrefs({ startHour: 7.5, endHour: 31, dayLength: 0 })).toEqual(DEFAULT_GRID_PREFS)
    expect(normalizeGridPrefs({ startHour: 6, endHour: 27, dayLength: 480 })).toEqual({ startHour: 6, endHour: 27, dayLength: 480, planDays: 14, countEvents: false, hourHeight: 48, phoneWeekGrid: false })
    expect(normalizeGridPrefs({ startHour: 23 })).toEqual({ startHour: 23, endHour: 24, dayLength: 480, planDays: 14, countEvents: false, hourHeight: 48, phoneWeekGrid: false })
    expect(normalizeGridPrefs({ endHour: 4 })).toEqual({ startHour: 3, endHour: 4, dayLength: 480, planDays: 14, countEvents: false, hourHeight: 48, phoneWeekGrid: false })
    expect(normalizeGridPrefs({ startHour: 18, endHour: 9 })).toEqual(DEFAULT_GRID_PREFS)
  })

  it('keeps the Plan span per device: 14 when missing or invalid (planner-view D7)', () => {
    expect(normalizeGridPrefs({ dayLength: 480 }).planDays).toBe(14)
    expect(normalizeGridPrefs({ planDays: 21 }).planDays).toBe(21)
    expect(normalizeGridPrefs({ planDays: 7 }).planDays).toBe(7)
    expect(normalizeGridPrefs({ planDays: 3 }).planDays).toBe(3)
    expect(normalizeGridPrefs({ planDays: 10 }).planDays).toBe(10)
    expect(normalizeGridPrefs({ planDays: 90 }).planDays).toBe(90)
    expect(normalizeGridPrefs({ planDays: 91 }).planDays).toBe(14)
    expect(normalizeGridPrefs({ planDays: 0 }).planDays).toBe(14)
    expect(normalizeGridPrefs({ planDays: 2.5 }).planDays).toBe(14)
    expect(normalizeGridPrefs({ planDays: '21' }).planDays).toBe(14)
  })

  it('counts meetings only when stored as true (meeting-aware-capacity)', () => {
    expect(DEFAULT_GRID_PREFS.countEvents).toBe(false)
    expect(normalizeGridPrefs({ dayLength: 480 }).countEvents).toBe(false)
    expect(normalizeGridPrefs({ countEvents: true }).countEvents).toBe(true)
    expect(normalizeGridPrefs({ countEvents: 'true' }).countEvents).toBe(false)
    expect(normalizeGridPrefs({ countEvents: 1 }).countEvents).toBe(false)
    expect(normalizeGridPrefs({ countEvents: null }).countEvents).toBe(false)
  })

  it('keeps an hour height within its bounds, else 48 px (grid-zoom D2)', () => {
    expect(normalizeGridPrefs({}).hourHeight).toBe(48)
    expect(normalizeGridPrefs({ hourHeight: 96.4 }).hourHeight).toBe(96)
    expect(normalizeGridPrefs({ hourHeight: 24 }).hourHeight).toBe(24)
    expect(normalizeGridPrefs({ hourHeight: 192 }).hourHeight).toBe(192)
    expect(normalizeGridPrefs({ hourHeight: 10 }).hourHeight).toBe(48)
    expect(normalizeGridPrefs({ hourHeight: 500 }).hourHeight).toBe(48)
    expect(normalizeGridPrefs({ hourHeight: '96' }).hourHeight).toBe(48)
  })

  it('shows the phone Week as a time grid only when stored as true (#2724)', () => {
    expect(normalizeGridPrefs({ planDays: 21 }).phoneWeekGrid).toBe(false)
    expect(normalizeGridPrefs({ phoneWeekGrid: true })).toMatchObject({ phoneWeekGrid: true, planDays: 14 })
    expect(normalizeGridPrefs({ phoneWeekGrid: 'yes' }).phoneWeekGrid).toBe(false)
  })
})

describe('calendar-feeds events on the grid (6.1)', () => {
  const ev = (id: string, start: CalendarEvent['start'], end: CalendarEvent['end'], allDay = false): CalendarEvent => ({ id, subscriptionId: 's', uid: id, summary: id, location: '', start, end, allDay, free: false })

  it('splits a 22:00 to 02:00 event over two days', () => {
    const late = [ev('late', { date: '2026-10-20', time: '22:00' }, { date: '2026-10-21', time: '02:00' })]
    expect(eventBlocks(late, '2026-10-20').map((b) => [b.start, b.end])).toEqual([[22 * 60, DAY_MINUTES]])
    expect(eventBlocks(late, '2026-10-21').map((b) => [b.start, b.end])).toEqual([[0, 120]])
    expect(eventBlocks(late, '2026-10-22')).toEqual([])
  })

  it('shows a UTC 08:00 event at 10:00 in Europe/Berlin, and floating ones as wall time', () => {
    const events = [ev('z', { date: '2026-07-01', time: '08:00', tz: 'UTC' }, { date: '2026-07-01', time: '09:00', tz: 'UTC' }), ev('f', { date: '2026-07-01', time: '08:00' }, { date: '2026-07-01', time: '08:30' })]
    const blocks = eventBlocks(events, '2026-07-01', 'Europe/Berlin')
    expect(blocks.find((b) => b.event.id === 'z')).toMatchObject({ start: 600, end: 660 })
    expect(blocks.find((b) => b.event.id === 'f')).toMatchObject({ start: 480, end: 510 })
  })

  it('does not put an event ending at midnight on the next day', () => {
    const e = [ev('m', { date: '2026-10-20', time: '23:00' }, { date: '2026-10-21', time: '00:00' })]
    expect(eventBlocks(e, '2026-10-21')).toEqual([])
    expect(eventBlocks(e, '2026-10-20')).toHaveLength(1)
  })

  it('puts a two-day all-day event on both days, with an exclusive end', () => {
    const trip = [ev('trip', { date: '2026-10-20' }, { date: '2026-10-22' }, true)]
    expect(allDayEvents(trip, '2026-10-19')).toEqual([])
    expect(allDayEvents(trip, '2026-10-20')).toHaveLength(1)
    expect(allDayEvents(trip, '2026-10-21')).toHaveLength(1)
    expect(allDayEvents(trip, '2026-10-22')).toEqual([])
    expect(eventBlocks(trip, '2026-10-20')).toEqual([])
  })
})

describe('events by day for Month and Year (calendar-events-all-views)', () => {
  const ev = (id: string, start: CalendarEvent['start'], end: CalendarEvent['end'], allDay = false): CalendarEvent => ({ id, subscriptionId: 's', uid: id, summary: id, location: '', start, end, allDay, free: false })
  const events = [
    ev('late', { date: '2026-10-20', time: '22:00' }, { date: '2026-10-21', time: '02:00' }),
    ev('midnight', { date: '2026-10-22', time: '23:00' }, { date: '2026-10-23', time: '00:00' }),
    ev('zoned', { date: '2026-10-21', time: '08:00', tz: 'UTC' }, { date: '2026-10-21', time: '09:00', tz: 'UTC' }),
    ev('trip', { date: '2026-10-18' }, { date: '2026-10-22' }, true),
    ev('alpha', { date: '2026-10-20' }, { date: '2026-10-20' }, true),
    ev('far', { date: '2027-03-01', time: '10:00' }, { date: '2027-03-01', time: '11:00' }),
  ]

  it('matches allDayEvents and eventBlocks on every day of the range', () => {
    const from = '2026-10-19', to = '2026-10-24'
    const byDay = eventsByDay(events, from, to, 'Europe/Berlin')
    for (let d = from; d <= to; d = addDaysISO(d, 1)) {
      const x = byDay.get(d)
      expect(x?.allDay.map((e) => e.id) ?? []).toEqual(allDayEvents(events, d).map((e) => e.id))
      expect(x?.timed.map((b) => [b.id, b.start, b.end]) ?? []).toEqual(eventBlocks(events, d, 'Europe/Berlin').map((b) => [b.id, b.start, b.end]))
    }
  })

  it('keeps to the range and leaves days without events out', () => {
    const byDay = eventsByDay(events, '2026-10-19', '2026-10-24')
    expect(byDay.has('2026-10-18')).toBe(false)
    expect(byDay.get('2026-10-19')!.allDay.map((e) => e.id)).toEqual(['trip'])
    expect(byDay.get('2026-10-20')!.allDay.map((e) => e.id)).toEqual(['trip', 'alpha'])
    expect(byDay.get('2026-10-23')).toBeUndefined()
    expect(byDay.has('2026-10-24')).toBe(false)
    expect(byDay.has('2027-03-01')).toBe(false)
  })
})
