import { afterEach, describe, expect, it } from 'vitest'
import { addDaysISO, setDateLocale, weekday, weekdayLabel } from './dates'

const LANGUAGES = ['en', 'ar', 'ca', 'cs', 'de', 'es', 'fr', 'it', 'ja', 'nl', 'pl', 'pt', 'ru', 'tr', 'zh']
const WEEK = [0, 1, 2, 3, 4, 5, 6].map((i) => addDaysISO('2026-10-11', i))

describe('weekday labels (#2816)', () => {
  afterEach(() => setDateLocale(undefined))

  it.each(LANGUAGES)('tells the seven days apart in %s', (lang) => {
    setDateLocale(lang)
    expect(new Set(WEEK.map(weekdayLabel)).size).toBe(7)
    expect(new Set(WEEK.map((d) => weekday(d, 'short'))).size).toBe(7)
  })

  it('uses the short name, or the narrow one when the short is the whole word', () => {
    setDateLocale('en')
    expect(weekdayLabel('2026-10-12')).toBe('Mon')
    setDateLocale('zh')
    expect(weekdayLabel('2026-10-17')).toBe('周六')
    setDateLocale('ar')
    expect(weekdayLabel('2026-10-12')).toBe('ن')
  })
})
