// A time already past today means tomorrow (OpenSpec change quick-add-past-time-tomorrow):
// one test per rule of its spec delta. Friday 9 October 2026 is the reference day.
import { afterEach, describe, expect, it } from 'vitest'
import { parse, type ParseContext } from './parse'
import { parseClock, setDayStart } from '../dates'

const TODAY = '2026-10-09'
const TOMORROW = '2026-10-10'

function dueAt(line: string, now: string, over: Partial<ParseContext> = {}) {
  return parse(line, { today: TODAY, now, languages: ['en'], projects: [], ...over }).due
}

afterEach(() => {
  process.env.TZ = 'UTC'
  setDayStart(0)
})

describe('a bare time already past today', () => {
  it('means tomorrow, with or without "at"', () => {
    expect(dueAt('Get milk at 4pm', '16:05')).toEqual({ date: TOMORROW, time: '16:00' })
    expect(dueAt('Get milk 4pm', '16:05')).toEqual({ date: TOMORROW, time: '16:00' })
    expect(dueAt('Get milk 16:00', '16:05')).toEqual({ date: TOMORROW, time: '16:00' })
  })

  it('stays today while it is still ahead', () => {
    expect(dueAt('Get milk at 4pm', '15:59')).toEqual({ date: TODAY, time: '16:00' })
  })

  it('stays today at exactly now and moves one minute past', () => {
    expect(dueAt('Get milk at 4pm', '16:00')).toEqual({ date: TODAY, time: '16:00' })
    expect(dueAt('Get milk at 4pm', '16:01')).toEqual({ date: TOMORROW, time: '16:00' })
  })

  it('stays today without a reference time', () => {
    expect(dueAt('Get milk at 4pm', '', { now: undefined })).toEqual({ date: TODAY, time: '16:00' })
  })
})

describe('an explicit day keeps its date', () => {
  it('"today 4pm" stays today even when past', () => {
    expect(dueAt('Get milk today 4pm', '16:05')).toEqual({ date: TODAY, time: '16:00' })
    expect(dueAt('Get milk at 4pm today', '16:05')).toEqual({ date: TODAY, time: '16:00' })
  })

  it('"tonight" and a date phrase keep their day', () => {
    expect(dueAt('Call tonight at 7pm', '20:00')).toEqual({ date: TODAY, time: '19:00' })
    expect(dueAt('Call 9 Oct at 7pm', '20:00')).toEqual({ date: TODAY, time: '19:00' })
  })

  it('a weekday keeps the date it names', () => {
    const friday = dueAt('Call friday 4pm', '16:05')!.date
    expect(dueAt('Call friday 4pm', '10:00')!.date).toBe(friday)
  })
})

describe('relative times are unchanged', () => {
  it('"in 2 hours" counts from now', () => {
    expect(dueAt('Call in 2 hours', '16:05')).toEqual({ date: TODAY, time: '18:05' })
    expect(dueAt('Call in 2 hours', '23:30')).toEqual({ date: TOMORROW, time: '01:30' })
  })
})

describe('a recurrence starts on its first occurrence still ahead', () => {
  it('every day: tomorrow once the time is past, today before', () => {
    const late = parse('Stretch every day at 4pm', { today: TODAY, now: '16:05', languages: ['en'], projects: [] })
    expect(late.due).toEqual({ date: TOMORROW, time: '16:00' })
    expect(late.recurrence).toBe('every day')
    expect(dueAt('Stretch every day at 4pm', '15:00')).toEqual({ date: TODAY, time: '16:00' })
  })

  it('a weekly rule on today\'s weekday starts next week', () => {
    expect(dueAt('Gym every friday at 7am', '10:00')).toEqual({ date: '2026-10-16', time: '07:00' })
    expect(dueAt('Gym every friday at 7pm', '10:00')).toEqual({ date: TODAY, time: '19:00' })
  })

  it('a start phrase keeps its date', () => {
    expect(dueAt('Stretch every day starting today at 4pm', '16:05')).toEqual({ date: TODAY, time: '16:00' })
  })
})

describe('the logical day', () => {
  // A 04:00 day start: at 01:00 on Saturday the logical today is still Friday.
  const late = { today: TODAY, dayStart: 240 }

  it('after midnight, before the day start, a time later that night or day is the next logical day', () => {
    expect(dueAt('Call at 4pm', '01:00', late)).toEqual({ date: TOMORROW, time: '16:00' })
    expect(dueAt('Call at 2am', '01:00', late)).toEqual({ date: TOMORROW, time: '02:00' })
  })

  it('a time between midnight and now is the first one still ahead, two days on', () => {
    expect(dueAt('Call at 12:30am', '01:00', late)).toEqual({ date: '2026-10-11', time: '00:30' })
    expect(dueAt('Call 00:59', '01:00', late)).toEqual({ date: '2026-10-11', time: '00:59' })
    expect(dueAt('Call 01:00', '01:00', late)).toEqual({ date: TOMORROW, time: '01:00' })
  })

  it('after the day start it behaves like midnight', () => {
    expect(dueAt('Call at 4am', '05:00', late)).toEqual({ date: TOMORROW, time: '04:00' })
    expect(dueAt('Call at 6am', '05:00', late)).toEqual({ date: TODAY, time: '06:00' })
  })
})

describe('a deadline of today names the day', () => {
  it('"by today" and "by tonight" keep the due date on today', () => {
    expect(parse('Call 9am by today', { today: TODAY, now: '10:00', languages: ['en'], projects: [] })).toMatchObject({ due: { date: TODAY, time: '09:00' }, deadline: TODAY })
    expect(dueAt('Call at 9am by tonight', '10:00')).toEqual({ date: TODAY, time: '09:00' })
  })

  it('a later deadline does not', () => {
    expect(dueAt('Call at 9am deadline tomorrow', '10:00')).toEqual({ date: TOMORROW, time: '09:00' })
  })
})

describe('rollPastTime off (routine runs)', () => {
  const run = { rollPastTime: false }

  it('a late run keeps a passed time on the run\'s day', () => {
    expect(dueAt('Standup at 9:30', '12:00', run)).toEqual({ date: TODAY, time: '09:30' })
    expect(dueAt('Stretch every day at 4pm', '16:05', run)).toEqual({ date: TODAY, time: '16:00' })
    expect(dueAt('Call at 2am', '01:00', { ...run, dayStart: 240 })).toEqual({ date: TODAY, time: '02:00' })
  })

  it('still reads relative times from now', () => {
    expect(dueAt('Call in 2 hours', '23:30', run)).toEqual({ date: TOMORROW, time: '01:30' })
  })
})

describe('the device time zone', () => {
  it('reads the wall clock of the zone the device is in', () => {
    // 07:05 UTC is 16:05 in Tokyo: 4pm is past there, still ahead in UTC.
    const ms = Date.UTC(2026, 9, 9, 7, 5)
    expect(parse('Get milk at 4pm', { ...parseClock(ms), languages: ['en'], projects: [] }).due).toEqual({ date: TODAY, time: '16:00' })
    process.env.TZ = 'Asia/Tokyo'
    expect(parse('Get milk at 4pm', { ...parseClock(ms), languages: ['en'], projects: [] }).due).toEqual({ date: TOMORROW, time: '16:00' })
  })

  it('reads the logical day there too', () => {
    // 16:00 UTC is 01:00 on Saturday in Tokyo; with a 04:00 day start it is still Friday.
    process.env.TZ = 'Asia/Tokyo'
    setDayStart(240)
    const clock = parseClock(Date.UTC(2026, 9, 9, 16, 0))
    expect(clock).toEqual({ today: TODAY, now: '01:00', dayStart: 240 })
    expect(parse('Get milk at 4pm', { ...clock, languages: ['en'], projects: [] }).due).toEqual({ date: TOMORROW, time: '16:00' })
  })
})
