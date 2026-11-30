// One helper per date conversion (lib/dates): calendar arithmetic, month length,
// Date → YYYY-MM-DD and HH:MM, minutes → HH:MM. Each runs in zones with a daylight-saving
// change at 02:00 (New York, Berlin), at midnight (São Paulo until 2019), by half an
// hour (Lord Howe), without one (Kolkata) and with a skipped calendar day (Apia, Kiritimati).
import { afterEach, describe, expect, it } from 'vitest'
import { addDaysISO, daysInMonth, hhmmOf, hhmmOfMinutes, todayISO } from './dates'

const ZONES = ['UTC', 'America/New_York', 'Europe/Berlin', 'America/Sao_Paulo', 'Australia/Lord_Howe', 'Asia/Kolkata', 'Pacific/Apia', 'Pacific/Kiritimati']

// Node reads TZ again when it is assigned, so a test can step through zones.
function inZone(zone: string, fn: () => void) {
  process.env.TZ = zone
  fn()
}
afterEach(() => { process.env.TZ = 'UTC' })

describe('addDaysISO', () => {
  const cases: [string, number, string][] = [
    ['2026-01-31', 1, '2026-02-01'],
    ['2026-02-28', 1, '2026-03-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-02-29', 1, '2028-03-01'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2026-01-01', 365, '2027-01-01'],
    ['2028-01-01', 366, '2029-01-01'],
    ['2026-03-07', 1, '2026-03-08'], // New York springs forward
    ['2026-03-08', 1, '2026-03-09'],
    ['2026-10-31', 1, '2026-11-01'], // New York falls back
    ['2026-03-28', 1, '2026-03-29'], // Berlin springs forward
    ['2026-10-25', -1, '2026-10-24'], // Berlin falls back
    ['2018-11-03', 1, '2018-11-04'], // São Paulo: midnight did not exist
    ['2018-11-04', 1, '2018-11-05'],
    ['2019-02-16', 1, '2019-02-17'], // São Paulo: midnight came twice
    ['2026-10-04', 1, '2026-10-05'], // Lord Howe: half an hour forward
    ['2026-06-15', 0, '2026-06-15'],
    ['2026-02-30', 0, '2026-03-02'], // overflow normalises
  ]
  for (const zone of ZONES.filter((z) => z !== 'Pacific/Apia' && z !== 'Pacific/Kiritimati')) {
    it.each(cases)(`${zone}: %s %+d → %s`, (iso, n, want) => inZone(zone, () => expect(addDaysISO(iso, n)).toBe(want)))
  }

  it('keeps the local calendar where a zone skipped a day, as every caller always had', () => {
    // Samoa went from 29 to 31 December 2011; Kiritimati from 30 December 1994 to 1 January.
    inZone('Pacific/Apia', () => expect(addDaysISO('2011-12-29', 1)).toBe('2011-12-31'))
    inZone('Pacific/Kiritimati', () => expect(addDaysISO('1994-12-30', 1)).toBe('1995-01-01'))
    inZone('UTC', () => expect(addDaysISO('2011-12-29', 1)).toBe('2011-12-30'))
  })
})

describe('daysInMonth', () => {
  const cases: [number, number, number][] = [
    [2026, 1, 31], [2026, 2, 28], [2026, 3, 31], [2026, 4, 30], [2026, 6, 30], [2026, 9, 30], [2026, 11, 30], [2026, 12, 31],
    [2028, 2, 29], [2000, 2, 29], [1900, 2, 28], [2100, 2, 28], [2024, 2, 29],
    [2011, 12, 31], [1994, 12, 31], // the months Apia and Kiritimati skipped a day in
    [2026, 3, 31], [2026, 10, 31], [2018, 11, 30], [2019, 2, 28], // months with a daylight-saving change
  ]
  for (const zone of ZONES) {
    it.each(cases)(`${zone}: %i-%i has %i days`, (y, m, want) => inZone(zone, () => expect(daysInMonth(y, m)).toBe(want)))
  }

  it('agrees with the Gregorian leap-year rule for every month from 1900 to 2100, in every zone', () => {
    const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
    const length = (y: number, m: number) => (m === 2 ? (leap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31)
    for (const zone of ZONES) {
      inZone(zone, () => {
        for (let y = 1900; y <= 2100; y++) {
          for (let m = 1; m <= 12; m++) expect(daysInMonth(y, m)).toBe(length(y, m))
        }
      })
    }
  })
})

describe('todayISO', () => {
  const cases: [string, string, string][] = [
    ['UTC', '2026-12-31T23:59:59Z', '2026-12-31'],
    ['UTC', '2027-01-01T00:00:00Z', '2027-01-01'],
    ['America/New_York', '2026-03-08T04:59:00Z', '2026-03-07'],
    ['America/New_York', '2026-03-08T07:00:00Z', '2026-03-08'], // 03:00, just after the gap
    ['America/New_York', '2026-11-01T05:30:00Z', '2026-11-01'], // the first 01:30
    ['America/New_York', '2026-11-01T06:30:00Z', '2026-11-01'], // the second 01:30
    ['Europe/Berlin', '2026-03-28T23:00:00Z', '2026-03-29'],
    ['Europe/Berlin', '2026-02-28T23:00:00Z', '2026-03-01'],
    ['America/Sao_Paulo', '2018-11-04T03:00:00Z', '2018-11-04'], // 01:00, midnight skipped
    ['America/Sao_Paulo', '2018-11-04T02:59:00Z', '2018-11-03'],
    ['Australia/Lord_Howe', '2026-10-03T13:30:00Z', '2026-10-04'],
    ['Asia/Kolkata', '2026-01-31T18:30:00Z', '2026-02-01'],
    ['Pacific/Apia', '2011-12-30T10:00:00Z', '2011-12-31'],
  ]
  it.each(cases)('%s: %s is %s', (zone, at, want) => inZone(zone, () => expect(todayISO(new Date(at))).toBe(want)))

  it('reads a local Date as built, whatever the zone', () => {
    for (const zone of ZONES) inZone(zone, () => expect(todayISO(new Date(2026, 1, 28, 23, 59))).toBe('2026-02-28'))
  })
})

describe('hhmmOf', () => {
  const cases: [string, string, string][] = [
    ['UTC', '2026-06-15T00:00:00Z', '00:00'],
    ['UTC', '2026-06-15T23:59:59Z', '23:59'],
    ['UTC', '2026-06-15T09:05:00Z', '09:05'],
    ['America/New_York', '2026-03-08T06:59:00Z', '01:59'],
    ['America/New_York', '2026-03-08T07:00:00Z', '03:00'], // 02:00 to 02:59 never happened
    ['America/New_York', '2026-11-01T05:30:00Z', '01:30'],
    ['America/New_York', '2026-11-01T06:30:00Z', '01:30'],
    ['Europe/Berlin', '2026-03-29T01:00:00Z', '03:00'],
    ['Europe/Berlin', '2026-10-25T00:30:00Z', '02:30'],
    ['Europe/Berlin', '2026-10-25T01:30:00Z', '02:30'],
    ['America/Sao_Paulo', '2018-11-04T03:00:00Z', '01:00'],
    ['Australia/Lord_Howe', '2026-10-03T15:30:00Z', '02:30'], // 02:00 to 02:29 never happened
    ['Asia/Kolkata', '2026-06-15T00:00:00Z', '05:30'],
  ]
  it.each(cases)('%s: %s is %s', (zone, at, want) => inZone(zone, () => expect(hhmmOf(new Date(at))).toBe(want)))
})

describe('hhmmOfMinutes', () => {
  const cases: [number, string][] = [
    [0, '00:00'], [1, '00:01'], [59, '00:59'], [60, '01:00'], [61, '01:01'], [9 * 60 + 5, '09:05'],
    [12 * 60, '12:00'], [23 * 60 + 45, '23:45'], [1439, '23:59'],
    [1440, '24:00'], // the end of a day (free time)
    [1500, '25:00'], // unclamped: the callers that keep a time on its day clamp first
  ]
  it.each(cases)('%i → %s', (minutes, want) => expect(hhmmOfMinutes(minutes)).toBe(want))

  it('writes every quarter hour as the time field lists it', () => {
    const all = Array.from({ length: 96 }, (_, i) => hhmmOfMinutes(i * 15))
    expect(all[0]).toBe('00:00')
    expect(all[1]).toBe('00:15')
    expect(all[95]).toBe('23:45')
    expect(new Set(all).size).toBe(96)
  })
})
