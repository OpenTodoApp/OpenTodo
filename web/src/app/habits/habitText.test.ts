// A habit's day as the month grid, the thread and the board name it: the date as the
// app writes dates, in the interface language, then the day's state.
import { afterEach, describe, expect, it } from 'vitest'
import { setDateLocale, setDateTime } from '../../lib/dates'
import { applyCatalog } from '../../lib/i18n/catalog'
import de from '../../locales/de.json'
import { dayLabel, threadDayLabel } from './habitText'

const system = { date_format: 'system', time_format: 'system', week_start: 'system' } as const
const DM = { order: 'DM', hour12: false, weekStart: 1 } as const

afterEach(() => { applyCatalog('en', 'en', {}); setDateLocale(undefined); setDateTime(system) })

describe('a habit day label', () => {
  it('follows the date format in English', () => {
    setDateTime({ ...system, date_format: 'day-month' }, DM)
    expect(dayLabel('2026-10-06', 'skipped')).toBe('6 October, skipped')
    expect(threadDayLabel('2026-11-11', 'done', true)).toBe('Wednesday 11 November, done, with a note')
    setDateTime({ ...system, date_format: 'month-day' }, { order: 'MD', hour12: true, weekStart: 0 })
    expect(dayLabel('2026-10-06', 'skipped')).toBe('October 6, skipped')
    expect(threadDayLabel('2026-11-11', 'done')).toBe('Wednesday, November 11, done')
  })

  it('writes the date as German does ("20. Dezember", "Sonntag, 20. Dezember")', () => {
    applyCatalog('de', 'de', de as Record<string, string>)
    setDateLocale('de')
    setDateTime(system, DM)
    expect(dayLabel('2026-12-20', 'done')).toBe('20. Dezember, erledigt')
    expect(threadDayLabel('2026-12-20', 'blank')).toBe('Sonntag, 20. Dezember, nicht geplant')
  })
})
